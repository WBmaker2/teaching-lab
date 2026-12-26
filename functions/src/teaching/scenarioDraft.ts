import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import scenarioDraftTemplate from '../../../shared/prompts/scenario.draft.v1.md';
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
  ScenarioDraftRequest,
  ScenarioDraftResponse,
} from '../../../shared/contracts/teacher';

const inputSchema = z.object({
  title: z.string().trim().min(2).max(60),
  grade: z.union([z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
  subject: z.enum([...SUBJECTS]),
  topic: z.string().trim().min(2).max(120),
  standards: z.array(z.string().trim().max(40)).max(5),
});

const generatedSchema = z.object({
  concepts: z
    .array(
      z.object({
        label: z.string().default(''),
        description: z.string().default(''),
        keywords: z.array(z.string()).nullish().transform((value) => value ?? []),
      }),
    )
    .min(1)
    .max(6),
  misconceptions: z
    .array(
      z.object({
        statement: z.string().default(''),
        correction: z.string().default(''),
        probes: z.array(z.string()).nullish().transform((value) => value ?? []),
      }),
    )
    .min(1)
    .max(4),
});

function clean(value: string, max: number): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, max);
}

function normalize(input: ScenarioDraftRequest, parsed: z.infer<typeof generatedSchema>): ScenarioDraftResponse {
  const concepts = parsed.concepts
    .map((concept) => ({
      label: clean(concept.label, 40),
      description: clean(concept.description, 160),
      keywords: concept.keywords
        .map((keyword) => clean(keyword, 30))
        .filter(Boolean)
        .slice(0, 5),
    }))
    .filter((concept) => concept.label.length > 1 && concept.description.length > 1)
    .slice(0, 3);
  const misconceptions = parsed.misconceptions
    .map((misconception) => {
      const probes = misconception.probes
        .map((probe) => clean(probe, 200))
        .filter(Boolean)
        .slice(0, 3);
      return {
        statement: clean(misconception.statement, 160),
        correction: clean(misconception.correction, 200),
        probes: probes.length > 0 ? probes : [`${input.topic}에 대해 예를 들어 설명해 줄래?`],
      };
    })
    .filter((misconception) => misconception.statement.length > 1 && misconception.correction.length > 1)
    .slice(0, 2);

  if (concepts.length === 0 || misconceptions.length === 0) {
    throw appError('AI_INVALID_JSON', 'AI가 초안을 만들지 못했어요. 다시 시도해 주세요.');
  }

  return { concepts, misconceptions, mock: false, fallback: false };
}

function mockDraft(input: ScenarioDraftRequest): ScenarioDraftResponse {
  const words = input.topic
    .split(/[\s,·]+/)
    .map((word) => word.trim())
    .filter((word) => word.length >= 2)
    .slice(0, 4);
  return {
    concepts: [
      {
        label: input.topic.slice(0, 40),
        description: `${input.topic}의 뜻을 자기 말로 설명하고, 생활 속 예를 들어 보기`,
        keywords: words.length > 0 ? words : ['뜻', '예시'],
      },
      {
        label: '예시로 설명하기',
        description: `${input.topic}을 구체적인 예와 연결해 친구에게 설명하기`,
        keywords: ['예시', '비교', '설명'],
      },
    ],
    misconceptions: [
      {
        statement: `${input.topic}은(는) 그냥 외우면 된다고 생각해.`,
        correction: `${input.topic}의 원리를 예시와 함께 이해하고 자기 말로 설명해야 해.`,
        probes: [
          `${input.topic}을 예를 들어 설명해 줄래?`,
          '왜 그렇게 생각하는지 이유도 말해 줄래?',
        ],
      },
    ],
    mock: true,
    fallback: false,
  };
}

function buildPrompt(input: ScenarioDraftRequest): string {
  return scenarioDraftTemplate
    .replaceAll('{{title}}', input.title)
    .replaceAll('{{grade}}', String(input.grade))
    .replaceAll('{{subject}}', input.subject)
    .replaceAll('{{topic}}', input.topic)
    .replaceAll('{{standards}}', input.standards.join(', ') || '(성취기준 미선택)');
}

export const scenarioDraft = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 60 },
  async (request): Promise<ScenarioDraftResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(inputSchema, request.data) as ScenarioDraftRequest;
      const access = await getTeacherAiAccess(profile.uid);
      const mock = access.mock;
      await reserveQuota(profile.uid, 'teacher', mock);

      if (access.mock) {
        const fallback = mockDraft(input);
        logEvent({
          fn: 'scenarioDraft',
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
                '너는 초등학교 수업을 설계하는 교사다. 성취기준과 주제에 맞는 핵심 개념과 오개념을 만든다. 설명 없이 JSON만 출력한다.',
            },
            { role: 'user', content: buildPrompt(input) },
          ],
          sessionId: `scenario-draft-${profile.uid}`,
          requestId,
          effort: 'high',
          temperature: 0.5,
          maxTokens: 4000,
          usageContext: { uid: profile.uid, kind: 'teacher', feature: 'scenario_draft', classroomId: profile.classroomId ?? undefined },
        });
        const result = normalize(input, parsed);
        logEvent({
          fn: 'scenarioDraft',
          requestId,
          uid,
          durationMs: Date.now() - startedAt,
          meta: { mock: false, fallback: false, concepts: result.concepts.length, misconceptions: result.misconceptions.length },
        });
        return result;
      } catch (error) {
        if (!isAiFailure(error)) throw error;
        const fallback = mockDraft(input);
        logEvent({
          fn: 'scenarioDraft',
          requestId,
          uid,
          durationMs: Date.now() - startedAt,
          meta: { mock: false, fallback: true },
        });
        return { ...fallback, mock: false, fallback: true };
      }
    } catch (error) {
      failCallable(error, { fn: 'scenarioDraft', requestId, uid, startedAt });
    }
  },
);
