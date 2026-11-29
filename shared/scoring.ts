import type { CheckQuestion, ConceptEvaluation } from './contracts/teaching';

/** 공백·대소문자·문장부호 차이를 흡수한 비교용 문자열. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[.,!?'"“”‘’~…·:;()\[\]{}<>]/g, '');
}

/**
 * 하니가 인용한 말이 학생 발화의 실제 부분 문자열인지 확인한다.
 * 인용이 없거나 너무 짧으면 환각으로 간주한다.
 */
export function isGroundedQuote(usedQuote: string | null | undefined, studentTexts: string[]): boolean {
  if (!usedQuote) return false;
  const quote = normalizeText(usedQuote);
  if (quote.length < 2) return false;
  return studentTexts.some((text) => normalizeText(text).includes(quote));
}

function answerMatchesChoice(question: CheckQuestion, answer: string): boolean {
  if (typeof question.answerIndex !== 'number') return false;
  const correct = question.options[question.answerIndex];
  if (!correct) return false;
  const a = normalizeText(answer);
  const c = normalizeText(correct);
  if (!c) return false;
  return a === c || a.includes(c);
}

function answerMatchesOx(question: CheckQuestion, answer: string): boolean {
  const expected = question.answerIndex === 0 ? 'o' : 'x';
  const a = normalizeText(answer);
  if (!a) return false;
  if (expected === 'o') return a.startsWith('o') || a.startsWith('ㅇ') || a.startsWith('네') || a.startsWith('맞');
  return a.startsWith('x') || a.startsWith('아니') || a.startsWith('틀');
}

function answerMatchesShort(question: CheckQuestion, answer: string): boolean {
  const accepted = new Set(
    [question.answerText ?? '', ...question.acceptableAnswers].map(normalizeText).filter(Boolean),
  );
  if (accepted.size === 0) return false;
  const a = normalizeText(answer);
  for (const candidate of accepted) {
    if (a === candidate) return true;
    if (candidate.length >= 2 && a.includes(candidate)) return true;
  }
  return false;
}

/** 서버가 정답을 결정한다. AI 응답의 confidence는 쓰지 않는다. */
export function gradeQuizAnswer(question: CheckQuestion, answer: string): boolean {
  if (!answer.trim()) return false;
  if (question.kind === 'choice') return answerMatchesChoice(question, answer);
  if (question.kind === 'ox') return answerMatchesOx(question, answer);
  return answerMatchesShort(question, answer);
}

export function correctAnswerLabel(question: CheckQuestion): string {
  if (question.kind === 'choice') {
    return typeof question.answerIndex === 'number' ? question.options[question.answerIndex] ?? '' : '';
  }
  if (question.kind === 'ox') return question.answerIndex === 0 ? 'O' : 'X';
  return question.answerText || question.acceptableAnswers[0] || '';
}

export interface QuizGradingInput {
  grounded: boolean;
  correct: boolean;
}

/** 정답이면 인정한다. 직접 인용이 없어도 개념을 적용해 맞힌 문제는 정답이다. */
export function quizScoreOf(results: QuizGradingInput[]): number {
  if (results.length === 0) return 0;
  const earned = results.filter((r) => r.correct).length;
  return Math.round((earned / results.length) * 100);
}

/** 직접 근거가 확인된 정답만 센 비율. */
export function groundedQuizScoreOf(results: QuizGradingInput[]): number {
  if (results.length === 0) return 0;
  const earned = results.filter((r) => r.correct && r.grounded).length;
  return Math.round((earned / results.length) * 100);
}

/** 개념을 적용해 맞힌 정답만 센 비율. */
export function conceptAppliedQuizScoreOf(results: QuizGradingInput[]): number {
  if (results.length === 0) return 0;
  const earned = results.filter((r) => r.correct && !r.grounded).length;
  return Math.round((earned / results.length) * 100);
}

/** 학생 자기진단(1~3)을 사전 이해도로 바꾼다. */
export function baselineFromSelfRating(rating: 1 | 2 | 3): number {
  return rating === 1 ? 10 : rating === 2 ? 30 : 50;
}

export function conceptScoreOf(concepts: Pick<ConceptEvaluation, 'level'>[]): number {
  if (concepts.length === 0) return 0;
  const total = concepts.reduce((sum, c) => sum + (c.level / 2) * 100, 0);
  return Math.round(total / concepts.length);
}

export function understandingAfterOf(conceptScore: number, quizScore: number, clarityScore: number): number {
  const value = 0.45 * conceptScore + 0.35 * quizScore + 0.2 * clarityScore;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}
