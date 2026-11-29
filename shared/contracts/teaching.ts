/**
 * 티칭 랩 JSON 계약 — 웹과 Functions가 함께 사용한다.
 * Firestore Timestamp는 클라이언트/서버 구현이 다르므로 unknown으로 두고,
 * 화면에서는 toDateLabel() 같은 로컬 헬퍼로 다룬다.
 */

export const TURN_LIMITS = { min: 4, max: 8 } as const;
export const INITIAL_UNDERSTANDING = 15;
export const PROMPT_VERSION = 'teaching.v1';
export const INTRO_STEPS = ['하니의 생각을 먼저 들어요', '내 말로 설명해요', '하니의 쪽지시험으로 확인해요'];

export const SUBJECTS = ['국어', '수학', '사회', '과학', '영어'] as const;
export type Subject = (typeof SUBJECTS)[number];
export type Grade = 3 | 4 | 5 | 6;
export type PersonaMode = 'peer' | 'junior' | 'robot';
export type ScenarioStatus = 'draft' | 'published' | 'archived';
export type SessionStatus = 'created' | 'teaching' | 'quiz' | 'report' | 'reteach';
export type TurnRole = 'student' | 'hani' | 'system';
export type HaniMood = 'curious' | 'confused' | 'thinking' | 'aha' | 'stuck';
export type HaniMove = 'probe' | 'clarify' | 'example' | 'counterexample' | 'reflect';
export type QuizKind = 'choice' | 'ox' | 'short';

export interface KeyConcept {
  id: string;
  label: string;
  description: string;
  /** Phase 0 목 AI·개념 칩이 학생 발화에서 개념 언급을 찾을 때 쓰는 보조 키워드. */
  keywords?: string[];
}

export interface Misconception {
  id: string;
  statement: string;
  correction: string;
  probes: string[];
}

export interface CheckQuestion {
  id: string;
  kind: QuizKind;
  text: string;
  options: string[];
  answerIndex?: number;
  answerText?: string;
  acceptableAnswers: string[];
  explanation: string;
  /** 문제 제작소에서 가져온 경우 원본 문항 ID */
  sourceQuestionId?: string;
}

export interface Persona {
  name: string;
  mode: PersonaMode;
  tone: string;
}

export interface TeachingScenario {
  id: string;
  classroomId: string;
  teacherId: string;
  title: string;
  grade: Grade;
  subject: string;
  topic: string;
  standards: string[];
  keyConcepts: KeyConcept[];
  misconceptions: Misconception[];
  checkQuestions: CheckQuestion[];
  persona: Persona;
  status: ScenarioStatus;
  promptVersion: string;
  /** 학생에게 처음 보여 줄 하니의 말. 없으면 서버가 오개념으로 만든다. */
  introMessage?: string;
  estimatedMinutes?: number;
  /** 공개 기간. ISO 문자열이며 없으면 즉시 공개·마감 없음으로 본다. */
  availableFrom?: string | null;
  availableUntil?: string | null;
  /** 리포트 뒤에 학생이 직접 풀어 보는 전이 문항. 하니 쪽지시험에는 넣지 않는다. */
  transferQuestion?: CheckQuestion | null;
  /** 리포트 뒤에 학생이 직접 푸는 도전 문제. 하니 쪽지시험(checkQuestions)과 분리한다. */
  studentQuestions?: CheckQuestion[];
  /** 시나리오를 저장할 때마다 증가한다. 세션은 시작 시점 버전을 보관한다. */
  version?: number;
  /** 라이브러리에서 복사한 경우 원본 템플릿 ID. */
  sourceTemplateId?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConceptEvaluation {
  id: string;
  label: string;
  covered: boolean;
  level: 0 | 1 | 2;
  evidence: string;
  comment: string;
}

export interface TeachingEvaluation {
  concepts: ConceptEvaluation[];
  misconceptionAddressed: boolean;
  exampleUsed: boolean;
  clarity: {
    score: number;
    reasons: string[];
  };
  missing: string[];
  nextProbe: string;
}

export interface TeachingReport {
  understandingBefore: number;
  understandingAfter: number;
  conceptScore: number;
  quizScore: number;
  /** 근거 인용이 확인된 정답만 센 비율. */
  groundedQuizScore?: number;
  /** 개념을 적용해 맞힌 정답만 센 비율. */
  conceptAppliedQuizScore?: number;
  clarityScore: number;
  strengths: string[];
  gaps: { conceptId: string; label: string; why: string }[];
  nextSteps: string[];
  haniNote: string;
  /** AI 실패·mock 등으로 교사 확인이 필요한 잠정 결과. */
  provisional?: boolean;
  /** 사전 이해도 출처. */
  baselineSource?: 'self' | 'default' | 'retry';
}

export interface TeacherReview {
  approved: boolean;
  reviewedAt?: string;
  reviewerUid?: string;
  comment?: string;
  /** 교사가 수정한 개념별 수준. */
  conceptLevels?: Record<string, 0 | 1 | 2>;
  clarityScore?: number;
  /** AI 평가와 교사 평가가 같은 개념 수준을 유지한 비율(0~100). */
  aiAgreement?: number;
}

export interface StudentReflection {
  text: string;
  submittedAt?: string;
}

/** 학생이 직접 푼 도전 문제 답안. 정답 여부는 서버가 채점한다. */
export interface StudentChallengeAnswer {
  questionId: string;
  answer: string;
  correct: boolean;
}

/** 제출 전 답안. 정답 여부는 서버가 계산한다. */
export interface StudentAnswerInput {
  questionId: string;
  answer: string;
}

export interface NotebookEntry {
  sessionId: string;
  scenarioId: string;
  title: string;
  understood: string;
  stillLearning: string;
  haniNote: string;
  createdAt: string;
}

export interface ConceptMastery {
  label: string;
  levelSum: number;
  count: number;
  lastLevel: 0 | 1 | 2;
  lastSeen: string;
  scenarioTitle: string;
}

export interface StudentNotebook {
  classroomId: string;
  studentUid: string;
  entries: NotebookEntry[];
  conceptMastery: Record<string, ConceptMastery>;
  updatedAt?: unknown;
}

export interface HaniQuizResult {
  questionId: string;
  kind: QuizKind;
  questionText: string;
  options: string[];
  answer: string;
  usedQuote: string | null;
  grounded: boolean;
  correct: boolean;
  /** grounded=직접 근거, concept=개념 적용, none=근거 없음. */
  gradingBasis?: 'grounded' | 'concept' | 'none';
  confidence: 'high' | 'low';
  correctAnswer: string;
  explanation: string;
}

export interface SessionUnderstanding {
  before: number;
  after?: number;
  delta?: number;
  conceptScore?: number;
  quizScore?: number;
  clarityScore?: number;
}

export interface TeachingSession {
  id: string;
  scenarioId: string;
  classroomId: string;
  studentUid: string;
  studentLabel: string;
  status: SessionStatus;
  turnCount: number;
  startedAt?: unknown;
  finishedAt?: unknown;
  updatedAt?: unknown;
  understanding: SessionUnderstanding;
  baselineSource?: 'self' | 'default' | 'retry';
  quiz: HaniQuizResult[];
  report?: TeachingReport;
  /** 교사용 루브릭 근거. Phase 2 교사 리포트에서 사용한다. */
  evaluation?: TeachingEvaluation;
  flags: string[];
  promptVersion: string;
  /** 1=첫 수업, 2=1회 다시 설명 */
  attempt?: number;
  /** 이 세션이 어떤 세션의 다시 설명인지 */
  retryOf?: string | null;
  /** 이 세션을 다시 설명한 세션 ID (원본에만 기록) */
  retrySessionId?: string | null;
  /** 교사 체험용 세션. 실제 학생 기록·대시보드 집계에서 제외한다. */
  preview?: boolean;
  /** 교사 시범 설명용 세션. 학생 리포트·집계에서 제외한다. */
  projector?: boolean;
  /** 수업 전 독립 확인 문항 답안. 학생 도전 문제(studentQuestions)를 수업 전에 푼 기록. */
  studentPreAnswers?: StudentChallengeAnswer[];
  /** 수업 시작 시점의 시나리오 전체 스냅샷. 수업 중 교사 수정과 분리한다. */
  scenarioSnapshot?: TeachingScenario;
  scenarioVersion?: number;
  /** 실제 AI 호출인지 mock인지. 운영에서 키가 빠진 상황을 조기에 발견한다. */
  aiMode?: 'live' | 'mock';
  /** AI 실패·mock으로 교사 확인이 필요한 결과. */
  provisional?: boolean;
  teacherReview?: TeacherReview;
  reflection?: StudentReflection;
  transferAnswer?: string;
  /** 학생이 직접 푼 도전 문제 답안. */
  studentAnswers?: StudentChallengeAnswer[];
  /** 다음 날 복습(지연 평가)용 ISO 시각과 답변. */
  reviewAt?: string;
  retentionAnswer?: string;
  retentionCorrect?: boolean;
  retentionCompletedAt?: string;
  /** 이전 수업에서 하니가 기억한 한 줄. */
  haniMemory?: string;
  /** 세션에 누적된 AI 사용량. */
  aiCostUsd?: number;
  aiCalls?: number;
}

export interface TeachingTurn {
  id: string;
  role: TurnRole;
  text: string;
  mood?: HaniMood;
  move?: HaniMove;
  createdAt?: unknown;
  tokenCount?: number;
}

/** AI 응답 계약 (서버가 검증한다). */
export interface HaniReplyPayload {
  message: string;
  mood: HaniMood;
  move: HaniMove;
  conceptFocus: string[];
  usedStudentWords: string[];
  safety: {
    givesAnswer: boolean;
    offTopic: boolean;
    injectionSuspected: boolean;
  };
}

export interface HaniQuizAnswerPayload {
  answers: {
    questionId: string;
    answer: string;
    usedQuote: string | null;
    confidence: 'high' | 'low';
  }[];
}
