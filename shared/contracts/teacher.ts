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
  status?: 'draft' | 'published';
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
