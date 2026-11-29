import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebase';
import { appError } from './errors';
import { kstDate, kstMonth } from './time';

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

/** OpenCode/OpenAI 호환 usage 객체에서 토큰과 원가를 꺼낸다. */
export function usageFromResponse(raw: unknown): AiUsageInfo {
  const usage = (raw ?? {}) as {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    completion_tokens_details?: { reasoning_tokens?: unknown };
    opencode?: { list_cost?: unknown };
  };
  return {
    promptTokens: Math.round(numberValue(usage.prompt_tokens)),
    completionTokens: Math.round(numberValue(usage.completion_tokens)),
    reasoningTokens: Math.round(numberValue(usage.completion_tokens_details?.reasoning_tokens)),
    costUsd: Math.max(0, numberValue(usage.opencode?.list_cost)),
  };
}

export function monthlyBudgetLimit(): number {
  const parsed = Number(process.env.AI_MONTHLY_BUDGET_USD);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 60;
}

/**
 * 월 예산 소프트 캡. 호출 전에 확인하고, 넘으면 AI 기능을 멈춘다.
 * Go 구독 allowance와 별개로 list_cost 기준의 보수적인 캡이다.
 */
export async function checkBudget(): Promise<void> {
  const snap = await db.doc('system/aiBudget').get();
  if (!snap.exists) return;
  const data = snap.data() ?? {};
  if (data.month !== kstMonth()) return;
  if (Number(data.costUsd ?? 0) >= monthlyBudgetLimit()) {
    throw appError('AI_UNAVAILABLE', '이번 달 AI 사용이 한도에 도달했어요. 선생님께 알려 주세요.');
  }
}

/** 사용자 일일 사용량과 앱 전체 월 예산을 기록한다. AI 응답 실패와 무관하게 호출한다. */
export async function recordAiUsage(args: AiUsageContext & {
  usage: AiUsageInfo;
  model: string;
  sessionId: string;
}): Promise<void> {
  const date = kstDate();
  const month = kstMonth();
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

  // 학급·세션별 원가를 나중에 집계할 수 있도록 이벤트를 남긴다.
  await db.collection('aiUsageEvents').add({
    uid: args.uid,
    classroomId: args.classroomId ?? null,
    feature: args.feature,
    kind: args.kind,
    sessionId: args.sessionId,
    model: args.model,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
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

  const budgetRef = db.doc('system/aiBudget');
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(budgetRef);
    const current = snap.exists ? snap.data() ?? {} : {};
    const monthCost = current.month === month ? Number(current.costUsd ?? 0) : 0;
    tx.set(
      budgetRef,
      {
        month,
        costUsd: monthCost + usage.costUsd,
        calls: Number(current.month === month ? current.calls ?? 0 : 0) + 1,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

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
      costUsd: usage.costUsd,
      sessionId: args.sessionId,
    }),
  );
}
