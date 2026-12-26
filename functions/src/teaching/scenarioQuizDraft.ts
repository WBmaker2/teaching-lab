import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import scenarioQuizTemplate from '../../../shared/prompts/scenario.quiz.v1.md';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable, isAiFailure } from '../shared/callable';
import { reserveQuota } from '../shared/quota';
import { getTeacherAiAccess } from '../ai/access';
import { callStructured } from '../ai/parse';
import { SUBJECTS } from '../../../shared/contracts/teaching';
import type {
  ScenarioQuizDraftQuestion,
  ScenarioQuizDraftRequest,
  ScenarioQuizDraftResponse,
} from '../../../shared/contracts/teacher';

const inputSchema = z.object({
  title: z.string().trim().min(2).max(60),
  grade: z.union([z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
  subject: z.enum([...SUBJECTS]),
  topic: z.string().trim().min(2).max(120),
  standards: z.array(z.string().trim().max(40)).max(5),
  concepts: z
    .array(
      z.object({
        label: z.string().trim().max(40),
        description: z.string().trim().max(160),
      }),
    )
    .max(5),
  misconceptions: z
    .array(
      z.object({
        statement: z.string().trim().max(160),
        correction: z.string().trim().max(200),
      }),
    )
    .max(3),
});

const generatedSchema = z.object({
  questions: z
    .array(
      z.object({
        kind: z.enum(['choice', 'ox', 'short']),
        text: z.string().default(''),
        options: z.array(z.string()).nullish().transform((value) => value ?? []),
        answerIndex: z.number().int().nullish(),
        answerText: z.string().nullish(),
        acceptableAnswers: z.array(z.string()).nullish().transform((value) => value ?? []),
        explanation: z.string().default(''),
      }),
    )
    .min(1)
    .max(6),
});

function clean(value: string, max: number): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, max);
}

function normalizeQuestion(raw: z.infer<typeof generatedSchema>['questions'][number]): ScenarioQuizDraftQuestion | null {
  const text = clean(raw.text, 300);
  const explanation = clean(raw.explanation, 300);
  if (text.length < 5 || explanation.length === 0) return null;

  if (raw.kind === 'choice') {
    const options = raw.options.map((option) => clean(option, 80)).filter(Boolean).slice(0, 4);
    if (options.length !== 4) return null;
    const answerIndex = raw.answerIndex;
    if (answerIndex === null || answerIndex === undefined || answerIndex < 0 || answerIndex >= 4) return null;
    return { kind: 'choice', text, options, answerIndex, acceptableAnswers: [], explanation };
  }

  if (raw.kind === 'ox') {
    const answerText = clean(raw.answerText ?? '', 1).toUpperCase();
    const answerIndex =
      raw.answerIndex === 0 || raw.answerIndex === 1
        ? raw.answerIndex
        : answerText === 'O'
          ? 0
          : answerText === 'X'
            ? 1
            : 0;
    return { kind: 'ox', text, options: ['O', 'X'], answerIndex, acceptableAnswers: [], explanation };
  }

  const answerText = clean(raw.answerText ?? '', 80);
  const acceptableAnswers = raw.acceptableAnswers
    .map((answer) => clean(answer, 80))
    .filter(Boolean)
    .slice(0, 5);
  if (answerText.length === 0 && acceptableAnswers.length === 0) return null;
  return {
    kind: 'short',
    text,
    options: [],
    answerText: answerText || acceptableAnswers[0],
    acceptableAnswers: acceptableAnswers.length > 0 ? acceptableAnswers : [answerText],
    explanation,
  };
}

function normalize(parsed: z.infer<typeof generatedSchema>): ScenarioQuizDraftResponse {
  const questions = parsed.questions.map(normalizeQuestion).filter((question): question is ScenarioQuizDraftQuestion => Boolean(question));
  const byKind = {
    choice: questions.find((question) => question.kind === 'choice'),
    ox: questions.find((question) => question.kind === 'ox'),
    short: questions.find((question) => question.kind === 'short'),
  };
  if (!byKind.choice || !byKind.ox || !byKind.short) {
    throw appError('AI_INVALID_JSON', 'AI가 쪽지시험 3문항을 만들지 못했어요. 다시 시도해 주세요.');
  }
  return { questions: [byKind.choice, byKind.ox, byKind.short], mock: false, fallback: false };
}

function mockQuiz(input: ScenarioQuizDraftRequest): ScenarioQuizDraftResponse {
  const concept = input.concepts[0]?.label || input.topic;
  const description =
    input.concepts[0]?.description ||
    `${input.topic}의 뜻을 자기 말로 설명하고 예를 들어 보기`;
  const misconception = input.misconceptions[0]?.statement || `${input.topic}은 그냥 외우면 된다.`;
  const correction =
    input.misconceptions[0]?.correction ||
    `${input.topic}의 원리를 예시와 함께 이해하고 자기 말로 설명해야 한다.`;

  return {
    questions: [
      {
        kind: 'choice',
        text: `${concept}에 대한 설명으로 가장 알맞은 것은?`,
        options: [
          description,
          `${concept}은 항상 외우기만 하면 된다.`,
          `${concept}은 실제 생활과 관계없다.`,
          `${concept}은 한 번만 보면 저절로 알게 된다.`,
        ],
        answerIndex: 0,
        acceptableAnswers: [],
        explanation: description,
      },
      {
        kind: 'ox',
        text: `“${misconception}”는 바른 설명이다.`,
        options: ['O', 'X'],
        answerIndex: 1,
        acceptableAnswers: [],
        explanation: correction,
      },
      {
        kind: 'short',
        text: `${input.topic}을 한 문장으로 설명해 보세요.`,
        options: [],
        answerText: description,
        acceptableAnswers: [description, concept],
        explanation: correction,
      },
    ],
    mock: true,
    fallback: false,
  };
}

function buildPrompt(input: ScenarioQuizDraftRequest): string {
  const concepts = input.concepts.length
    ? input.concepts.map((concept) => `- ${concept.label}: ${concept.description}`).join('\n')
    : '(없음)';
  const misconceptions = input.misconceptions.length
    ? input.misconceptions
        .map((misconception) => `- ${misconception.statement}\n  바른 설명: ${misconception.correction}`)
        .join('\n')
    : '(없음)';
  return scenarioQuizTemplate
    .replaceAll('{{title}}', input.title)
    .replaceAll('{{grade}}', String(input.grade))
    .replaceAll('{{subject}}', input.subject)
    .replaceAll('{{topic}}', input.topic)
    .replaceAll('{{standards}}', input.standards.join(', ') || '(성취기준 미선택)')
    .replaceAll('{{concepts}}', concepts)
    .replaceAll('{{misconceptions}}', misconceptions);
}

export const scenarioQuizDraft = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 60 },
  async (request): Promise<ScenarioQuizDraftResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(inputSchema, request.data) as ScenarioQuizDraftRequest;
      const access = await getTeacherAiAccess(profile.uid);
      const mock = access.mock;
      await reserveQuota(profile.uid, 'teacher', mock);

      if (access.mock) {
        const fallback = mockQuiz(input);
        logEvent({
          fn: 'scenarioQuizDraft',
          requestId,
          uid,
          durationMs: Date.now() - startedAt,
          meta: { mock: true, fallback: false },
        });
        return fallback;
      }

      try {
        const parsed = await callStructured({
          apiKey: access.apiKey,
          schema: generatedSchema,
          messages: [
            {
              role: 'system',
              content:
                '너는 초등학교 쪽지시험을 출제하는 교사다. 학생이 설명한 내용만으로 답할 수 있는 문제를 만든다. 설명 없이 JSON만 출력한다.',
            },
            { role: 'user', content: buildPrompt(input) },
          ],
          sessionId: `scenario-quiz-${profile.uid}`,
          requestId,
          effort: 'high',
          temperature: 0.4,
          maxTokens: 5000,
          usageContext: { uid: profile.uid, kind: 'teacher', feature: 'scenario_quiz', classroomId: profile.classroomId ?? undefined },
        });
        const result = normalize(parsed);
        logEvent({
          fn: 'scenarioQuizDraft',
          requestId,
          uid,
          durationMs: Date.now() - startedAt,
          meta: { mock: false, fallback: false, questions: result.questions.length },
        });
        return result;
      } catch (error) {
        if (!isAiFailure(error)) throw error;
        const fallback = mockQuiz(input);
        logEvent({
          fn: 'scenarioQuizDraft',
          requestId,
          uid,
          durationMs: Date.now() - startedAt,
          meta: { mock: false, fallback: true },
        });
        return { ...fallback, mock: false, fallback: true };
      }
    } catch (error) {
      failCallable(error, { fn: 'scenarioQuizDraft', requestId, uid, startedAt });
    }
  },
);
