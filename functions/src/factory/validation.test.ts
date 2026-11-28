import { describe, expect, it } from 'vitest';
import {
  normalizeGeneratedQuestion,
  similarity,
  statusForValidation,
  validateQuestion,
  type GeneratedQuestion,
} from './validation';
import { mockFactoryQuestions } from './mock';

const source =
  '분모가 클수록 한 조각은 작아진다. 같은 크기의 피자를 8조각으로 나누면 한 조각이 작고, 4조각으로 나누면 한 조각이 크다. 그래서 1/4이 1/8보다 크다.';

function question(overrides: Partial<GeneratedQuestion> = {}): GeneratedQuestion {
  return {
    kind: 'choice',
    text: '1/4과 1/8 중 더 큰 수는 무엇일까요?',
    options: ['1/8', '1/4', '같다', '알 수 없다'],
    answerIndex: 1,
    acceptableAnswers: [],
    explanation: '전체를 더 많이 나눌수록 한 조각은 작아진다.',
    difficulty: 1,
    conceptTags: ['분수의 크기 비교'],
    misconceptionTags: ['분모가 크면 분수가 크다'],
    sourceQuote: '그래서 1/4이 1/8보다 크다.',
    distractorRationales: [],
    ...overrides,
  };
}

describe('문제 제작소 검증', () => {
  it('지문에 있는 인용은 통과한다', () => {
    const result = validateQuestion(question(), source, []);
    expect(result.sourceGrounded).toBe(true);
    expect(result.issues).not.toContain('outside_source');
    expect(statusForValidation(result)).toBe('draft');
  });

  it('지문에 없는 인용은 outside_source로 표시한다', () => {
    const result = validateQuestion(question({ sourceQuote: '지문에 없는 문장입니다.' }), source, []);
    expect(result.sourceGrounded).toBe(false);
    expect(result.issues).toContain('outside_source');
    expect(statusForValidation(result)).toBe('needs_review');
  });

  it('4지선다 선택지가 4개가 아니면 표시한다', () => {
    const result = validateQuestion(question({ options: ['1/8', '1/4', '같다'] }), source, []);
    expect(result.issues).toContain('choice_options_count');
  });

  it('중복 문항을 표시한다', () => {
    const result = validateQuestion(question(), source, ['1/4과 1/8 중 더 큰 수는 무엇일까요?']);
    expect(result.issues).toContain('duplicate');
  });

  it('비슷한 문항은 높은 유사도를 가진다', () => {
    expect(similarity('1/4과 1/8 중 더 큰 수는?', '1/4과 1/8 중 더 큰 수는 무엇일까요?')).toBeGreaterThan(0.6);
    expect(similarity('분수의 크기 비교', '식물의 한살이 관찰')).toBeLessThan(0.2);
  });

  it('목 생성 문제는 지문 근거를 가진다', () => {
    const mock = mockFactoryQuestions(source, 3);
    expect(mock.length).toBe(3);
    for (const item of mock) {
      const normalized = normalizeGeneratedQuestion(item);
      const result = validateQuestion(normalized, source, []);
      expect(result.sourceGrounded).toBe(true);
    }
  });
});
