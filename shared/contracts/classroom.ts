import type { TeachingScenario } from './teaching';

export interface JoinClassRequest {  code: string;
  nickname: string;
}

export interface ClassroomSummary {
  id: string;
  name: string;
  code: string;
  grade: number;
  studentLabel: string;
}

export interface JoinClassResponse {
  classroom: ClassroomSummary;
  studentLabel: string;
  alreadyJoined: boolean;
}

export interface TeacherSignInRequest {
  /** 현재 사용하지 않는다. 향후 초대 링크 연결용. */
  inviteCode?: string;
}

export interface TeacherProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'teacher' | 'admin';
  classroomId: string | null;
  classroomName: string | null;
}

export interface TeacherSignInResponse {
  profile: TeacherProfile;
}

export interface TeachingStartRequest {
  scenarioId: string;
}

export interface TeachingStartResponse {
  sessionId: string;
  hani: { message: string; mood: string };
  scenario: {
    title: string;
    topic: string;
    keyConcepts: { id: string; label: string }[];
    misconception: string;
    introSteps: string[];
  };
  turnLimit: { min: number; max: number };
}

export interface TeachingReplyRequest {
  sessionId: string;
  turnIndex: number;
  message: string;
}

export interface TeachingReplyResponse {
  hani: { message: string; mood: string; move: string };
  turnCount: number;
  canFinish: boolean;
  remainingTurns: number;
}

export interface TeachingFinishRequest {
  sessionId: string;
}

export interface TeachingRetryRequest {
  sessionId: string;
}

export type TeachingRetryResponse = TeachingStartResponse;

export interface TeachingFinishResponse {
  report: import('./teaching').TeachingReport;
  quiz: import('./teaching').HaniQuizResult[];
  understanding: { before: number; after: number; delta: number };
  canRetry: boolean;
  scenario: TeachingScenario['title'];
}

export interface PublishScenarioRequest {
  scenarioId: string;
}

export interface ScenarioListResponse {
  scenarios: Pick<TeachingScenario, 'id' | 'title' | 'topic' | 'grade' | 'subject' | 'status' | 'estimatedMinutes'>[];
}
