import type {
  CheckQuestion,
  HaniMood,
  HaniMove,
  HaniQuizAnswerPayload,
  HaniReplyPayload,
  TeachingEvaluation,
  TeachingScenario,
} from '../../../shared/contracts/teaching';
import { correctAnswerLabel, normalizeText } from '../../../shared/scoring';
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
      if (pattern.test(sentence)) return sentence.slice(0, 160);
    }
  }
  return null;
}

function clip(text: string, max = 60): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
 * 과목 중립 목 AI. 실제 모델 호출이 없거나 실패했을 때 수업 흐름만 유지한다.
 * 특정 교과(분수·피자)에 의존하지 않고, 시나리오의 오개념 probes와 학생 발화만 사용한다.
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
          ? '다른 예를 하나 들어서 설명해 줄 수 있어요? 그림이나 일상생활 예시도 좋아요.'
          : `제가 직접 예를 하나 말해 볼게요. ${probe}`;
      break;
    case 'counterexample':
      message = probe;
      break;
    case 'reflect':
      message = quote
        ? `제가 이해한 게 맞는지 봐 주세요. ‘${quote}’라는 뜻이에요?`
        : `제가 이해한 게 맞는지 봐 주세요. ${scenario.misconceptions[0]?.correction ?? scenario.topic}라는 뜻이에요?`;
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
  const matched = keywords.filter((keyword) => keyword.length >= 2 && joined.includes(keyword));
  if (matched.length === 0) return { level: 0, evidence: '' };
  const evidence = sentenceWith(texts, new RegExp(matched.map(escapeRegExp).join('|'))) ?? '';
  const level: 1 | 2 = matched.length >= 2 && evidence.length >= 20 ? 2 : 1;
  return { level, evidence: evidence.slice(0, 160) };
}

function correctionWasAddressed(scenario: TeachingScenario, joined: string): boolean {
  const correction = scenario.misconceptions[0]?.correction ?? '';
  const tokens = correction
    .split(/[\s,.;:!?。]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2)
    .slice(0, 8);
  if (tokens.length === 0) return false;
  const matched = tokens.filter((token) => joined.includes(token)).length;
  return matched >= Math.min(2, tokens.length);
}

function exampleWasUsed(joined: string): boolean {
  return /(예를\s*들|예시|예를\s*보|처럼|비유|그림|직접\s*해|실험|경험|일상생활)/.test(joined);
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

  const corrected = correctionWasAddressed(scenario, joined);
  const exampleUsed = exampleWasUsed(joined);
  const hasCausal = /(왜냐하면|때문|니까|그래서|수록|하면|그러면|따라서)/.test(joined);
  const chars = joined.replace(/\s/g, '').length;
  const score = Math.min(
    95,
    Math.round(32 + Math.min(25, chars / 8) + Math.min(15, studentTexts.length * 4) + (exampleUsed ? 8 : 0) + (corrected ? 10 : 0) + (hasCausal ? 7 : 0)),
  );
  const reasons = [
    studentTexts.length >= 4 ? '설명을 여러 번 이어서 들려주었어요.' : '설명이 조금 짧았어요.',
    exampleUsed ? '구체적인 예시를 사용했어요.' : '구체적인 예시가 있으면 더 좋아요.',
    corrected ? '오개념을 바로잡는 설명이 있었어요.' : '오개념을 바로잡는 부분이 아직 부족해요.',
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

function answerAppearsInText(answer: string, text: string): boolean {
  const normalizedAnswer = normalizeText(answer);
  const normalizedText = normalizeText(text);
  if (normalizedAnswer.length < 2) return false;
  return normalizedText.includes(normalizedAnswer);
}

function quoteForQuestion(question: CheckQuestion, studentTexts: string[]): string | null {
  const candidates = [
    correctAnswerLabel(question),
    question.answerText ?? '',
    ...question.acceptableAnswers,
    ...question.options,
  ]
    .map((candidate) => candidate.trim())
    .filter((candidate) => candidate.length >= 2);
  if (candidates.length === 0) return null;
  const pattern = new RegExp(candidates.map(escapeRegExp).join('|'));
  return sentenceWith(studentTexts, pattern);
}

/**
 * AI가 실패했을 때 사용하는 보수적 목 쪽지시험.
 * 학생 설명에 근거가 보이지 않으면 정답을 추측하지 않고 "설명에서 못 들었어요"로 답한다.
 */
export function mockQuizAnswers(scenario: TeachingScenario, studentTexts: string[]): HaniQuizAnswerPayload {
  const joined = studentTexts.join(' ');
  const answers = scenario.checkQuestions.map((question) => {
    const quote = quoteForQuestion(question, studentTexts);
    const correct = correctAnswerLabel(question);
    let answer = '설명에서 못 들었어요';

    if (question.kind === 'short') {
      const accepted = [question.answerText ?? '', ...question.acceptableAnswers].filter(Boolean);
      const found = accepted.find((candidate) => answerAppearsInText(candidate, joined));
      if (found) answer = found;
    } else if (question.kind === 'choice') {
      const found = question.options.find(
        (option, index) => index === question.answerIndex && answerAppearsInText(option, joined),
      );
      if (found) answer = found;
    } else {
      const wantsO = question.answerIndex === 0;
      if (wantsO && /(맞|그래|응|o\b|yes|true)/i.test(joined)) answer = 'O';
      if (!wantsO && /(아니|틀|아닙|x\b|no|false)/i.test(joined)) answer = 'X';
    }

    return {
      questionId: question.id,
      answer: answer || correct,
      usedQuote: quote,
      confidence: quote ? ('high' as const) : ('low' as const),
    };
  });

  return { answers };
}
