import { describe, expect, it } from 'vitest';
import { compareTurnIds } from './turnOrder';

describe('compareTurnIds', () => {
  it('인트로가 가장 먼저 온다', () => {
    const ids = ['t001-hani', 't000-hani', 't001-student'];
    expect(ids.sort(compareTurnIds)).toEqual(['t000-hani', 't001-student', 't001-hani']);
  });

  it('같은 번호에서는 학생 발화가 하니 답변보다 먼저다', () => {
    const ids = ['t002-hani', 't002-student', 't001-student', 't001-hani'];
    expect(ids.sort(compareTurnIds)).toEqual(['t001-student', 't001-hani', 't002-student', 't002-hani']);
  });

  it('알 수 없는 ID는 뒤로 보낸다', () => {
    const ids = ['weird', 't001-student'];
    expect(ids.sort(compareTurnIds)).toEqual(['t001-student', 'weird']);
  });
});
