import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebase';
import { kstDate } from './time';

export type AiUsageKind = 'student' | 'teacher';

export interface AiUsageContext {
  uid: string;
  kind: AiUsageKind;
  feature: string;
  /** 학급 단위 사용량 대시보드에 쓴다. */
  classroomId?: string;
}

export interface AiUsageInfo {
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  costUsd: number;
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function rateFromEnv(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/**
 * Gemini usageMetadata 에서 토큰과 예상 원가를 꺼낸다.
 * 기본 단가는 Gemini 3.5 Flash-Lite 유료 요금(입력 $0.30 / 출력 $2.50 per 1M, 생각 토큰 포함)이다.
 * 무료 등급으로 쓰는 경우 실제 청구는 $0 이므로 화면에는 '예상 원가'로 표시한다.
 */
export function usageFromResponse(raw: unknown): AiUsageInfo {
  const usage = (raw ?? {}) as {
    promptTokenCount?: unknown;
    candidatesTokenCount?: unknown;
    thoughtsTokenCount?: unknown;
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    completion_tokens_details?: { reasoning_tokens?: unknown };
  };
  const promptTokens = Math.round(numberValue(usage.promptTokenCount ?? usage.prompt_tokens));
  const completionTokens = Math.round(numberValue(usage.candidatesTokenCount ?? usage.completion_tokens));
  const reasoningTokens = Math.round(
    numberValue(usage.thoughtsTokenCount ?? usage.completion_tokens_details?.reasoning_tokens),
  );
  const inputRate = rateFromEnv('GEMINI_INPUT_USD_PER_MILLION', 0.3);
  const outputRate = rateFromEnv('GEMINI_OUTPUT_USD_PER_MILLION', 2.5);
  const costUsd = (promptTokens * inputRate + (completionTokens + reasoningTokens) * outputRate) / 1_000_000;
  return {
    promptTokens,
    completionTokens,
    reasoningTokens,
    costUsd: Math.max(0, costUsd),
  };
}

/** 사용자 일일 사용량과 학급별 사용 이벤트를 기록한다. AI 응답 실패와 무관하게 호출한다. */
export async function recordAiUsage(args: AiUsageContext & {
  usage: AiUsageInfo;
  model: string;
  sessionId: string;
}): Promise<void> {
  const date = kstDate();
  const { usage } = args;

  await db.doc(`aiUsage/${args.uid}_${date}`).set(
    {
      uid: args.uid,
      date,
      kind: args.kind,
      feature: args.feature,
      calls: FieldValue.increment(1),
      promptTokens: FieldValue.increment(usage.promptTokens),
      completionTokens: FieldValue.increment(usage.completionTokens),
      reasoningTokens: FieldValue.increment(usage.reasoningTokens),
      costUsd: FieldValue.increment(usage.costUsd),
      lastModel: args.model,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  // 학급·세션별 예상 원가를 나중에 집계할 수 있도록 이벤트를 남긴다.
  await db.collection('aiUsageEvents').add({
    uid: args.uid,
    classroomId: args.classroomId ?? null,
    feature: args.feature,
    kind: args.kind,
    sessionId: args.sessionId,
    model: args.model,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    reasoningTokens: usage.reasoningTokens,
    costUsd: usage.costUsd,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
  });

  const teachingSessionId = args.sessionId.startsWith('teachingSessions/')
    ? args.sessionId.slice('teachingSessions/'.length)
    : args.sessionId;
  if (
    !teachingSessionId.startsWith('factory-') &&
    !teachingSessionId.startsWith('scenario-') &&
    !teachingSessionId.startsWith('ai-health-') &&
    !teachingSessionId.startsWith('preview')
  ) {
    try {
      await db.doc(`teachingSessions/${teachingSessionId}`).update({
        aiCostUsd: FieldValue.increment(usage.costUsd),
        aiCalls: FieldValue.increment(1),
      });
    } catch {
      // 수업 세션이 아닌 호출(문제 생성 등)은 무시한다.
    }
  }

  // 로그에는 토큰·비용만 남기고 프롬프트 원문은 남기지 않는다.
  console.log(
    JSON.stringify({
      severity: 'INFO',
      fn: 'aiUsage',
      feature: args.feature,
      model: args.model,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      reasoningTokens: usage.reasoningTokens,
      costUsd: Math.round(usage.costUsd * 1_000_000) / 1_000_000,
      sessionId: args.sessionId,
    }),
  );
}
