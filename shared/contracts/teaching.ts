/**
 * 티칭 랩 JSON 계약 — 웹과 Functions가 함께 사용한다.
 * Firestore Timestamp는 클라이언트/서버 구현이 다르므로 unknown으로 두고,
 * 화면에서는 toDateLabel() 같은 로컬 헬퍼로 다룬다.
 */

export const TURN_LIMITS = { min: 4, max: 8 } as const;
export const INITIAL_UNDERSTANDING = 15;
export const PROMPT_VERSION = 'phase0.mock.v1';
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
  clarityScore: number;
  strengths: string[];
  gaps: { conceptId: string; label: string; why: string }[];
  nextSteps: string[];
  haniNote: string;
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
  understanding: SessionUnderstanding;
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
