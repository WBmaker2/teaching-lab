import { describe, expect, it } from 'vitest';
import { buildQuizResults } from './report';
import type {
  HaniQuizAnswerPayload,
  TeachingEvaluation,
  TeachingScenario,
} from '../../../shared/contracts/teaching';

const scenario = {
  id: 's1',
  classroomId: 'c1',
  teacherId: 't1',
  title: '분수의 크기 비교',
  grade: 4,
  subject: '수학',
  topic: '분모가 다른 분수의 크기 비교',
  standards: [],
  keyConcepts: [],
  misconceptions: [],
  persona: { name: '하니', mode: 'peer', tone: '' },
  status: 'published',
  promptVersion: 'test',
  checkQuestions: [
    {
      id: 'q1',
      kind: 'choice',
      text: '1/4과 1/8 중 더 큰 수는?',
      options: ['1/8', '1/4', '같다', '모른다'],
      answerIndex: 1,
      acceptableAnswers: [],
      explanation: '분모가 작을수록 한 조각이 크다.',
    },
  ],
} as TeachingScenario;

const payload: HaniQuizAnswerPayload = {
  answers: [
    {
      questionId: 'q1',
      answer: '1/4',
      usedQuote: null,
      confidence: 'low',
    },
  ],
};

function evaluation(level: 0 | 1 | 2): TeachingEvaluation {
  return {
    concepts: [{ id: 'c1', label: '분수의 크기', covered: level > 0, level, evidence: '', comment: '' }],
    misconceptionAddressed: false,
    exampleUsed: false,
    clarity: { score: 50, reasons: [] },
    missing: [],
    nextProbe: '',
  };
}

describe('쪽지시험 채점', () => {
  it('직접 인용이 없어도 개념을 설명했으면 정답으로 인정한다', () => {
    const [result] = buildQuizResults(scenario, payload, ['분모가 작을수록 조각이 커진다고 설명했어.'], evaluation(1));
    expect(result.grounded).toBe(false);
    expect(result.correct).toBe(true);
  });

  it('개념을 전혀 설명하지 않았으면 근거 없는 정답을 인정하지 않는다', () => {
    const [result] = buildQuizResults(scenario, payload, ['잘 모르겠어.'], evaluation(0));
    expect(result.grounded).toBe(false);
    expect(result.correct).toBe(false);
  });
});
