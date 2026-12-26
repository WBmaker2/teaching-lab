import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import factoryQualityTemplate from '../../../shared/prompts/factory.quality.v1.md';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable, isAiFailure } from '../shared/callable';
import { reserveQuota } from '../shared/quota';
import { getTeacherAiAccess } from '../ai/access';
import { callStructured } from '../ai/parse';
import { mockQuality } from './mock';
import type {
  FactoryQualityRequest,
  FactoryQualityResponse,
  QuestionBank,
  QuestionDraft,
  QuestionQuality,
} from '../../../shared/contracts/factory';

const inputSchema = z.object({
  bankId: z.string().trim().min(1).max(128),
  questionIds: z.array(z.string().trim().min(1).max(128)).max(20).optional(),
});

const qualitySchema = z.object({
  results: z.array(
    z.object({
      index: z.number().int(),
      overall: z.number().min(0).max(100).default(0),
      scores: z
        .object({
          clarity: z.number().min(0).max(100).optional(),
          answerability: z.number().min(0).max(100).optional(),
          curriculumFit: z.number().min(0).max(100).optional(),
          distractorQuality: z.number().min(0).max(100).optional(),
          sourceFidelity: z.number().min(0).max(100).optional(),
          biasSafety: z.number().min(0).max(100).optional(),
        })
        .default({}),
      flags: z.array(z.string()).default([]),
      suggestedEdits: z.array(z.string()).default([]),
      verdict: z.enum(['approve', 'needs_review', 'reject']).default('needs_review'),
    }),
  ),
});

const CRITICAL_FLAGS = new Set(['multiple_answers', 'ambiguous', 'outside_source', 'unsafe', 'personal_data']);

function normalizeQuality(
  raw: z.infer<typeof qualitySchema>['results'][number],
  fallbackGrounded: boolean,
): QuestionQuality {
  const scores = {
    clarity: Math.round(raw.scores.clarity ?? 70),
    answerability: Math.round(raw.scores.answerability ?? 70),
    curriculumFit: Math.round(raw.scores.curriculumFit ?? 70),
    distractorQuality: Math.round(raw.scores.distractorQuality ?? 70),
    sourceFidelity: Math.round(raw.scores.sourceFidelity ?? (fallbackGrounded ? 85 : 30)),
    biasSafety: Math.round(raw.scores.biasSafety ?? 90),
  };
  return {
    overall: Math.round(raw.overall),
    scores,
    flags: [...new Set(raw.flags)].slice(0, 10),
    suggestedEdits: raw.suggestedEdits.slice(0, 5),
    verdict: raw.verdict,
  };
}

function qualityPrompt(bank: QuestionBank, questions: QuestionDraft[]): string {
  const payload = questions.map((question) => ({
    kind: question.kind,
    text: question.text,
    options: question.options,
    answerIndex: question.answerIndex,
    answerText: question.answerText,
    acceptableAnswers: question.acceptableAnswers,
    explanation: question.explanation,
    sourceQuote: question.sourceQuote,
  }));
  return [
    factoryQualityTemplate,
    '',
    '[지문]',
    bank.sourceText,
    '',
    '[검수할 문제]',
    JSON.stringify(payload, null, 2),
  ].join('\n');
}

export const factoryQuality = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 90 },
  async (request): Promise<FactoryQualityResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(inputSchema, request.data) as FactoryQualityRequest;

      const bankRef = db.doc(`questionBanks/${input.bankId}`);
      const bankSnap = await bankRef.get();
      if (!bankSnap.exists) throw appError('INVALID_INPUT', '문제 은행을 찾을 수 없어요.', requestId);
      const bank = { ...(bankSnap.data() as Omit<QuestionBank, 'id'>), id: bankSnap.id } as QuestionBank;
      if (bank.classroomId !== profile.classroomId) throw appError('FORBIDDEN', undefined, requestId);

      const allSnap = await bankRef.collection('questions').get();
      const all = allSnap.docs.map((doc) => ({ ...(doc.data() as Omit<QuestionDraft, 'id'>), id: doc.id }) as QuestionDraft);
      const targets = input.questionIds?.length
        ? all.filter((question) => input.questionIds!.includes(question.id))
        : all.filter((question) => question.status !== 'rejected');
      if (targets.length === 0) throw appError('INVALID_INPUT', '검수할 문제가 없어요.', requestId);

      let results: QuestionQuality[] = [];
      const access = await getTeacherAiAccess(profile.uid);
      let mock = access.mock;
      await reserveQuota(profile.uid, 'teacher', mock);
      if (!access.mock) {
        try {
          const parsed = await callStructured({
            apiKey: access.apiKey,
            schema: qualitySchema,
            messages: [
              {
                role: 'system',
                content: '너는 초등학교 문항 검수자다. 지문과 문제를 비교해 JSON으로만 평가한다.',
              },
              { role: 'user', content: qualityPrompt(bank, targets) },
            ],
            sessionId: `factory-quality-${bank.id}`,
            requestId,
            effort: 'high',
            temperature: 0.1,
            maxTokens: 6000,
            usageContext: { uid: profile.uid, kind: 'teacher', feature: 'factory_quality', classroomId: profile.classroomId ?? undefined },
          });
          results = targets.map((question, index) => {
            const found = parsed.results.find((item) => item.index === index) ?? parsed.results[index];
            const fallback = mockQuality(88, question.validation?.sourceGrounded ?? true);
            return found ? normalizeQuality(found, question.validation?.sourceGrounded ?? true) : fallback;
          });
        } catch (error) {
          if (!isAiFailure(error)) throw error;
          mock = true;
        }
      }
      if (mock || results.length === 0) {
        results = targets.map((question) =>
          mockQuality(
            question.validation?.issues.length ? 62 : 88,
            question.validation?.sourceGrounded ?? true,
          ),
        );
      }

      const batch = db.batch();
      targets.forEach((question, index) => {
        const quality = results[index];
        const critical = quality.flags.some((flag) => CRITICAL_FLAGS.has(flag));
        const nextStatus =
          question.status === 'approved'
            ? 'approved'
            : quality.overall < 70 || critical
              ? 'needs_review'
              : 'draft';
        batch.set(
          bankRef.collection('questions').doc(question.id),
          {
            quality,
            status: nextStatus,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      });
      batch.set(bankRef, { updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      await batch.commit();

      logEvent({
        fn: 'factoryQuality',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { bankId: bank.id, counted: targets.length, mock },
      });

      return { updated: targets.length, mock };
    } catch (error) {
      failCallable(error, { fn: 'factoryQuality', requestId, uid, startedAt });
    }
  },
);
