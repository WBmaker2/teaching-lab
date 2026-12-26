import { getApps, getApp, initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import {
  getToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import webConfig from '../../shared/firebaseWebConfig.json';

// 공개용 웹 설정이다. 비밀이 아니며 접근 제한은 Firestore 규칙과 App Check가 맡는다.
// `vite build --mode dev`만 dev 프로젝트를 쓰고, 나머지는 운영 프로젝트를 쓴다.
const defaults = import.meta.env.MODE === 'dev' ? webConfig.dev : webConfig.prod;
const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || defaults.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || defaults.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || defaults.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || defaults.storageBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || defaults.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || defaults.appId,
};

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

const globalFlags = globalThis as typeof globalThis & {
  __teachingLabEmulatorsConnected__?: boolean;
  __teachingLabAppCheckInitialized__?: boolean;
};
// `npm run dev`(development)는 기본으로 에뮬레이터에 연결한다.
const useEmulators = (env.VITE_USE_EMULATORS ?? (env.MODE === 'development' ? '1' : '0')) === '1';
const recaptchaSiteKey = env.VITE_RECAPTCHA_SITE_KEY || defaults.recaptchaSiteKey;

// App Check는 다른 Firebase 서비스보다 먼저 초기화한다.
// 에뮬레이터는 App Check를 지원하지 않으므로 로컬에서는 건너뛴다.
let appCheckInstance: AppCheck | null = null;
if (recaptchaSiteKey && !useEmulators && !globalFlags.__teachingLabAppCheckInitialized__) {
  appCheckInstance = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
  globalFlags.__teachingLabAppCheckInitialized__ = true;
}

export const appCheck = appCheckInstance;

/**
 * 첫 Callable 호출 전에 App Check 토큰을 확보한다.
 * 토큰 교환이 끝나기 전에 호출하면 X-Firebase-AppCheck 헤더가 빠져
 * 서버 강제(enforceAppCheck)에서 401이 날 수 있다.
 */
export async function ensureAppCheckToken(): Promise<void> {
  if (!appCheckInstance) return;
  try {
    await getToken(appCheckInstance, false);
  } catch {
    // 토큰을 못 받아도 호출은 진행한다. 서버가 최종 판단한다.
  }
}

export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app, 'asia-northeast3');

if (useEmulators && !globalFlags.__teachingLabEmulatorsConnected__) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  globalFlags.__teachingLabEmulatorsConnected__ = true;
}
