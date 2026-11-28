import { describe, expect, it } from 'vitest';
import { toAppError } from './errors';

describe('toAppError', () => {
  it('앱 체크/인증 실패는 새로고침을 안내한다', () => {
    const error = toAppError({
      code: 'functions/unauthenticated',
      message: 'Unauthenticated',
    });
    expect(error.message).toBe('앱을 새로고침한 뒤 다시 시도해 주세요.');
  });

  it('서버가 준 한국어 메시지는 그대로 보여 준다', () => {
    const error = toAppError({
      code: 'functions/failed-precondition',
      message: '학급 코드를 다시 확인해 주세요.',
    });
    expect(error.message).toBe('학급 코드를 다시 확인해 주세요.');
  });
});
