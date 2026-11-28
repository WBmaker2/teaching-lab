import { normalizeText } from '../../../shared/scoring';
import type {
  QuestionDraft,
  QuestionKind,
  QuestionValidation,
} from '../../../shared/contracts/factory';

export const FACTORY_PROMPT_VERSION = 'factory.v1';

export interface GeneratedQuestion {
  kind: QuestionKind;
  text: string;
  options: string[];
  answerIndex?: number;
  answerText?: string;
  acceptableAnswers: string[];
  explanation: string;
  difficulty: 1 | 2 | 3;
  conceptTags: string[];
  misconceptionTags: string[];
  sourceQuote: string;
  distractorRationales: string[];
}

function cleanList(list: unknown, max = 5): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max);
}

export function normalizeGeneratedQuestion(raw: {
  kind: QuestionKind;
  text: string;
  options?: string[];
  answerIndex?: number;
  answerText?: string;
  acceptableAnswers?: string[];
  explanation: string;
  difficulty?: number;
  conceptTags?: string[];
  misconceptionTags?: string[];
  sourceQuote: string;
  distractorRationales?: string[];
}): GeneratedQuestion {
  const difficulty = raw.difficulty === 1 || raw.difficulty === 3 ? raw.difficulty : 2;
  return {
    kind: raw.kind,
    text: String(raw.text ?? '').trim(),
    options: (raw.options ?? []).map((option) => String(option).trim()),
    answerIndex: typeof raw.answerIndex === 'number' ? raw.answerIndex : undefined,
    answerText: typeof raw.answerText === 'string' ? raw.answerText.trim() : undefined,
    acceptableAnswers: cleanList(raw.acceptableAnswers),
    explanation: String(raw.explanation ?? '').trim(),
    difficulty,
    conceptTags: cleanList(raw.conceptTags, 6),
    misconceptionTags: cleanList(raw.misconceptionTags, 4),
    sourceQuote: String(raw.sourceQuote ?? '').trim(),
    distractorRationales: cleanList(raw.distractorRationales, 4),
  };
}

/** 한국어 문항 중복 판단용 문자 2-gram Jaccard. */
export function similarity(a: string, b: string): number {
  const left = normalizeText(a);
  const right = normalizeText(b);
  if (left.length < 4 || right.length < 4) return 0;
  const grams = (text: string) => {
    const set = new Set<string>();
    for (let i = 0; i < text.length - 1; i += 1) set.add(text.slice(i, i + 2));
    return set;
  };
  const leftSet = grams(left);
  const rightSet = grams(right);
  let intersection = 0;
  for (const gram of leftSet) {
    if (rightSet.has(gram)) intersection += 1;
  }
  const union = leftSet.size + rightSet.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function validateKind(question: GeneratedQuestion): string[] {
  const issues: string[] = [];
  if (question.text.length < 5 || question.text.length > 300) issues.push('text_length');
  if (question.explanation.length === 0 || question.explanation.length > 300) issues.push('explanation_length');

  if (question.kind === 'choice') {
    if (question.options.length !== 4) issues.push('choice_options_count');
    if (question.options.some((option) => option.length === 0 || option.length > 80)) issues.push('choice_option_length');
    if (new Set(question.options.map((option) => normalizeText(option))).size !== question.options.length) {
      issues.push('choice_options_duplicate');
    }
    if (
      question.answerIndex === undefined ||
      question.answerIndex < 0 ||
      question.answerIndex >= question.options.length
    ) {
      issues.push('choice_answer_index');
    }
  } else if (question.kind === 'ox') {
    if (question.options.length !== 2 || question.options[0] !== 'O' || question.options[1] !== 'X') {
      issues.push('ox_options');
    }
    if (question.answerIndex !== 0 && question.answerIndex !== 1) issues.push('ox_answer_index');
  } else {
    if (!question.answerText && question.acceptableAnswers.length === 0) issues.push('short_answer');
    if (question.answerText && question.answerText.length > 80) issues.push('short_answer_length');
    if (question.acceptableAnswers.length === 0 && question.answerText) {
      // answerText만 있어도 서버 채점이 가능하므로 허용
    }
  }
  return issues;
}

export function validateQuestion(
  question: GeneratedQuestion,
  sourceText: string,
  existingTexts: string[],
): QuestionValidation {
  const issues = new Set<string>();
  const quote = normalizeText(question.sourceQuote);
  const source = normalizeText(sourceText);
  const sourceGrounded = quote.length >= 4 && source.includes(quote);
  if (!sourceGrounded) issues.add('outside_source');

  for (const issue of validateKind(question)) issues.add(issue);

  if (existingTexts.some((text) => similarity(text, question.text) >= 0.85)) {
    issues.add('duplicate');
  }

  return { sourceGrounded, issues: [...issues] };
}

export function statusForValidation(validation: QuestionValidation): 'draft' | 'needs_review' {
  return validation.issues.length > 0 ? 'needs_review' : 'draft';
}

export function toDraftDocument(
  question: GeneratedQuestion,
  validation: QuestionValidation,
  promptVersion = FACTORY_PROMPT_VERSION,
): Omit<QuestionDraft, 'id'> {
  return {
    kind: question.kind,
    text: question.text,
    options: question.kind === 'short' ? [] : question.options,
    answerIndex: question.answerIndex,
    answerText: question.kind === 'short' ? question.answerText : undefined,
    acceptableAnswers: question.kind === 'short' ? question.acceptableAnswers : [],
    explanation: question.explanation,
    difficulty: question.difficulty,
    conceptTags: question.conceptTags,
    misconceptionTags: question.misconceptionTags,
    sourceQuote: question.sourceQuote,
    distractorRationales: question.distractorRationales,
    validation,
    status: statusForValidation(validation),
    revisions: [],
    promptVersion,
  };
}
