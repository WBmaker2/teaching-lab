import { createHash } from 'node:crypto';

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 12);
}

/**
 * 학생 발화 원문은 로그에 남기지 않는다.
 * 남기는 것: 요청 ID, 함수명, 소요 시간, UID 해시, 오류 코드.
 */
export function logEvent(event: {
  fn: string;
  requestId: string;
  uid?: string;
  durationMs?: number;
  code?: string;
  meta?: Record<string, string | number | boolean>;
}): void {
  const payload = {
    severity: event.code ? 'WARNING' : 'INFO',
    fn: event.fn,
    requestId: event.requestId,
    uidHash: event.uid ? hash(event.uid) : undefined,
    durationMs: event.durationMs,
    code: event.code,
    ...event.meta,
  };
  console.log(JSON.stringify(payload));
}
