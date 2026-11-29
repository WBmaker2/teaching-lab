import type {
  CheckQuestion,
  HaniQuizAnswerPayload,
  HaniQuizResult,
  TeachingEvaluation,
  TeachingReport,
  TeachingScenario,
} from '../../../shared/contracts/teaching';
import {
  clampScore,
  conceptAppliedQuizScoreOf,
  conceptScoreOf,
  correctAnswerLabel,
  gradeQuizAnswer,
  groundedQuizScoreOf,
  isGroundedQuote,
  quizScoreOf,
  understandingAfterOf,
} from '../../../shared/scoring';

export function buildQuizResults(
  scenario: TeachingScenario,
  payload: HaniQuizAnswerPayload,
  studentTexts: string[],
  evaluation?: TeachingEvaluation,
): HaniQuizResult[] {
  const canApplyConcept = evaluation?.concepts.some((concept) => concept.level > 0) ?? false;
  return scenario.checkQuestions.map((question: CheckQuestion) => {
    const answer = payload.answers.find((item) => item.questionId === question.id);
    const usedQuote = answer?.usedQuote ?? null;
    const grounded = isGroundedQuote(usedQuote, studentTexts);
    const text = answer?.answer?.trim() || '설명에서 못 들었어요';
    const rawCorrect = gradeQuizAnswer(question, text);
    const correct = rawCorrect && (grounded || canApplyConcept);
    return {
      questionId: question.id,
      kind: question.kind,
      questionText: question.text,
      options: question.options,
      answer: text,
      usedQuote,
      grounded,
      correct,
      gradingBasis: (correct ? (grounded ? 'grounded' : 'concept') : 'none') as HaniQuizResult['gradingBasis'],
      confidence: answer?.confidence ?? 'low',
      correctAnswer: correctAnswerLabel(question),
      explanation: question.explanation,
    };
  });
}

export function buildReport(args: {
  scenario: TeachingScenario;
  evaluation: TeachingEvaluation;
  quiz: HaniQuizResult[];
  before: number;
  baselineSource?: 'self' | 'default' | 'retry';
  provisional?: boolean;
}): TeachingReport {
  const { scenario, evaluation, quiz, before, baselineSource = 'default', provisional = false } = args;
  const conceptScore = conceptScoreOf(evaluation.concepts);
  const quizScore = quizScoreOf(quiz);
  const groundedQuizScore = groundedQuizScoreOf(quiz);
  const conceptAppliedQuizScore = conceptAppliedQuizScoreOf(quiz);
  const clarityScore = clampScore(evaluation.clarity.score);
  const understandingAfter = understandingAfterOf(conceptScore, quizScore, clarityScore);

  const strengths: string[] = [];
  for (const concept of evaluation.concepts.filter((item) => item.level === 2).slice(0, 2)) {
    strengths.push(`‘${concept.label}’ 개념을 예시와 함께 설명했어요.`);
  }
  if (strengths.length < 2 && evaluation.misconceptionAddressed) {
    strengths.push('하니가 가진 오개념을 정확히 바로잡았어요.');
  }
  if (strengths.length < 2 && evaluation.exampleUsed) {
    strengths.push('일상적인 예시를 들어 설명했어요.');
  }
  if (strengths.length < 2) strengths.push('하니의 질문에 끝까지 답하며 설명을 이어 갔어요.');
  if (strengths.length < 2) strengths.push('내 말로 다시 정리하려고 한 점이 좋아요.');

  const gaps = evaluation.concepts
    .filter((concept) => concept.level < 2)
    .slice(0, 3)
    .map((concept) => ({
      conceptId: concept.id,
      label: concept.label,
      why:
        concept.level === 0
          ? '설명에서 이 개념을 찾지 못했어요.'
          : '개념은 나왔지만 예시나 근거가 조금 부족했어요.',
    }));

  const nextSteps: string[] = [];
  const firstGap = gaps[0];
  if (firstGap) nextSteps.push(`‘${firstGap.label}’ 내용을 넣어 다시 설명해 보세요.`);
  if (quiz.some((item) => !item.correct)) {
    nextSteps.push('하니가 틀린 문제의 답을 내 말로 다시 설명해 보세요.');
  }
  if (quiz.some((item) => !item.grounded && item.correct)) {
    nextSteps.push('개념으로 맞힌 문제도 내 설명의 근거를 함께 말하면 더 좋아요.');
  }
  if (nextSteps.length < 2) nextSteps.push('하니에게 ‘왜 그런지’를 한 번 더 말해 보세요.');
  if (nextSteps.length < 2) nextSteps.push('하니에게 다른 예를 하나 더 들어 설명해 보세요.');

  const firstGapLabel = gaps[0]?.label;
  const topConcept =
    evaluation.concepts.find((item) => item.level === 2)?.label ??
    scenario.keyConcepts[0]?.label ??
    scenario.topic;
  const haniNote =
    understandingAfter >= 70
      ? `이제 ‘${topConcept}’는 알겠어요. ${firstGapLabel ? `‘${firstGapLabel}’는 아직 헷갈려요.` : '다른 예로도 설명해 줄래요?'}`
      : `설명을 들으니 조금 알 것 같아요. ${firstGapLabel ? `‘${firstGapLabel}’ 내용을 더 들려주면 좋겠어요.` : '다른 예를 더 들려주면 좋겠어요.'}`;

  return {
    understandingBefore: before,
    understandingAfter,
    conceptScore,
    quizScore,
    groundedQuizScore,
    conceptAppliedQuizScore,
    clarityScore,
    strengths: strengths.slice(0, 2),
    gaps,
    nextSteps: nextSteps.slice(0, 2),
    haniNote,
    provisional,
    baselineSource,
  };
}
