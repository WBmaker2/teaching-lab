import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { auth, db } from '../shared/firebase';
import { requireProfile } from '../shared/auth';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { deleteSessionData } from '../teaching/deleteData';
import { deleteUserApiKey } from '../ai/keyStore';
import type { DataDeletionRequest, DataDeletionResponse } from '../../../shared/contracts/teacher';

export const requestDataDeletion = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 120 },
  async (request): Promise<DataDeletionResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireProfile(uid);
      const input = parseInput(
        z.object({ reason: z.string().trim().max(500).optional() }),
        request.data ?? {},
      ) as DataDeletionRequest;

      if (profile.role === 'teacher') {
        await db.collection('dataDeletionRequests').add({
          uid: profile.uid,
          email: profile.email ?? '',
          role: profile.role,
          reason: input.reason ?? '',
          status: 'requested',
          createdAt: FieldValue.serverTimestamp(),
        });
        logEvent({ fn: 'requestDataDeletion', requestId, uid, durationMs: Date.now() - startedAt, meta: { mode: 'requested' } });
        return { deleted: false, mode: 'requested' };
      }

      const snap = await db
        .collection('teachingSessions')
        .where('studentUid', '==', profile.uid)
        .limit(500)
        .get();
      for (const doc of snap.docs) {
        await deleteSessionData(doc.id);
      }

      if (profile.classroomId) {
        await db.runTransaction(async (tx) => {
          const classroomRef = db.doc(`classrooms/${profile.classroomId}`);
          const classroom = await tx.get(classroomRef);
          if (classroom.exists) {
            tx.update(classroomRef, {
              memberCount: Math.max(0, Number(classroom.data()?.memberCount ?? 1) - 1),
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
          tx.delete(db.doc(`classrooms/${profile.classroomId}/members/${profile.uid}`));
        });
      }

      const usageSnap = await db.collection('aiUsage').where('uid', '==', profile.uid).limit(500).get();
      const usageEventsSnap = await db.collection('aiUsageEvents').where('uid', '==', profile.uid).limit(500).get();
      const refs = [...usageSnap.docs.map((doc) => doc.ref), ...usageEventsSnap.docs.map((doc) => doc.ref)];
      for (let i = 0; i < refs.length; i += 400) {
        const batch = db.batch();
        for (const ref of refs.slice(i, i + 400)) batch.delete(ref);
        await batch.commit();
      }

      await db.doc(`users/${profile.uid}`).delete();
      await deleteUserApiKey(profile.uid).catch(() => undefined);
      await auth.deleteUser(profile.uid).catch(() => undefined);

      logEvent({ fn: 'requestDataDeletion', requestId, uid, durationMs: Date.now() - startedAt, meta: { mode: 'student', sessions: snap.size } });
      return { deleted: true, mode: 'student' };
    } catch (error) {
      failCallable(error, { fn: 'requestDataDeletion', requestId, uid, startedAt });
    }
  },
);
