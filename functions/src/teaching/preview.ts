import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { auth, db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import type { PreviewCreateRequest, PreviewCreateResponse } from '../../../shared/contracts/teacher';

const inputSchema = z.object({
  scenarioId: z.string().trim().min(1).max(128),
});

export const previewCreate = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<PreviewCreateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '학급이 연결된 교사만 체험할 수 있어요.', requestId);
      const input = parseInput(inputSchema, request.data) as PreviewCreateRequest;

      const scenarioSnap = await db.doc(`teachingScenarios/${input.scenarioId}`).get();
      if (!scenarioSnap.exists) throw appError('INVALID_INPUT', '수업을 찾을 수 없어요.', requestId);
      if (scenarioSnap.data()?.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', '우리 학급의 수업만 체험할 수 있어요.', requestId);
      }

      const previewUid = `preview_${profile.uid}`;
      try {
        await auth.getUser(previewUid);
      } catch (error) {
        if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
        await auth.createUser({ uid: previewUid, displayName: '체험 학생' });
      }

      await db.doc(`users/${previewUid}`).set(
        {
          role: 'student',
          classroomId: profile.classroomId,
          classroomName: profile.classroomName ?? '',
          label: '체험 학생',
          preview: true,
          previewTeacherUid: profile.uid,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      const token = await auth.createCustomToken(previewUid, {
        preview: true,
        teacherUid: profile.uid,
      });

      logEvent({
        fn: 'previewCreate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { scenarioId: input.scenarioId, previewUid },
      });

      return { token, previewUid };
    } catch (error) {
      const detail = error as { code?: string; message?: string };
      console.log(
        JSON.stringify({
          severity: 'ERROR',
          fn: 'previewCreate',
          code: detail?.code ?? 'unknown',
          message: detail?.message ?? String(error),
        }),
      );
      failCallable(error, { fn: 'previewCreate', requestId, uid, startedAt });
    }
  },
);
