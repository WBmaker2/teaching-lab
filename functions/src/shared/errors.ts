import { HttpsError } from 'firebase-functions/v2/https';
import { randomUUID } from 'node:crypto';
import type { AppErrorCode } from '../../../shared/contracts/errors';

const RETRYABLE: AppErrorCode[] = ['AI_BUSY', 'AI_UNAVAILABLE', 'AI_EMPTY', 'AI_INVALID_JSON', 'INTERNAL'];

const DEFAULT_MESSAGE: Record<AppErrorCode, string> = {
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

export type ErrorCode = AppErrorCode;

/**
 * 학생에게 내부 코드·키·스택을 노출하지 않는다.
 * 클라이언트는 details.appCode 로 분기하고, message 만 그대로 보여 준다.
 */
export function appError(code: AppErrorCode, message?: string, requestId?: string): HttpsError {
  const status =
    code === 'UNAUTHENTICATED'
      ? 'unauthenticated'
      : code === 'FORBIDDEN' || code === 'SESSION_CLOSED'
        ? 'permission-denied'
        : code === 'INVALID_INPUT' || code === 'INVALID_NICKNAME' || code === 'NOT_ENOUGH_TURNS'
          ? 'invalid-argument'
          : code === 'CLASS_NOT_FOUND'
            ? 'not-found'
            : code === 'QUOTA_EXCEEDED' || code === 'CLASS_FULL'
              ? 'resource-exhausted'
              : code === 'AI_KEY_REQUIRED'
                ? 'failed-precondition'
                : code === 'AI_KEY_INVALID'
                  ? 'invalid-argument'
                  : code.startsWith('AI_')
                    ? 'unavailable'
                    : 'internal';

  return new HttpsError(status, message ?? DEFAULT_MESSAGE[code], {
    appCode: code,
    retryable: RETRYABLE.includes(code),
    requestId: requestId ?? newRequestId(),
  });
}

export function newRequestId(): string {
  return `req_${randomUUID()}`;
}
