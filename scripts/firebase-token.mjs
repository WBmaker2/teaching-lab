import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const CONFIG_PATH = join(homedir(), '.config', 'configstore', 'firebase-tools.json');

/**
 * 로컬 Firebase CLI 로그인 토큰을 읽는다.
 * 시드·정리 스크립트를 서비스 계정 키 없이 실행하기 위한 개발 편의용이다.
 * 토큰은 파일에 저장하지 않고 프로세스 메모리에서만 사용한다.
 */
export function getFirebaseCliToken() {
  try {
    const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    const token = config?.tokens?.access_token;
    if (!token) throw new Error('access_token 없음');
    return token;
  } catch (error) {
    throw new Error(
      `Firebase CLI 로그인 토큰을 읽지 못했습니다. 먼저 "firebase login"을 실행해 주세요. (${String(error)})`,
    );
  }
}

/** firebase-admin initializeApp 에 넘길 수 있는 단기 자격 증명. */
export function firebaseCliCredential() {
  return {
    getAccessToken: async () => ({
      access_token: getFirebaseCliToken(),
      expires_in: 3600,
    }),
  };
}
