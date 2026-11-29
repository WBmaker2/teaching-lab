import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import type {
  ClassPauseRequest,
  ClassPauseResponse,
  StudentHintSendRequest,
  StudentHintSendResponse,
} from '../../../shared/contracts/teacher';

export const setClassPause = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<ClassPauseResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(
        z.object({
          paused: z.boolean(),
          message: z.string().trim().max(200).optional(),
        }),
        request.data,
      ) as ClassPauseRequest;
      await db.doc(`classroomLive/${profile.classroomId}`).set(
        {
          classroomId: profile.classroomId,
          paused: input.paused,
          message: input.paused ? input.message ?? '선생님이 잠깐 멈췄어요. 설명을 정리하고 다시 시작할게요.' : '',
          updatedBy: profile.uid,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      logEvent({
        fn: 'setClassPause',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { classroomId: profile.classroomId, paused: input.paused },
      });
      return { paused: input.paused };
    } catch (error) {
      failCallable(error, { fn: 'setClassPause', requestId, uid, startedAt });
    }
  },
);

export const sendStudentHint = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<StudentHintSendResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(
        z.object({
          sessionId: z.string().trim().min(1).max(128),
          text: z.string().trim().min(1).max(300),
        }),
        request.data,
      ) as StudentHintSendRequest;
      const sessionRef = db.doc(`teachingSessions/${input.sessionId}`);
      const sessionSnap = await sessionRef.get();
      if (!sessionSnap.exists) throw appError('INVALID_INPUT', '수업을 찾을 수 없어요.', requestId);
      const session = sessionSnap.data() ?? {};
      if (session.classroomId !== profile.classroomId) throw appError('FORBIDDEN', undefined, requestId);
      if (session.status !== 'teaching') {
        throw appError('SESSION_CLOSED', '진행 중인 수업에만 힌트를 보낼 수 있어요.', requestId);
      }
      await sessionRef.collection('hints').add({
        text: input.text,
        teacherUid: profile.uid,
        createdAt: FieldValue.serverTimestamp(),
      });
      logEvent({
        fn: 'sendStudentHint',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: input.sessionId },
      });
      return { saved: true };
    } catch (error) {
      failCallable(error, { fn: 'sendStudentHint', requestId, uid, startedAt });
    }
  },
);
