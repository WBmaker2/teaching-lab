import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { loadProfile } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { joinClassSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { issueRejoinCode } from './rejoinCode';
import type { JoinClassRequest, JoinClassResponse } from '../../../shared/contracts/classroom';

interface ClassroomDoc {
  name: string;
  code: string;
  grade: number;
  status: 'active' | 'archived';
  memberLimit?: number;
  memberCount?: number;
}

export const joinClass = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<JoinClassResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      if (!uid) throw appError('UNAUTHENTICATED', undefined, requestId);
      const input = parseInput(joinClassSchema, request.data) as JoinClassRequest;
      const code = input.code.trim().toUpperCase();
      const nickname = input.nickname.trim().replace(/\s+/g, ' ');

      const existing = await loadProfile(uid);
      if (existing?.role === 'teacher' || existing?.role === 'admin') {
        throw appError('FORBIDDEN', '선생님 계정으로는 학급에 입장할 수 없어요.', requestId);
      }
      if (existing?.classroomId) {
        const classroomSnap = await db.doc(`classrooms/${existing.classroomId}`).get();
        if (classroomSnap.exists) {
          const classroom = classroomSnap.data() as ClassroomDoc;
          const rejoinCode = await issueRejoinCode(uid, existing.classroomId).catch(() => undefined);
          return {
            classroom: {
              id: existing.classroomId,
              name: classroom.name,
              code: classroom.code,
              grade: classroom.grade,
              studentLabel: existing.label,
            },
            studentLabel: existing.label,
            alreadyJoined: true,
            ...(rejoinCode ? { rejoinCode } : {}),
          };
        }
      }

      if (input.consent !== true) {
        throw appError('INVALID_INPUT', '개인정보 수집·이용 안내를 확인해 주세요.', requestId);
      }

      const found = await db.collection('classrooms').where('code', '==', code).limit(1).get();
      if (found.empty) throw appError('CLASS_NOT_FOUND', undefined, requestId);
      const classroomDoc = found.docs[0];
      const classroom = classroomDoc.data() as ClassroomDoc;
      if (classroom.status !== 'active') {
        throw appError('CLASS_NOT_FOUND', '지금은 입장할 수 없는 학급이에요.', requestId);
      }

      const memberRef = classroomDoc.ref.collection('members').doc(uid);
      const duplicate = await classroomDoc.ref
        .collection('members')
        .where('labelLower', '==', nickname.toLowerCase())
        .limit(1)
        .get();
      if (!duplicate.empty && duplicate.docs[0].id !== uid) {
        throw appError('INVALID_NICKNAME', '같은 별명을 쓰는 친구가 있어요. 다른 별명으로 해 주세요.', requestId);
      }

      const memberLimit = Number(classroom.memberLimit ?? 40);
      await db.runTransaction(async (tx) => {
        const fresh = await tx.get(classroomDoc.ref);
        const memberCount = Number(fresh.data()?.memberCount ?? 0);
        if (memberCount >= memberLimit) throw appError('CLASS_FULL', undefined, requestId);

        tx.set(
          db.doc(`users/${uid}`),
          {
            role: 'student',
            classroomId: classroomDoc.id,
            classroomName: classroom.name,
            label: nickname,
            labelLower: nickname.toLowerCase(),
            consentedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        tx.set(memberRef, {
          uid,
          label: nickname,
          labelLower: nickname.toLowerCase(),
          joinedAt: FieldValue.serverTimestamp(),
          consentedAt: FieldValue.serverTimestamp(),
        });
        tx.update(classroomDoc.ref, {
          memberCount: memberCount + 1,
          updatedAt: FieldValue.serverTimestamp(),
        });
      });

      logEvent({
        fn: 'joinClass',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { classroomId: classroomDoc.id },
      });

      const rejoinCode = await issueRejoinCode(uid, classroomDoc.id).catch(() => undefined);
      return {
        classroom: {
          id: classroomDoc.id,
          name: classroom.name,
          code: classroom.code,
          grade: classroom.grade,
          studentLabel: nickname,
        },
        studentLabel: nickname,
        alreadyJoined: false,
        ...(rejoinCode ? { rejoinCode } : {}),
      };
    } catch (error) {
      failCallable(error, { fn: 'joinClass', requestId, uid, startedAt });
    }
  },
);
