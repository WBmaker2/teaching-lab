export type AppErrorCode =
  | 'AI_BUSY'
  | 'AI_UNAVAILABLE'
  | 'AI_EMPTY'
  | 'AI_INVALID_JSON'
  | 'AI_KEY_REQUIRED'
  | 'AI_KEY_INVALID'
  | 'CLASS_NOT_FOUND'
  | 'CLASS_FULL'
  | 'INVALID_NICKNAME'
  | 'INVALID_INPUT'
  | 'NOT_ENOUGH_TURNS'
  | 'QUOTA_EXCEEDED'
  | 'SESSION_CLOSED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'INTERNAL';

export interface AppErrorPayload {
  code: AppErrorCode;
  message: string;
  retryable: boolean;
  requestId: string;
}

/** Functions가 HttpsError.details로 돌려주는 형태. */
export interface CallableErrorDetails {
  appCode?: AppErrorCode;
  retryable?: boolean;
  requestId?: string;
}
