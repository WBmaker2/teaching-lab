import type {
  CheckQuestion,
  Grade,
  KeyConcept,
  Misconception,
  Persona,
  ScenarioStatus,
  Subject,
} from './teaching';

export interface TeacherClassroom {
  id: string;
  name: string;
  code: string;
  grade: Grade;
  memberCount: number;
  memberLimit: number;
  teacherEmail?: string;
}

export interface ClassroomCreateRequest {
  name: string;
  grade: Grade;
}

export interface ClassroomCreateResponse {
  classroom: TeacherClassroom;
  created: boolean;
}

export interface TeacherMember {
  uid: string;
  label: string;
  joinedAt?: unknown;
}

export interface ScenarioSaveRequest {
  id?: string;
  title: string;
  grade: Grade;
  subject: Subject;
  topic: string;
  standards: string[];
  keyConcepts: KeyConcept[];
  misconceptions: Misconception[];
  checkQuestions: CheckQuestion[];
  persona: Persona;
  introMessage?: string;
  estimatedMinutes?: number;
  availableFrom?: string | null;
  availableUntil?: string | null;
  transferQuestion?: CheckQuestion | null;
  studentQuestions?: CheckQuestion[];
  status?: 'draft' | 'published' | 'archived';
}

export interface ScenarioSaveResponse {
  scenarioId: string;
  status: ScenarioStatus;
}

export interface ScenarioDraftRequest {
  title: string;
  grade: Grade;
  subject: string;
  topic: string;
  standards: string[];
}

export interface ScenarioDraftConcept {
  label: string;
  description: string;
  keywords: string[];
}

export interface ScenarioDraftMisconception {
  statement: string;
  correction: string;
  probes: string[];
}

export interface ScenarioDraftResponse {
  concepts: ScenarioDraftConcept[];
  misconceptions: ScenarioDraftMisconception[];
  mock: boolean;
  fallback: boolean;
}

export interface ScenarioQuizDraftRequest {
  title: string;
  grade: Grade;
  subject: string;
  topic: string;
  standards: string[];
  concepts: { label: string; description: string }[];
  misconceptions: { statement: string; correction: string }[];
}

export interface ScenarioQuizDraftQuestion {
  kind: CheckQuestion['kind'];
  text: string;
  options: string[];
  answerIndex?: number;
  answerText?: string;
  acceptableAnswers: string[];
  explanation: string;
}

export interface ScenarioQuizDraftResponse {
  questions: ScenarioQuizDraftQuestion[];
  mock: boolean;
  fallback: boolean;
}

export interface PreviewCreateRequest {
  scenarioId: string;
}

export interface PreviewCreateResponse {
  token: string;
  previewUid: string;
}

export interface TeacherNoteSaveRequest {
  sessionId: string;
  text: string;
}

export interface TeacherNoteSaveResponse {
  saved: boolean;
}

export interface DeleteSessionRequest {
  sessionId: string;
}

export interface DeleteSessionResponse {
  deleted: boolean;
}

export interface ScenarioDuplicateRequest {
  scenarioId: string;
  title?: string;
}

export interface ScenarioDuplicateResponse {
  scenarioId: string;
}

export interface ScenarioArchiveRequest {
  scenarioId: string;
  archived: boolean;
}

export interface ScenarioArchiveResponse {
  status: ScenarioStatus;
}

export interface ScenarioShareCreateRequest {
  scenarioId: string;
}

export interface ScenarioShareCreateResponse {
  code: string;
  expiresAt: string;
}

export interface ScenarioShareImportRequest {
  code: string;
}

export interface ScenarioShareImportResponse {
  scenarioId: string;
}

export interface LessonTemplate {
  id: string;
  title: string;
  grade: Grade;
  subject: Subject;
  topic: string;
  standards: string[];
  description: string;
  estimatedMinutes: number;
  keyConcepts: KeyConcept[];
  misconceptions: Misconception[];
  checkQuestions: CheckQuestion[];
  transferQuestion?: CheckQuestion | null;
}

export interface LessonTemplateCopyRequest {
  templateId: string;
}

export interface LessonTemplateCopyResponse {
  scenarioId: string;
}

export interface TeacherReviewSaveRequest {
  sessionId: string;
  conceptLevels: Record<string, 0 | 1 | 2>;
  clarityScore?: number;
  comment?: string;
  approve: boolean;
}

export interface TeacherReviewSaveResponse {
  approved: boolean;
  aiAgreement: number;
  conceptScore?: number;
  clarityScore?: number;
  understandingAfter?: number;
}

export interface StudentReflectionSaveRequest {
  sessionId: string;
  text: string;
}

export interface StudentReflectionSaveResponse {
  saved: boolean;
}

export interface TransferAnswerSaveRequest {
  sessionId: string;
  text: string;
}

export interface TransferAnswerSaveResponse {
  saved: boolean;
}

export interface StudentAnswersSaveRequest {
  sessionId: string;
  answers: { questionId: string; answer: string }[];
}

export interface StudentAnswersSaveResponse {
  saved: boolean;
  results: { questionId: string; correct: boolean }[];
}

export interface RetentionAnswerSaveRequest {
  sessionId: string;
  text: string;
}

export interface RetentionAnswerSaveResponse {
  saved: boolean;
}

export interface UsageSummaryRequest {
  days?: number;
}

export interface UsageDayRow {
  date: string;
  calls: number;
  costUsd: number;
}

export interface UsageFeatureRow {
  feature: string;
  calls: number;
  costUsd: number;
}

export interface UsageSessionRow {
  sessionId: string;
  calls: number;
  costUsd: number;
}

export interface UsageSummaryResponse {
  days: number;
  calls: number;
  costUsd: number;
  promptTokens: number;
  completionTokens: number;
  monthCostUsd: number;
  byDay: UsageDayRow[];
  byFeature: UsageFeatureRow[];
  bySession: UsageSessionRow[];
}

export interface AiHealthResponse {
  mode: 'live' | 'mock';
  ok: boolean;
  latencyMs: number;
  message: string;
}

export interface AiKeyStatusResponse {
  configured: boolean;
  last4?: string;
  updatedAt?: string | null;
  model: string;
  mockMode: boolean;
}

export interface AiKeySaveRequest {
  apiKey: string;
}

export interface AiKeyCheckRequest {
  apiKey: string;
}

export interface AiKeyCheckResponse {
  ok: boolean;
  mock: boolean;
  model: string;
  latencyMs: number;
  message: string;
}

export interface ClientErrorReportRequest {
  message: string;
  stack?: string;
  url?: string;
  userAgent?: string;
}

export interface ClientErrorReportResponse {
  logged: boolean;
}

export interface DataDeletionRequest {
  reason?: string;
}

export interface DataDeletionResponse {
  deleted: boolean;
  mode: 'student' | 'requested';
}

export interface ClassPauseRequest {
  paused: boolean;
  message?: string;
}

export interface ClassPauseResponse {
  paused: boolean;
}

export interface StudentHintSendRequest {
  sessionId: string;
  text: string;
}

export interface StudentHintSendResponse {
  saved: boolean;
}
