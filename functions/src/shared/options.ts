import './projectSettings';

export const REGION = 'asia-northeast3';

/**
 * AI 함수는 항상 Secret Manager 의 OPENCODE_API_KEY 를 선언한다.
 * - 운영: 실제 키가 주입되어 실제 AI 호출
 * - 에뮬레이터: functions/.secret.local 의 EMULATOR_MOCK_KEY 가 주입되어 목 AI
 * (시크릿 선언을 환경변수로 끄면, 주입 전에 판단하는 순환 문제가 생긴다.)
 */
export const AI_SECRET_OPTIONS: { secrets?: string[] } = {
  secrets: ['OPENCODE_API_KEY'],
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
