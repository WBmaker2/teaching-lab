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
import type { ClassroomCreateRequest, ClassroomCreateResponse } from '../../../shared/contracts/teacher';

const schema = z.object({
  name: z.string().trim().min(2, '학급 이름은 2글자 이상이어야 해요.').max(30),
  grade: z.union([z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
});

interface ClassroomDoc {
  name: string;
  code: string;
  grade: 3 | 4 | 5 | 6;
  memberCount?: number;
  memberLimit?: number;
  teacherEmail?: string;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export const classroomCreate = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<ClassroomCreateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(schema, request.data) as ClassroomCreateRequest;

      if (profile.classroomId) {
        const existing = await db.doc(`classrooms/${profile.classroomId}`).get();
        if (existing.exists) {
          const data = existing.data() as ClassroomDoc;
          return {
            classroom: {
              id: existing.id,
              name: data.name,
              code: data.code,
              grade: data.grade,
              memberCount: Number(data.memberCount ?? 0),
              memberLimit: Number(data.memberLimit ?? 40),
              teacherEmail: data.teacherEmail,
            },
            created: false,
          };
        }
      }

      let code = '';
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const candidate = makeCode();
        const found = await db.collection('classrooms').where('code', '==', candidate).limit(1).get();
        if (found.empty) {
          code = candidate;
          break;
        }
      }
      if (!code) throw appError('INTERNAL', '학급 코드를 만들지 못했어요. 다시 시도해 주세요.', requestId);

      const ref = db.collection('classrooms').doc();
      const classroom: ClassroomDoc = {
        name: input.name,
        code,
        grade: input.grade,
        memberCount: 0,
        memberLimit: 40,
        teacherEmail: profile.email ?? '',
      };

      const batch = db.batch();
      batch.set(ref, {
        ...classroom,
        subject: '수학',
        status: 'active',
        teacherId: profile.uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      batch.set(
        db.doc(`users/${profile.uid}`),
        {
          classroomId: ref.id,
          classroomName: classroom.name,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      await batch.commit();

      logEvent({
        fn: 'classroomCreate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { classroomId: ref.id, grade: input.grade },
      });

      return {
        classroom: {
          id: ref.id,
          name: classroom.name,
          code: classroom.code,
          grade: classroom.grade,
          memberCount: 0,
          memberLimit: 40,
          teacherEmail: classroom.teacherEmail,
        },
        created: true,
      };
    } catch (error) {
      failCallable(error, { fn: 'classroomCreate', requestId, uid, startedAt });
    }
  },
);
