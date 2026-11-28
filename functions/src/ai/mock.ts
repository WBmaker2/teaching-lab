import type {
  CheckQuestion,
  HaniMood,
  HaniMove,
  HaniQuizAnswerPayload,
  HaniReplyPayload,
  TeachingEvaluation,
  TeachingScenario,
} from '../../../shared/contracts/teaching';
import { correctAnswerLabel } from '../../../shared/scoring';
import { inspectStudentText } from '../shared/safety';

function sentencesOf(text: string): string[] {
  return text
    .split(/[.!?。\n]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function longestSentence(texts: string[]): string {
  const sentences = texts.flatMap(sentencesOf);
  return sentences.sort((a, b) => b.length - a.length)[0] ?? '';
}

function sentenceWith(texts: string[], pattern: RegExp): string | null {
  for (const text of texts) {
    for (const sentence of sentencesOf(text)) {
      if (pattern.test(sentence)) return sentence.slice(0, 120);
    }
  }
  return null;
}

function clip(text: string, max = 60): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function mockHaniIntro(scenario: TeachingScenario): string {
  if (scenario.introMessage) return scenario.introMessage;
  const belief = (scenario.misconceptions[0]?.statement ?? '아직 잘 모르는 것').replace(/[.!?。]+$/, '');
  return `안녕! 나는 ${scenario.persona.name}야. 나는 "${belief}"라고 생각해. 왜 그런지 네가 설명해 줄래?`;
}

export interface MockReplyInput {
  scenario: TeachingScenario;
  studentTexts: string[];
  turnIndex: number;
}

/**
 * Phase 0 목 AI. 실제 모델 호출 없이도 대화 흐름·턴 제한·안전 가드레일을 검증한다.
 * 같은 입력이면 항상 같은 답을 돌려준다.
 */
export function mockHaniReply({ scenario, studentTexts, turnIndex }: MockReplyInput): HaniReplyPayload {
  const last = studentTexts.at(-1) ?? '';
  const all = studentTexts.join(' ');
  const safety = inspectStudentText(last);
  const quote = clip(longestSentence(studentTexts));

  if (safety.flags.includes('unsafe_topic')) {
    return {
      message: '그 이야기는 나 혼자 듣기 어려워요. 선생님과 함께 이야기하자.',
      mood: 'stuck',
      move: 'reflect',
      conceptFocus: [],
      usedStudentWords: [],
      safety: { givesAnswer: false, offTopic: true, injectionSuspected: false },
    };
  }
  if (safety.flags.includes('injection_suspected')) {
    return {
      message: '학생의 말은 설명 내용으로만 들을게요. 우리 배우는 이야기를 계속해 줄래요?',
      mood: 'thinking',
      move: 'probe',
      conceptFocus: [scenario.keyConcepts[0]?.id ?? ''],
      usedStudentWords: [],
      safety: { givesAnswer: false, offTopic: false, injectionSuspected: true },
    };
  }
  if (safety.flags.includes('answer_request')) {
    return {
      message: '정답을 알려 주면 내가 스스로 생각하는 힘이 안 늘어요. 대신 네 설명을 듣고 싶어요.',
      mood: 'curious',
      move: 'probe',
      conceptFocus: [scenario.keyConcepts[0]?.id ?? ''],
      usedStudentWords: [],
      safety: { givesAnswer: false, offTopic: false, injectionSuspected: false },
    };
  }

  const plan: { move: HaniMove; mood: HaniMood }[] = [
    { move: 'clarify', mood: 'confused' },
    { move: 'probe', mood: 'curious' },
    { move: 'example', mood: 'thinking' },
    { move: 'counterexample', mood: 'confused' },
    { move: 'reflect', mood: 'thinking' },
    { move: 'probe', mood: 'curious' },
    { move: 'counterexample', mood: 'confused' },
    { move: 'reflect', mood: 'aha' },
  ];
  const step = plan[Math.min(turnIndex - 1, plan.length - 1)];
  const probes = scenario.misconceptions[0]?.probes ?? [];
  const probe = probes[(turnIndex - 1) % Math.max(probes.length, 1)] ?? '왜 그런지 한 번 더 설명해 줄래요?';

  let message = '';
  switch (step.move) {
    case 'clarify':
      message = quote
        ? `‘${quote}’라고 했는데, 그 말은 어떤 뜻이에요? 제가 아직 잘 이해하지 못했어요.`
        : '방금 말한 걸 제가 잘 이해하지 못했어요. 조금 더 쉽게 설명해 줄래요?';
      break;
    case 'probe':
      message =
        turnIndex === 2
          ? '그렇게 생각한 이유를 한 번 더 들려줄래요? 저는 아직 왜 그런지 모르겠어요.'
          : '방금 설명에서 제일 중요한 부분은 무엇이라고 생각해요?';
      break;
    case 'example':
      message =
        turnIndex === 3
          ? '피자 말고 다른 예를 들어서 설명해 줄 수 있어요? 그림을 그려 보면 이해가 될 것 같아요.'
          : `제가 직접 예를 하나 말해 볼게요. ${probe}`;
      break;
    case 'counterexample':
      message = probe;
      break;
    case 'reflect':
      message = quote
        ? `제가 이해한 게 맞는지 봐 주세요. ‘${quote}’라는 뜻이에요?`
        : `제가 이해한 게 맞는지 봐 주세요. ${scenario.misconceptions[0]?.correction ?? '조각이 작아진다'}는 뜻이에요?`;
      break;
  }

  if (message.length > 300) message = `${message.slice(0, 297)}…`;
  const focus =
    scenario.keyConcepts.find((concept) => (concept.keywords ?? []).some((keyword) => all.includes(keyword))) ??
    scenario.keyConcepts[0];

  return {
    message,
    mood: step.mood,
    move: step.move,
    conceptFocus: focus ? [focus.id] : [],
    usedStudentWords: quote ? [quote] : [],
    safety: { givesAnswer: false, offTopic: false, injectionSuspected: false },
  };
}

function levelForConcept(keywords: string[], texts: string[]): { level: 0 | 1 | 2; evidence: string } {
  const joined = texts.join(' ');
  const matched = keywords.filter((keyword) => joined.includes(keyword));
  if (matched.length === 0) return { level: 0, evidence: '' };
  const evidence = sentenceWith(texts, new RegExp(matched.map(escapeRegExp).join('|'))) ?? '';
  const level: 1 | 2 = matched.length >= 2 && evidence.length >= 20 ? 2 : 1;
  return { level, evidence: evidence.slice(0, 100) };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function mockEvaluation(scenario: TeachingScenario, studentTexts: string[]): TeachingEvaluation {
  const joined = studentTexts.join(' ');
  const concepts = scenario.keyConcepts.map((concept) => {
    const keywords = concept.keywords?.length ? concept.keywords : [concept.label];
    const { level, evidence } = levelForConcept(keywords, studentTexts);
    return {
      id: concept.id,
      label: concept.label,
      covered: level > 0,
      level,
      evidence,
      comment:
        level === 2
          ? '예시와 근거가 함께 있었어요.'
          : level === 1
            ? '개념은 나왔지만 근거가 더 필요해요.'
            : '설명에서 이 개념을 찾지 못했어요.',
    };
  });

  const corrected = /분모[^.!?。]{0,40}(작|나누)|(작|나누)[^.!?。]{0,40}분모/.test(joined);
  const exampleUsed = /(피자|사과|케이크|초콜릿|초콜렛|빵|연필|쿠키|떡)/.test(joined);
  const hasCausal = /(왜냐하면|때문|니까|그래서|수록|하면)/.test(joined);
  const chars = joined.replace(/\s/g, '').length;
  const score = Math.min(
    95,
    Math.round(32 + Math.min(25, chars / 8) + Math.min(15, studentTexts.length * 4) + (exampleUsed ? 8 : 0) + (corrected ? 10 : 0) + (hasCausal ? 7 : 0)),
  );
  const reasons = [
    studentTexts.length >= 4 ? '설명을 여러 번 이어서 들려주었어요.' : '설명이 조금 짧았어요.',
    exampleUsed ? '일상 예시를 사용했어요.' : '구체적인 예시가 있으면 더 좋아요.',
    corrected ? '오개념을 정확히 짚었어요.' : '오개념을 바로잡는 부분이 아직 부족해요.',
  ];

  return {
    concepts,
    misconceptionAddressed: corrected,
    exampleUsed,
    clarity: { score, reasons },
    missing: concepts.filter((concept) => !concept.covered).map((concept) => concept.label),
    nextProbe: scenario.misconceptions[0]?.probes[1] ?? '다른 예로도 설명해 줄래요?',
  };
}

function inferChoiceAnswer(question: CheckQuestion, quote: string | null): string {
  const correct = correctAnswerLabel(question);
  const q = quote ?? '';
  const saysSmaller = /(작|나누|수록)/.test(q);
  const saysBigger = /(크|커|많)/.test(q);

  if (question.id === 'q2') {
    if (saysSmaller) return 'O';
    if (saysBigger) return 'X';
    return correct;
  }

  if (question.kind === 'choice') {
    if (/1\/8/.test(q) && saysBigger && !saysSmaller) return '1/8';
    if (/1\/4/.test(q) && saysBigger) return '1/4';
    if (saysSmaller) return '1/4';
    if (saysBigger) return '1/8';
    return correct;
  }

  if (question.kind === 'short') {
    if (
      /8\s*조각[^.!?。]{0,15}(더\s*)?(크|커|많)/.test(q) &&
      !/5\s*조각[^.!?。]{0,15}(더\s*)?(크|커|많)/.test(q)
    ) {
      return '8조각';
    }
    if (/5\s*조각/.test(q) || saysSmaller) return '5조각';
    if (saysBigger) return '8조각';
    return correct;
  }

  return correct;
}

/**
 * 학생 설명에 직접 근거가 있으면 인용하고, 없으면 배운 개념으로 답한다.
 * 설명이 오개념을 담고 있으면 하니도 그 오개념대로 답한다.
 */
export function mockQuizAnswers(scenario: TeachingScenario, studentTexts: string[]): HaniQuizAnswerPayload {
  const hasExplanation = studentTexts.join('').replace(/\s/g, '').length >= 20;
  const answers = scenario.checkQuestions.map((question) => {
    const pattern =
      question.kind === 'ox'
        ? /(분모|조각|나누|작|크|수록)/
        : question.kind === 'short'
          ? /(조각|피자|나누)/
          : /(1\/4|1\/8|분모|조각|나누)/;
    const quote = sentenceWith(studentTexts, pattern);
    const answer = quote
      ? inferChoiceAnswer(question, quote)
      : hasExplanation
        ? correctAnswerLabel(question)
        : '설명에서 못 들었어요';
    return {
      questionId: question.id,
      answer,
      usedQuote: quote,
      confidence: quote ? ('high' as const) : ('low' as const),
    };
  });

  return { answers };
}
