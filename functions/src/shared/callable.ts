import { HttpsError } from 'firebase-functions/v2/https';
import { appError } from './errors';
import { logEvent } from './logger';

export function failCallable(
  error: unknown,
  context: { fn: string; requestId: string; uid?: string; startedAt: number },
): never {
  const code =
    error instanceof HttpsError
      ? ((error.details as { appCode?: string } | undefined)?.appCode ?? String(error.code))
      : 'INTERNAL';
  const detail = error instanceof Error ? error.message : String(error);
  logEvent({
    fn: context.fn,
    requestId: context.requestId,
    uid: context.uid,
    durationMs: Date.now() - context.startedAt,
    code,
    meta: { detail: detail.slice(0, 300) },
  });
  if (error instanceof HttpsError) throw error;
  throw appError('INTERNAL', undefined, context.requestId);
}

/**
 * AI 호출 실패(AI_EMPTY, AI_INVALID_JSON, AI_UNAVAILABLE, AI_BUSY)만 폴백 대상으로 판별한다.
 * 키가 없거나 유효하지 않은 경우(AI_KEY_*)는 폴백하지 않고 사용자에게 설정을 안내한다.
 */
export function isAiFailure(error: unknown): boolean {
  if (!(error instanceof HttpsError)) return false;
  const details = error.details as { appCode?: string } | undefined;
  return (
    typeof details?.appCode === 'string' &&
    details.appCode.startsWith('AI_') &&
    details.appCode !== 'AI_KEY_REQUIRED' &&
    details.appCode !== 'AI_KEY_INVALID'
  );
}
