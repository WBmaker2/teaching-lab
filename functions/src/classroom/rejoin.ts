import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { auth, db } from '../shared/firebase';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { hashRejoinCode } from './rejoinCode';
import type { RejoinCodeRequest, RejoinCodeResponse } from '../../../shared/contracts/classroom';

interface ClassroomDoc {
  name: string;
  code: string;
  grade: number;
  status?: 'active' | 'archived';
}

export const rejoinWithCode = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<RejoinCodeResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      if (!uid) throw appError('UNAUTHENTICATED', undefined, requestId);
      const input = parseInput(
        z.object({ code: z.string().trim().min(6).max(16) }),
        request.data,
      ) as RejoinCodeRequest;
      const hash = hashRejoinCode(input.code);
      const codeSnap = await db.doc(`rejoinCodeHashes/${hash}`).get();
      if (!codeSnap.exists) throw appError('INVALID_INPUT', '이어하기 코드를 찾을 수 없어요.', requestId);
      const codeData = codeSnap.data() ?? {};
      const expiresAt = codeData.expiresAt as { toDate?: () => Date } | undefined;
      const expiry = typeof expiresAt?.toDate === 'function' ? expiresAt.toDate().getTime() : 0;
      if (expiry > 0 && expiry < Date.now()) {
        throw appError('INVALID_INPUT', '이어하기 코드가 만료되었어요.', requestId);
      }
      const targetUid = String(codeData.uid ?? '');
      const classroomId = String(codeData.classroomId ?? '');
      if (!targetUid || !classroomId) throw appError('INVALID_INPUT', '이어하기 코드를 확인해 주세요.', requestId);

      const [userSnap, classroomSnap] = await Promise.all([
        db.doc(`users/${targetUid}`).get(),
        db.doc(`classrooms/${classroomId}`).get(),
      ]);
      if (!userSnap.exists || userSnap.data()?.role !== 'student' || !classroomSnap.exists) {
        throw appError('INVALID_INPUT', '이어하기 코드를 확인해 주세요.', requestId);
      }
      const classroom = classroomSnap.data() as ClassroomDoc;
      if (classroom.status === 'archived') {
        throw appError('INVALID_INPUT', '지금은 이어할 수 없는 학급이에요.', requestId);
      }

      await db.doc(`rejoinCodeHashes/${hash}`).set(
        { lastUsedAt: new Date(), lastUsedBy: uid },
        { merge: true },
      );
      const token = await auth.createCustomToken(targetUid, { rejoin: true });
      logEvent({
        fn: 'rejoinWithCode',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { classroomId, targetUidHash: targetUid.slice(0, 6) },
      });

      return {
        token,
        classroom: {
          id: classroomSnap.id,
          name: classroom.name,
          code: classroom.code,
          grade: classroom.grade,
          studentLabel: String(userSnap.data()?.label ?? '학생'),
        },
        studentLabel: String(userSnap.data()?.label ?? '학생'),
      };
    } catch (error) {
      failCallable(error, { fn: 'rejoinWithCode', requestId, uid, startedAt });
    }
  },
);
