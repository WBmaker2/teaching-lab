import { describe, expect, it } from 'vitest';
import {
  baselineFromSelfRating,
  conceptAppliedQuizScoreOf,
  conceptScoreOf,
  correctAnswerLabel,
  gradeQuizAnswer,
  groundedQuizScoreOf,
  isGroundedQuote,
  normalizeText,
  quizScoreOf,
  understandingAfterOf,
} from './scoring';
import type { CheckQuestion } from './contracts/teaching';

const choice: CheckQuestion = {
  id: 'q1',
  kind: 'choice',
  text: '1/4과 1/8 중 더 큰 수는?',
  options: ['1/8', '1/4', '같다', '알 수 없다'],
  answerIndex: 1,
  acceptableAnswers: ['1/4'],
  explanation: '나눌수록 작아진다.',
};

const ox: CheckQuestion = {
  id: 'q2',
  kind: 'ox',
  text: '분모가 클수록 한 조각은 작아진다.',
  options: ['O', 'X'],
  answerIndex: 0,
  acceptableAnswers: ['O'],
  explanation: '나눌수록 작아진다.',
};

const short: CheckQuestion = {
  id: 'q3',
  kind: 'short',
  text: '5조각과 8조각 중 한 조각이 더 큰 쪽은?',
  options: [],
  answerText: '5조각',
  acceptableAnswers: ['5조각', '5'],
  explanation: '조각 수가 적을수록 크다.',
};

describe('normalizeText', () => {
  it('공백·문장부호·대소문자를 흡수한다', () => {
    expect(normalizeText(' 1/4이  더 커요! ')).toBe('1/4이더커요');
    expect(normalizeText('O.K')).toBe('ok');
  });
});

describe('isGroundedQuote', () => {
  it('학생 발화의 부분 문자열이면 근거로 인정한다', () => {
    expect(isGroundedQuote('8조각 중 1조각은 작아요', ['같은 피자를 8조각 중 1조각은 작아요.'])).toBe(true);
  });

  it('공백과 문장부호가 달라도 인정한다', () => {
    expect(isGroundedQuote('8조각 중 1조각은 작아요', ['8조각중 1조각은, 작아요!'])).toBe(true);
  });

  it('없는 말이면 거부한다', () => {
    expect(isGroundedQuote('분자가 크면 커요', ['분모가 크면 작아져요.'])).toBe(false);
  });

  it('null·빈 문자열·한 글자는 거부한다', () => {
    expect(isGroundedQuote(null, ['설명'])).toBe(false);
    expect(isGroundedQuote('', ['설명'])).toBe(false);
    expect(isGroundedQuote('요', ['설명해요'])).toBe(false);
  });
});

describe('gradeQuizAnswer', () => {
  it('4지선다는 정답 선택지를 포함하면 맞다', () => {
    expect(gradeQuizAnswer(choice, '1/4')).toBe(true);
    expect(gradeQuizAnswer(choice, '1/4이 더 커요')).toBe(true);
    expect(gradeQuizAnswer(choice, '1/8')).toBe(false);
  });

  it('O/X는 앞글자와 표현을 함께 본다', () => {
    expect(gradeQuizAnswer(ox, 'O')).toBe(true);
    expect(gradeQuizAnswer(ox, '네, 맞아요')).toBe(true);
    expect(gradeQuizAnswer(ox, 'X')).toBe(false);
  });

  it('단답형은 허용 답안을 포함하면 맞다', () => {
    expect(gradeQuizAnswer(short, '5조각')).toBe(true);
    expect(gradeQuizAnswer(short, '5조각으로 나눈 피자예요')).toBe(true);
    expect(gradeQuizAnswer(short, '8조각')).toBe(false);
  });

  it('빈 답은 틀리다', () => {
    expect(gradeQuizAnswer(choice, '   ')).toBe(false);
  });
});

describe('점수 계산', () => {
  it('직접 인용이 없어도 개념을 적용해 맞힌 정답은 점수에 들어간다', () => {
    expect(quizScoreOf([{ grounded: true, correct: true }])).toBe(100);
    expect(quizScoreOf([{ grounded: false, correct: true }])).toBe(100);
    expect(
      quizScoreOf([
        { grounded: true, correct: true },
        { grounded: false, correct: true },
        { grounded: true, correct: false },
      ]),
    ).toBe(67);
  });

  it('개념 점수는 수준 0/1/2를 0/50/100으로 바꾼다', () => {
    expect(conceptScoreOf([{ level: 2 }, { level: 1 }, { level: 0 }])).toBe(50);
    expect(conceptScoreOf([])).toBe(0);
  });

  it('이해도 공식은 0.45·개념 + 0.35·쪽지 + 0.20·명료성', () => {
    expect(understandingAfterOf(100, 100, 100)).toBe(100);
    expect(understandingAfterOf(0, 0, 0)).toBe(0);
    expect(understandingAfterOf(50, 67, 80)).toBe(62);
  });

  it('근거 정답과 개념 적용 정답을 분리해 센다', () => {
    const results = [
      { grounded: true, correct: true },
      { grounded: false, correct: true },
      { grounded: false, correct: false },
    ];
    expect(groundedQuizScoreOf(results)).toBe(33);
    expect(conceptAppliedQuizScoreOf(results)).toBe(33);
  });

  it('자기진단을 10·30·50점 baseline으로 바꾼다', () => {
    expect(baselineFromSelfRating(1)).toBe(10);
    expect(baselineFromSelfRating(2)).toBe(30);
    expect(baselineFromSelfRating(3)).toBe(50);
  });

  it('정답 라벨을 사람이 읽을 수 있게 돌려준다', () => {
    expect(correctAnswerLabel(choice)).toBe('1/4');
    expect(correctAnswerLabel(ox)).toBe('O');
    expect(correctAnswerLabel(short)).toBe('5조각');
  });
});
