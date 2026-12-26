import './projectSettings';

export const REGION = 'asia-northeast3';

/**
 * AI 함수는 선생님별 Gemini API 키를 복호화해야 하므로 암호화 비밀값을 선언한다.
 * - 운영: Secret Manager 의 AI_KEY_ENCRYPTION_KEY 로 키를 복호화한다.
 * - 에뮬레이터: functions/.secret.local 의 가짜 값으로 목 AI 또는 로컬 테스트를 한다.
 */
export const AI_SECRET_OPTIONS: { secrets?: string[] } = {
  secrets: ['AI_KEY_ENCRYPTION_KEY'],
};

const IS_EMULATOR = process.env.FUNCTIONS_EMULATOR === 'true';

export const BASE_OPTIONS = {
  region: REGION,
  // 에뮬레이터는 App Check를 지원하지 않으므로 로컬에서는 강제하지 않는다.
  enforceAppCheck: process.env.ENFORCE_APP_CHECK === '1' && !IS_EMULATOR,
  maxInstances: 20,
} as const;

export const AI_OPTIONS = {
  ...BASE_OPTIONS,
  ...AI_SECRET_OPTIONS,
  memory: '512MiB' as const,
};
