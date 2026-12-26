import type { AppErrorCode, CallableErrorDetails } from '../../shared/contracts/errors';

export class AppError extends Error {
  readonly code: AppErrorCode | 'UNKNOWN';
  readonly retryable: boolean;
  readonly requestId: string;

  constructor(args: { code?: AppErrorCode; message: string; retryable?: boolean; requestId?: string }) {
    super(args.message);
    this.name = 'AppError';
    this.code = args.code ?? 'UNKNOWN';
    this.retryable = args.retryable ?? false;
    this.requestId = args.requestId ?? '';
  }
}

const FALLBACK: Partial<Record<AppErrorCode, string>> = {
  AI_BUSY: '친구들이 몰려서 잠깐 기다려야 해요.',
  AI_UNAVAILABLE: '하니가 잠깐 쉬고 있어요.',
  AI_EMPTY: '하니가 설명을 정리하다가 놓쳤어요. 다시 말해 볼까요?',
  AI_INVALID_JSON: '하니가 설명을 정리하다가 놓쳤어요. 다시 말해 볼까요?',
  AI_KEY_REQUIRED: 'Gemini API 키가 연결되지 않았어요. 선생님 설정에서 키를 연결해 주세요.',
  AI_KEY_INVALID: 'Gemini API 키가 유효하지 않아요. 설정에서 키를 다시 확인해 주세요.',
  CLASS_NOT_FOUND: '학급 코드를 다시 확인해 주세요.',
  CLASS_FULL: '이 학급은 자리가 다 찼어요. 선생님께 알려 주세요.',
  INVALID_NICKNAME: '별명은 2~10글자로 정해 주세요.',
  INVALID_INPUT: '입력한 내용을 다시 확인해 주세요.',
  NOT_ENOUGH_TURNS: '설명을 조금 더 들려주세요. 4번 이상 이야기하면 하니가 시험을 볼 수 있어요.',
  QUOTA_EXCEEDED: '오늘은 여기까지! 내일 다시 만나요.',
  SESSION_CLOSED: '이미 끝난 수업이에요. 새 수업을 시작해 주세요.',
  UNAUTHENTICATED: '로그인이 필요해요.',
  FORBIDDEN: '이 수업에 접근할 수 없어요.',
  INTERNAL: '잠시 문제가 생겼어요. 다시 시도해 주세요.',
};

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const raw = error as {
    message?: string;
    details?: CallableErrorDetails;
    code?: string;
  };
  const details = raw?.details;
  const message = typeof raw?.message === 'string' ? raw.message : '';
  const cleanedMessage = message.replace(/\s*\[\d{3}\]\s*$/, '');
  const hasKorean = /[가-힣]/.test(cleanedMessage);
  const code = details?.appCode;
  const isAppCheckFailure = raw?.code === 'functions/unauthenticated';
  const fallback = isAppCheckFailure
    ? '앱을 새로고침한 뒤 다시 시도해 주세요.'
    : (code && FALLBACK[code]) || '잠시 문제가 생겼어요. 다시 시도해 주세요.';
  return new AppError({
    code,
    message: hasKorean ? cleanedMessage : fallback,
    retryable: details?.retryable ?? false,
    requestId: details?.requestId ?? '',
  });
}
