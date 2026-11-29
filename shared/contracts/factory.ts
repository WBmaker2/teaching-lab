import type { Grade, Subject } from './teaching';

export type QuestionKind = 'choice' | 'ox' | 'short';
export type QuestionStatus = 'draft' | 'needs_review' | 'approved' | 'rejected';

export interface QuestionQuality {
  overall: number;
  scores: {
    clarity: number;
    answerability: number;
    curriculumFit: number;
    distractorQuality: number;
    sourceFidelity: number;
    biasSafety: number;
  };
  flags: string[];
  suggestedEdits: string[];
  verdict: 'approve' | 'needs_review' | 'reject';
}

export interface QuestionValidation {
  sourceGrounded: boolean;
  issues: string[];
}

export interface QuestionDraft {
  id: string;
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
  quality?: QuestionQuality;
  validation?: QuestionValidation;
  status: QuestionStatus;
  revisions: unknown[];
  promptVersion: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FactoryCreateBankRequest {
  title: string;
  sourceText: string;
  grade: Grade;
  subject: Subject;
  standards: string[];
  sourceType?: 'text' | 'image' | 'pdf';
}

export interface FactoryCreateBankResponse {
  bankId: string;
}

export interface FactoryExtractRequest {
  /** 클라이언트에서 1600px/JPEG 0.8로 압축한 data URL. 원본은 저장하지 않는다. */
  imageDataUrl: string;
}

export interface FactoryExtractResponse {
  text: string;
}

export interface FactoryGenerateRequest {
  bankId: string;
  count: number;
  mix: { choice: number; ox: number; short: number };
  difficulty: { basic: number; normal: number; advanced: number };
  instructions?: string;
}

export interface FactoryGenerateResponse {
  questions: QuestionDraft[];
  rejected: { index: number; reason: string }[];
  mock: boolean;
}

export interface FactoryQualityRequest {
  bankId: string;
  questionIds?: string[];
}

export interface FactoryQualityResponse {
  updated: number;
  mock: boolean;
}

export interface FactoryQuestionPatch {
  text?: string;
  options?: string[];
  answerIndex?: number;
  answerText?: string | null;
  acceptableAnswers?: string[];
  explanation?: string;
  difficulty?: 1 | 2 | 3;
  conceptTags?: string[];
  misconceptionTags?: string[];
  sourceQuote?: string;
}

export interface FactoryReviewRequest {
  bankId: string;
  questionIds: string[];
  status?: 'draft' | 'approved' | 'rejected';
  patch?: FactoryQuestionPatch;
}

export interface FactoryReviewResponse {
  updated: number;
}

export interface FactoryToScenarioRequest {
  bankId: string;
  questionIds: string[];
  title?: string;
  /** student=학생이 직접 푸는 도전 문제, hani=하니의 쪽지시험. 기본값은 student. */
  target?: 'student' | 'hani';
}

export interface FactoryToScenarioResponse {
  scenarioId: string;
}

export interface QuestionBank {
  id: string;
  classroomId: string;
  teacherId: string;
  title: string;
  sourceType: 'text' | 'image' | 'pdf';
  sourceText: string;
  extractedText: string;
  grade: number;
  subject: string;
  standards: string[];
  status: 'extracting' | 'ready' | 'generating' | 'review' | 'done';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuestionBankExport {
  version: 1;
  bankId: string;
  title: string;
  grade: number;
  subject: string;
  standards: string[];
  questions: {
    kind: QuestionKind;
    text: string;
    options: string[];
    answerIndex?: number;
    answerText?: string;
    explanation: string;
    difficulty: number;
    conceptTags: string[];
    misconceptionTags: string[];
    sourceQuote: string;
  }[];
}
