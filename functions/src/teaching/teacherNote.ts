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
import type { TeacherNoteSaveRequest, TeacherNoteSaveResponse } from '../../../shared/contracts/teacher';

const schema = z.object({
  sessionId: z.string().trim().min(1).max(128),
  text: z.string().trim().max(2000),
});

export const saveTeacherNote = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<TeacherNoteSaveResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(schema, request.data) as TeacherNoteSaveRequest;

      const sessionSnap = await db.doc(`teachingSessions/${input.sessionId}`).get();
      if (!sessionSnap.exists) throw appError('INVALID_INPUT', '수업을 찾을 수 없어요.', requestId);
      const session = sessionSnap.data() ?? {};
      if (session.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', undefined, requestId);
      }

      const noteRef = db.doc(`teachingSessions/${input.sessionId}/teacherNotes/${profile.uid}`);
      if (!input.text) {
        await noteRef.delete();
      } else {
        await noteRef.set({
          teacherUid: profile.uid,
          teacherEmail: profile.email ?? '',
          text: input.text,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      logEvent({
        fn: 'saveTeacherNote',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: input.sessionId, empty: !input.text },
      });

      return { saved: true };
    } catch (error) {
      failCallable(error, { fn: 'saveTeacherNote', requestId, uid, startedAt });
    }
  },
);
