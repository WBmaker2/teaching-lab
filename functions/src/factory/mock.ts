import type { QuestionQuality } from '../../../shared/contracts/factory';
import type { GeneratedQuestion } from './validation';

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 10);
}

function quoteWith(text: string, keyword: RegExp): string {
  const sentences = sentencesOf(text);
  const found = sentences.find((sentence) => keyword.test(sentence));
  return (found ?? sentences[0] ?? text.trim()).slice(0, 200);
}

/**
 * 에뮬레이터/키 없음 환경에서도 문제 제작소 화면을 확인할 수 있는 목 생성기.
 * 실제 품질을 기대하지 않고, 서버 검증·교사 검수 흐름을 확인하는 용도다.
 */
export function mockFactoryQuestions(sourceText: string, count = 3): GeneratedQuestion[] {
  const isFraction = /(분수|분모|분자|조각|피자)/.test(sourceText);
  if (isFraction) {
    const quote = quoteWith(sourceText, /분모|조각|나누/);
    const questions: GeneratedQuestion[] = [
      {
        kind: 'choice',
        text: '1/4과 1/8 중 더 큰 수는 무엇일까요?',
        options: ['1/8', '1/4', '같다', '알 수 없다'],
        answerIndex: 1,
        acceptableAnswers: [],
        explanation: '전체를 더 많이 나눌수록 한 조각은 작아진다. 그래서 1/4이 1/8보다 크다.',
        difficulty: 1,
        conceptTags: ['분수의 크기 비교'],
        misconceptionTags: ['분모가 크면 분수가 크다'],
        sourceQuote: quote,
        distractorRationales: [
          '분모가 크면 수가 크다고 생각한 오답',
          '크기가 같다고 생각한 오답',
          '비교할 수 없다고 생각한 오답',
        ],
      },
      {
        kind: 'ox',
        text: '분모가 클수록 한 조각은 작아진다.',
        options: ['O', 'X'],
        answerIndex: 0,
        acceptableAnswers: [],
        explanation: '같은 전체를 더 많은 조각으로 나누면 한 조각의 크기는 작아진다.',
        difficulty: 1,
        conceptTags: ['분수의 크기 비교'],
        misconceptionTags: ['분모가 크면 분수가 크다'],
        sourceQuote: quote,
        distractorRationales: [],
      },
      {
        kind: 'short',
        text: '지문에서 설명한 핵심 내용을 한 문장으로 쓰세요.',
        options: [],
        answerText: quote,
        acceptableAnswers: [quote],
        explanation: '지문의 핵심 문장을 그대로 확인하는 문항입니다.',
        difficulty: 2,
        conceptTags: ['지문 내용 확인'],
        misconceptionTags: [],
        sourceQuote: quote,
        distractorRationales: [],
      },
    ];
    return questions.slice(0, count);
  }

  const sentences = sentencesOf(sourceText);
  const selected = sentences.length > 0 ? sentences.slice(0, Math.max(1, count)) : [sourceText.trim()];
  return selected.map((sentence, index) => ({
    kind: 'short' as const,
    text: `지문 ${index + 1}번째 문장의 내용을 그대로 쓰세요.`,
    options: [],
    answerText: sentence.slice(0, 200),
    acceptableAnswers: [sentence.slice(0, 200)],
    explanation: '지문에 있는 문장을 확인하는 목 문항입니다.',
    difficulty: 1 as const,
    conceptTags: ['지문 내용 확인'],
    misconceptionTags: [],
    sourceQuote: sentence.slice(0, 200),
    distractorRationales: [],
  }));
}

export function mockQuality(overall: number, sourceGrounded: boolean): QuestionQuality {
  const base = sourceGrounded ? overall : Math.min(55, overall);
  return {
    overall: base,
    scores: {
      clarity: sourceGrounded ? 88 : 55,
      answerability: sourceGrounded ? 86 : 50,
      curriculumFit: 82,
      distractorQuality: 78,
      sourceFidelity: sourceGrounded ? 92 : 30,
      biasSafety: 95,
    },
    flags: sourceGrounded ? [] : ['outside_source'],
    suggestedEdits: sourceGrounded ? [] : ['지문에 실제로 있는 문장을 근거로 다시 작성해 주세요.'],
    verdict: base >= 70 && sourceGrounded ? 'approve' : 'needs_review',
  };
}
