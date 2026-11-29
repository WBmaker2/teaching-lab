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
import type { FactoryCreateBankRequest, FactoryCreateBankResponse } from '../../../shared/contracts/factory';
import { SUBJECTS } from '../../../shared/contracts/teaching';

const schema = z.object({
  title: z.string().trim().min(2).max(60),
  sourceText: z.string().trim().min(20, '지문은 20글자 이상이어야 해요.').max(20000),
  grade: z.union([z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
  subject: z.enum([...SUBJECTS]),
  standards: z.array(z.string().trim().max(40)).max(5),
  sourceType: z.enum(['text', 'image', 'pdf']).optional(),
});

export const factoryCreateBank = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<FactoryCreateBankResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(schema, request.data) as FactoryCreateBankRequest;

      const ref = db.collection('questionBanks').doc();
      await ref.set({
        classroomId: profile.classroomId,
        teacherId: profile.uid,
        title: input.title,
        sourceType: input.sourceType ?? 'text',
        sourceText: input.sourceText,
        extractedText: input.sourceText,
        grade: input.grade,
        subject: input.subject,
        standards: input.standards,
        status: 'ready',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'factoryCreateBank',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { bankId: ref.id, chars: input.sourceText.length },
      });

      return { bankId: ref.id };
    } catch (error) {
      failCallable(error, { fn: 'factoryCreateBank', requestId, uid, startedAt });
    }
  },
);
