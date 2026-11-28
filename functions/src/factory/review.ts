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
import { normalizeGeneratedQuestion, validateQuestion } from './validation';
import type {
  FactoryReviewRequest,
  FactoryReviewResponse,
  QuestionBank,
  QuestionDraft,
} from '../../../shared/contracts/factory';

const patchSchema = z.object({
  text: z.string().trim().min(5).max(300).optional(),
  options: z.array(z.string().trim().max(80)).max(6).optional(),
  answerIndex: z.number().int().min(0).max(5).nullable().optional(),
  answerText: z.string().trim().max(80).nullable().optional(),
  acceptableAnswers: z.array(z.string().trim().max(80)).max(5).optional(),
  explanation: z.string().trim().min(1).max(300).optional(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  conceptTags: z.array(z.string().trim().max(40)).max(6).optional(),
  misconceptionTags: z.array(z.string().trim().max(80)).max(4).optional(),
  sourceQuote: z.string().trim().max(300).optional(),
});

const schema = z.object({
  bankId: z.string().trim().min(1).max(128),
  questionIds: z.array(z.string().trim().min(1).max(128)).min(1).max(20),
  status: z.enum(['draft', 'approved', 'rejected']).optional(),
  patch: patchSchema.optional(),
});

export const factoryReview = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<FactoryReviewResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(schema, request.data) as FactoryReviewRequest;
      if (!input.status && !input.patch) {
        throw appError('INVALID_INPUT', '변경할 내용이 없어요.', requestId);
      }
      if (input.patch && input.questionIds.length !== 1) {
        throw appError('INVALID_INPUT', '수정은 한 문항씩 해 주세요.', requestId);
      }

      const bankRef = db.doc(`questionBanks/${input.bankId}`);
      const bankSnap = await bankRef.get();
      if (!bankSnap.exists) throw appError('INVALID_INPUT', '문제 은행을 찾을 수 없어요.', requestId);
      const bank = { ...(bankSnap.data() as Omit<QuestionBank, 'id'>), id: bankSnap.id } as QuestionBank;
      if (bank.classroomId !== profile.classroomId) throw appError('FORBIDDEN', undefined, requestId);

      const questionsSnap = await bankRef.collection('questions').get();
      const all = questionsSnap.docs.map(
        (doc) => ({ ...(doc.data() as Omit<QuestionDraft, 'id'>), id: doc.id }) as QuestionDraft,
      );
      const targets = all.filter((question) => input.questionIds.includes(question.id));
      if (targets.length !== input.questionIds.length) {
        throw appError('INVALID_INPUT', '문항을 찾을 수 없어요.', requestId);
      }

      const batch = db.batch();
      const updatedAt = FieldValue.serverTimestamp();

      if (input.patch) {
        const question = targets[0];
        const patch = input.patch;
        const merged = {
          kind: question.kind,
          text: patch.text ?? question.text,
          options: patch.options ?? question.options,
          answerIndex:
            patch.answerIndex === null
              ? undefined
              : (patch.answerIndex ?? question.answerIndex),
          answerText:
            patch.answerText === null ? undefined : (patch.answerText ?? question.answerText),
          acceptableAnswers: patch.acceptableAnswers ?? question.acceptableAnswers,
          explanation: patch.explanation ?? question.explanation,
          difficulty: patch.difficulty ?? question.difficulty,
          conceptTags: patch.conceptTags ?? question.conceptTags,
          misconceptionTags: patch.misconceptionTags ?? question.misconceptionTags,
          sourceQuote: patch.sourceQuote ?? question.sourceQuote,
        };
        const normalized = normalizeGeneratedQuestion(merged);
        const validation = validateQuestion(
          normalized,
          bank.sourceText,
          all.filter((item) => item.id !== question.id).map((item) => item.text),
        );
        const status = input.status ?? (validation.issues.length ? 'needs_review' : 'draft');

        batch.set(
          bankRef.collection('questions').doc(question.id),
          {
            kind: normalized.kind,
            text: normalized.text,
            options: normalized.kind === 'short' ? [] : normalized.options,
            ...(normalized.kind === 'choice' || normalized.kind === 'ox'
              ? normalized.answerIndex !== undefined
                ? { answerIndex: normalized.answerIndex }
                : { answerIndex: FieldValue.delete() }
              : { answerIndex: FieldValue.delete() }),
            ...(normalized.kind === 'short' && normalized.answerText
              ? { answerText: normalized.answerText }
              : { answerText: FieldValue.delete() }),
            acceptableAnswers:
              normalized.kind === 'short' ? normalized.acceptableAnswers : [],
            explanation: normalized.explanation,
            difficulty: normalized.difficulty,
            conceptTags: normalized.conceptTags,
            misconceptionTags: normalized.misconceptionTags,
            sourceQuote: normalized.sourceQuote,
            validation,
            status,
            quality: FieldValue.delete(),
            revisions: FieldValue.arrayUnion({
              at: new Date().toISOString(),
              by: profile.uid,
              fields: Object.keys(patch),
            }),
            updatedAt,
          },
          { merge: true },
        );
      } else {
        if (!input.status) throw appError('INVALID_INPUT', '상태를 선택해 주세요.', requestId);
        for (const question of targets) {
          batch.set(
            bankRef.collection('questions').doc(question.id),
            { status: input.status, updatedAt },
            { merge: true },
          );
        }
      }

      batch.set(bankRef, { status: 'review', updatedAt }, { merge: true });
      await batch.commit();

      logEvent({
        fn: 'factoryReview',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: {
          bankId: bank.id,
          count: targets.length,
          action: input.patch ? 'edit' : input.status ?? 'none',
        },
      });

      return { updated: targets.length };
    } catch (error) {
      failCallable(error, { fn: 'factoryReview', requestId, uid, startedAt });
    }
  },
);
