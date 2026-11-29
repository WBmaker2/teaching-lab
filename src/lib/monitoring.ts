import { api } from './functions';

let lastReportAt = 0;

/** 클라이언트 오류를 서버에 남긴다. 인증 전·네트워크 오류는 조용히 무시한다. */
export function reportClientError(error: unknown, context?: string): void {
  const now = Date.now();
  if (now - lastReportAt < 5_000) return;
  lastReportAt = now;
  const normalized = error instanceof Error ? error : new Error(String(error));
  void api
    .logClientError({
      message: `${context ? `[${context}] ` : ''}${normalized.message}`.slice(0, 500),
      stack: normalized.stack?.slice(0, 4000),
      url: `${window.location.origin}${window.location.pathname}`.slice(0, 500),
      userAgent: navigator.userAgent.slice(0, 500),
    })
    .catch(() => undefined);
}

export function installGlobalErrorReporting(): void {
  window.addEventListener('error', (event) => {
    reportClientError(event.error ?? event.message, 'window.error');
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, 'unhandledrejection');
  });
}
