import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { deleteSessionData } from './deleteData';

const schema = z.object({
  sessionId: z.string().trim().min(1).max(128),
});

export const deleteSession = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<{ deleted: boolean }> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(schema, request.data) as { sessionId: string };
      const sessionSnap = await db.doc(`teachingSessions/${input.sessionId}`).get();
      if (!sessionSnap.exists) throw appError('INVALID_INPUT', '수업을 찾을 수 없어요.', requestId);
      if (sessionSnap.data()?.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', undefined, requestId);
      }
      await deleteSessionData(input.sessionId);
      logEvent({
        fn: 'deleteSession',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: input.sessionId },
      });
      return { deleted: true };
    } catch (error) {
      failCallable(error, { fn: 'deleteSession', requestId, uid, startedAt });
    }
  },
);
