import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import factoryGenerateTemplate from '../../../shared/prompts/factory.generate.v1.md';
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
import { mockFactoryQuestions } from './mock';
import {
  FACTORY_PROMPT_VERSION,
  normalizeGeneratedQuestion,
  toDraftDocument,
  validateQuestion,
  type GeneratedQuestion,
} from './validation';
import type {
  FactoryGenerateRequest,
  FactoryGenerateResponse,
  QuestionBank,
  QuestionDraft,
} from '../../../shared/contracts/factory';

const inputSchema = z.object({
  bankId: z.string().trim().min(1).max(128),
  count: z.number().int().min(3).max(20),
  mix: z.object({
    choice: z.number().int().min(0).max(20),
    ox: z.number().int().min(0).max(20),
    short: z.number().int().min(0).max(20),
  }),
  difficulty: z.object({
    basic: z.number().int().min(0).max(20),
    normal: z.number().int().min(0).max(20),
    advanced: z.number().int().min(0).max(20),
  }),
  instructions: z.string().trim().max(300).optional(),
});

const generatedSchema = z.object({
  questions: z.array(
    z.object({
      kind: z.enum(['choice', 'ox', 'short']),
      text: z.string().default(''),
      options: z.array(z.string()).nullish().transform((value) => value ?? []),
      answerIndex: z.number().int().nullish().transform((value) => value ?? undefined),
      answerText: z.string().nullish().transform((value) => value ?? undefined),
      acceptableAnswers: z.array(z.string()).nullish().transform((value) => value ?? []),
      explanation: z.string().default(''),
      difficulty: z.number().int().nullish().transform((value) => value ?? 2),
      conceptTags: z.array(z.string()).nullish().transform((value) => value ?? []),
      misconceptionTags: z.array(z.string()).nullish().transform((value) => value ?? []),
      sourceQuote: z.string().default(''),
      distractorRationales: z.array(z.string()).nullish().transform((value) => value ?? []),
    }),
  ),
});

function buildPrompt(input: FactoryGenerateRequest, bank: QuestionBank): string {
  const template = factoryGenerateTemplate
    .replaceAll('{{grade}}', String(bank.grade))
    .replaceAll('{{subject}}', bank.subject)
    .replaceAll('{{sourceText}}', bank.sourceText);
  const requestBlock = [
    '',
    '[이번 요청]',
    `- 문항 수: ${input.count}`,
    `- 유형: 4지선다 ${input.mix.choice}개, O/X ${input.mix.ox}개, 단답형 ${input.mix.short}개`,
    `- 난이도: 기초 ${input.difficulty.basic}개, 기본 ${input.difficulty.normal}개, 심화 ${input.difficulty.advanced}개`,
    `- 교사 추가 지시: ${input.instructions || '없음'}`,
    '',
  ].join('\n');
  const marker = 'JSON만 출력:';
  return template.includes(marker)
    ? template.replace(marker, `${requestBlock}\n${marker}`)
    : `${template}\n${requestBlock}`;
}

export const factoryGenerate = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 120 },
  async (request): Promise<FactoryGenerateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(inputSchema, request.data) as FactoryGenerateRequest;
      const mixSum = input.mix.choice + input.mix.ox + input.mix.short;
      const difficultySum = input.difficulty.basic + input.difficulty.normal + input.difficulty.advanced;
      if (mixSum !== input.count) {
        throw appError('INVALID_INPUT', '문항 수와 유형 합계가 맞지 않아요.', requestId);
      }
      if (difficultySum !== input.count) {
        throw appError('INVALID_INPUT', '문항 수와 난이도 합계가 맞지 않아요.', requestId);
      }

      const bankRef = db.doc(`questionBanks/${input.bankId}`);
      const bankSnap = await bankRef.get();
      if (!bankSnap.exists) throw appError('INVALID_INPUT', '문제 은행을 찾을 수 없어요.', requestId);
      const bank = { ...(bankSnap.data() as Omit<QuestionBank, 'id'>), id: bankSnap.id } as QuestionBank;
      if (bank.classroomId !== profile.classroomId) throw appError('FORBIDDEN', undefined, requestId);

      const existingSnap = await bankRef.collection('questions').get();
      const existingTexts = existingSnap.docs.map((doc) => String(doc.data().text ?? ''));

      const access = await getTeacherAiAccess(profile.uid);
      let mock = access.mock;
      await reserveQuota(profile.uid, 'teacher', mock);
      let rawQuestions: GeneratedQuestion[] = [];
      if (access.mock) {
        rawQuestions = mockFactoryQuestions(bank.sourceText, input.count);
      } else {
        try {
          const parsed = await callStructured({
            apiKey: access.apiKey,
            schema: generatedSchema,
            messages: [
              {
                role: 'system',
                content: '너는 초등학교 교사다. 아래 지문에 있는 내용만 사용해 문제를 만든다. JSON만 출력한다.',
              },
              { role: 'user', content: buildPrompt(input, bank) },
            ],
            sessionId: `factory-${bank.id}`,
            requestId,
            effort: 'high',
            temperature: 0.4,
            maxTokens: 8000,
            usageContext: { uid: profile.uid, kind: 'teacher', feature: 'factory_generate', classroomId: profile.classroomId ?? undefined },
          });
          rawQuestions = parsed.questions.map((item) =>
            normalizeGeneratedQuestion({
              ...item,
              answerIndex: item.answerIndex,
              answerText: item.answerText,
              difficulty: item.difficulty === 1 || item.difficulty === 3 ? item.difficulty : 2,
            }),
          );
        } catch (error) {
          if (!isAiFailure(error)) throw error;
          mock = true;
          rawQuestions = mockFactoryQuestions(bank.sourceText, input.count);
        }
      }

      const rejected: { index: number; reason: string }[] = [];
      const saved: QuestionDraft[] = [];
      const batch = db.batch();
      const now = FieldValue.serverTimestamp();

      rawQuestions.forEach((raw, index) => {
        if (raw.text.length < 5 || raw.explanation.length === 0) {
          rejected.push({ index, reason: '발문이나 해설이 비어 있어요.' });
          return;
        }
        const validation = validateQuestion(raw, bank.sourceText, existingTexts);
        const ref = bankRef.collection('questions').doc();
        const document = toDraftDocument(raw, validation, FACTORY_PROMPT_VERSION);
        const { answerIndex, answerText, ...rest } = document;
        const firestoreDocument = {
          ...rest,
          ...(answerIndex !== undefined ? { answerIndex } : {}),
          ...(answerText !== undefined ? { answerText } : {}),
          createdAt: now,
          updatedAt: now,
        };
        batch.set(ref, firestoreDocument);
        existingTexts.push(raw.text);
        saved.push({ ...firestoreDocument, id: ref.id, createdAt: null, updatedAt: null });
      });

      if (saved.length === 0) {
        throw appError('AI_INVALID_JSON', '문제를 만들지 못했어요. 다시 시도해 주세요.', requestId);
      }

      batch.set(
        bankRef,
        {
          status: 'review',
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      await batch.commit();

      logEvent({
        fn: 'factoryGenerate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: {
          bankId: bank.id,
          mock,
          saved: saved.length,
          rejected: rejected.length,
          needsReview: saved.filter((q) => q.status === 'needs_review').length,
        },
      });

      return { questions: saved, rejected, mock };
    } catch (error) {
      failCallable(error, { fn: 'factoryGenerate', requestId, uid, startedAt });
    }
  },
);
