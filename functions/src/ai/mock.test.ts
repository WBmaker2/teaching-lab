import { describe, expect, it } from 'vitest';
import { mockEvaluation, mockHaniReply, mockQuizAnswers } from './mock';
import { buildQuizResults, buildReport } from '../teaching/report';
import type { TeachingScenario } from '../../../shared/contracts/teaching';

const koreanScenario: TeachingScenario = {
  id: 'korean-1',
  classroomId: 'c1',
  teacherId: 't1',
  title: '중심 생각을 찾아요',
  grade: 3,
  subject: '국어',
  topic: '문단의 중심 생각 찾기',
  standards: ['[4국02-02]'],
  keyConcepts: [
    {
      id: 'c1',
      label: '중심 문장',
      description: '문단에서 가장 중요한 생각을 담은 문장',
      keywords: ['중심 문장', '중심문장'],
    },
    {
      id: 'c2',
      label: '뒷받침 문장',
      description: '중심 문장을 자세히 설명하는 문장',
      keywords: ['뒷받침', '예를'],
    },
  ],
  misconceptions: [
    {
      id: 'm1',
      statement: '중심 생각은 항상 첫 문장에만 있다.',
      correction: '중심 생각은 글의 중간이나 끝에 있을 수도 있다.',
      probes: ['중심 생각이 글 끝에 있으면 어떻게 찾을까요?'],
    },
  ],
  checkQuestions: [
    {
      id: 'q1',
      kind: 'choice',
      text: '중심 문장은 무엇인가요?',
      options: ['중심 문장', '날짜', '제목', '쪽수'],
      answerIndex: 0,
      acceptableAnswers: [],
      explanation: '중심 문장은 문단의 가장 중요한 생각을 담는다.',
    },
    {
      id: 'q2',
      kind: 'ox',
      text: '중심 생각은 첫 문장에만 있어야 한다.',
      options: ['O', 'X'],
      answerIndex: 1,
      acceptableAnswers: [],
      explanation: '중간이나 끝에 있을 수도 있다.',
    },
    {
      id: 'q3',
      kind: 'short',
      text: '중심 문장을 설명해 주는 문장은?',
      options: [],
      answerText: '뒷받침 문장',
      acceptableAnswers: ['뒷받침 문장'],
      explanation: '뒷받침 문장이 중심 문장을 설명한다.',
    },
  ],
  persona: { name: '하니', mode: 'peer', tone: '' },
  status: 'published',
  promptVersion: 'test',
};

describe('과목 중립 폴백', () => {
  it('국어 개념도 키워드로 평가한다', () => {
    const evaluation = mockEvaluation(koreanScenario, [
      '중심 문장은 문단에서 가장 중요한 문장이에요. 뒷받침 문장은 예를 들어 설명해요.',
    ]);
    expect(evaluation.concepts[0].level).toBeGreaterThan(0);
    expect(evaluation.concepts[1].level).toBeGreaterThan(0);
  });

  it('근거가 없으면 정답을 추측하지 않는다', () => {
    const answers = mockQuizAnswers(koreanScenario, ['잘 모르겠어요.']);
    expect(answers.answers.every((answer) => answer.answer === '설명에서 못 들었어요')).toBe(true);
  });

  it('폴백 질문에 수학 전용 표현이 없다', () => {
    const reply = mockHaniReply({ scenario: koreanScenario, studentTexts: ['중심 문장을 찾아요.'], turnIndex: 3 });
    expect(reply.message).not.toContain('피자');
  });
});

describe('리포트 지표 분리', () => {
  it('근거 정답과 개념 적용 정답을 따로 센다', () => {
    const payload = {
      answers: koreanScenario.checkQuestions.map((question) => ({
        questionId: question.id,
        answer: question.kind === 'short' ? '뒷받침 문장' : question.kind === 'ox' ? 'X' : '중심 문장',
        usedQuote: question.id === 'q1' ? '중심 문장' : null,
        confidence: 'low' as const,
      })),
    };
    const evaluation = mockEvaluation(koreanScenario, ['중심 문장은 문단의 중요한 문장이에요.']);
    const quiz = buildQuizResults(koreanScenario, payload, ['중심 문장은 문단의 중요한 문장이에요.'], evaluation);
    const report = buildReport({ scenario: koreanScenario, evaluation, quiz, before: 30, baselineSource: 'self' });
    expect(report.groundedQuizScore).toBeGreaterThan(0);
    expect(report.conceptAppliedQuizScore).toBeGreaterThan(0);
    expect(report.baselineSource).toBe('self');
  });

  it('국어 리포트의 하니 한마디에 수학 fallback 문구가 없다', () => {
    const evaluation = mockEvaluation(koreanScenario, ['중심 문장을 설명했어요.']);
    const report = buildReport({ scenario: koreanScenario, evaluation, quiz: [], before: 30 });
    expect(report.haniNote).not.toContain('조각');
  });
});
