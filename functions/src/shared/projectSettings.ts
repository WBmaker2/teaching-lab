/**
 * 프로젝트별 Functions 운영 설정(비밀 아님).
 * 예전에 저장소에 있던 functions/.env.<프로젝트> 파일을 대신한다.
 * 비밀 값과 개인 정보는 여기에 적지 않는다. Secret Manager나 커밋하지 않는 functions/.env를 쓴다.
 */
const PROJECT_SETTINGS: Record<string, Record<string, string>> = {
  'teaching-lab-wbmaker2': {
    GEMINI_MODEL: 'gemini-3.5-flash-lite',
    STUDENT_DAILY_CALL_LIMIT: '40',
    TEACHER_DAILY_CALL_LIMIT: '100',
    TRANSCRIPT_RETENTION_DAYS: '30',
    ENFORCE_APP_CHECK: '1',
  },
  'teaching-lab-wbmaker2-dev': {
    GEMINI_MODEL: 'gemini-3.5-flash-lite',
    STUDENT_DAILY_CALL_LIMIT: '40',
    TEACHER_DAILY_CALL_LIMIT: '100',
    TRANSCRIPT_RETENTION_DAYS: '7',
    ENFORCE_APP_CHECK: '1',
  },
};

/** 프로젝트 설정을 환경 변수에 채운다. 예전 `.env.<프로젝트>`처럼 공통 functions/.env보다 우선한다. */
export function applyProjectSettings(env: NodeJS.ProcessEnv = process.env): void {
  const project = env.GCLOUD_PROJECT ?? env.GOOGLE_CLOUD_PROJECT ?? '';
  Object.assign(env, PROJECT_SETTINGS[project] ?? {});
}

applyProjectSettings();
