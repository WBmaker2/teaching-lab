# 개발·운영 환경 분리 가이드

> **현재 상태: 분리 완료**
> - prod: `teaching-lab-wbmaker2` — https://teaching-lab-wbmaker2.web.app
> - dev: `teaching-lab-wbmaker2-dev` — https://teaching-lab-wbmaker2-dev.web.app
> 기존 운영 프로젝트를 prod로 유지하고, 개발·테스트용 프로젝트를 새로 추가했습니다.

## 1. 환경 구조

| 항목 | dev | prod |
|---|---|---|
| Firebase 프로젝트 | `teaching-lab-wbmaker2-dev` | `teaching-lab-wbmaker2` |
| Hosting | https://teaching-lab-wbmaker2-dev.web.app | https://teaching-lab-wbmaker2.web.app |
| Firestore | `asia-northeast3` | `asia-northeast3` |
| Functions | `asia-northeast3` | `asia-northeast3` |
| 인증 | 익명(학생·선생님) + 제미나이 API key | 익명(학생·선생님) + 제미나이 API key |
| App Check | reCAPTCHA Enterprise, Functions 강제 | reCAPTCHA Enterprise, Functions 강제 |
| AI | 선생님별 Gemini 3.5 Flash-Lite BYOK (암호화 저장) | 선생님별 Gemini 3.5 Flash-Lite BYOK (암호화 저장) |
| AI 일일 한도 | 학생 40회 · 교사 100회 | 학생 40회 · 교사 100회 |
| 대화 보존 | 7일 | 30일 |
| 데이터 | 데모 학급·시험 데이터 | 실제 학급만 |

> Gemini API 키는 각 선생님이 설정 화면에서 직접 연결하고, 암호화해 Firestore `aiKeys/{uid}` 에 저장합니다.
> Secret Manager에는 키 암호화용 `AI_KEY_ENCRYPTION_KEY` 만 두며 dev와 prod에 서로 다른 값을 씁니다.

## 2. 저장소 설정

- `.firebaserc` — `default`/`prod`는 운영, `dev`는 개발 프로젝트
- `.env` — 로컬 에뮬레이터용 공통 설정
- `.env.development` — `npm run dev`가 에뮬레이터를 쓰도록 설정
- `.env.dev` — dev 클라우드 빌드 (`vite build --mode dev`)
- `.env.production` — prod 클라우드 빌드 (`vite build --mode production`)
- `functions/.env` — 공통 Functions 설정
- `functions/.env.teaching-lab-wbmaker2-dev` — dev 보존 기간·일일 한도
- `functions/.env.teaching-lab-wbmaker2` — prod 보존 기간·일일 한도
- `.env.loadtest.local` — dev 부하 테스트용 App Check 디버그 토큰 (커밋 금지)

## 3. 자주 쓰는 명령

```bash
# 로컬 에뮬레이터
npm run emulators
npm run dev
npm run seed

# dev
npm run build:dev
npm run deploy:dev
npm run deploy:hosting:dev
npm run seed:dev -- --teacher=teacher@example.com
npm run teacher:dev -- teacher@example.com

# prod
npm run build:prod
npm run deploy:prod
npm run deploy:hosting:prod
npm run seed:prod -- --teacher=teacher@example.com
npm run teacher:prod -- teacher@example.com

# 테스트
npm test
npm run test:rules
```

`deploy:dev`와 `deploy:prod`는 각각 프로젝트를 명시하므로, 다른 환경에 잘못 배포할 위험을 줄입니다.
그래도 배포 전에는 `firebase use`와 명령의 `--project`를 확인합니다.

## 4. Secret Manager

Gemini API 키는 Secret Manager에 두지 않습니다. 선생님이 설정 화면에서 연결한 키를 암호화·복호화하는 비밀값만 둡니다.

```bash
firebase functions:secrets:set AI_KEY_ENCRYPTION_KEY --project teaching-lab-wbmaker2-dev
firebase functions:secrets:set AI_KEY_ENCRYPTION_KEY --project teaching-lab-wbmaker2
```

- 값은 `openssl rand -base64 32` 처럼 충분히 긴 임의 문자열로 만듭니다. dev와 prod에 서로 다른 값을 씁니다.
- 이 값을 바꾸면 기존에 저장된 선생님 키를 복호화할 수 없으므로, 선생님이 키를 다시 연결해야 합니다.
- 이전 OpenCode DeepSeek 키는 dev·prod에서 삭제 완료했습니다.

## 5. App Check

- dev: reCAPTCHA Enterprise 사이트 키 `6LcJlTYuAAAAAOjGBZT5qIjUH6_RO83-Bw9_bj_Q`
  - 허용 도메인: `teaching-lab-wbmaker2-dev.web.app`, `teaching-lab-wbmaker2-dev.firebaseapp.com`
- prod: reCAPTCHA Enterprise 사이트 키 `6LfRCzYuAAAAAHyvxWFn68r2Qa5LaqH57RgeZ6ic`
  - 허용 도메인: `teaching-lab-wbmaker2.web.app`, `teaching-lab-wbmaker2.firebaseapp.com`
- 두 프로젝트 모두 Functions에 `enforceAppCheck`를 켰습니다.
- 에뮬레이터는 `FUNCTIONS_EMULATOR=true`일 때 App Check를 건너뜁니다.
- 부하 테스트는 dev App Check **디버그 토큰**으로 Functions를 호출합니다. 디버그 토큰은 `firebaseappcheck.googleapis.com`에서 교환해 사용하며, 운영에는 사용하지 않습니다.

## 6. 데이터·시드

```bash
npm run seed:dev -- --teacher=teacher@example.com
npm run seed:prod -- --teacher=teacher@example.com
```

- `scripts/seed-cloud.mjs`는 Firebase CLI 로그인 토큰으로 Firestore REST를 호출합니다.
  서비스 계정 키를 저장하지 않아도 됩니다.
- dev에는 데모 학급 `DEMO01`과 `fraction-size` 시나리오만 둡니다.
- prod에는 실제 학급 코드와 시나리오만 두고, 부하 테스트·문제 은행 실험 데이터는 만들지 않습니다.

## 7. 승격 체크리스트

- [ ] dev에서 학생 입장·교사 키 입력 시작·AI 호출 성공
- [ ] Firestore 규칙 테스트 통과 (`npm run test:rules`)
- [ ] 단위 테스트·빌드 통과
- [ ] 접근성 점검(axe) 통과
- [ ] App Check 강제 후 dev 스모크 테스트 통과
- [ ] `AI_KEY_ENCRYPTION_KEY` Secret이 dev·prod에 각각 있는지 확인
- [ ] Hosting 도메인·승인된 도메인 확인
- [ ] 보존 기간·일일 호출 한도 확인
- [ ] prod 배포 후 학생 1명·교사 1명 스모크 테스트

## 8. 롤백

- Hosting: Firebase Console의 이전 릴리스로 되돌립니다.
- Functions: 직전 정상 소스로 `deploy:prod`를 다시 실행합니다.
- Firestore 규칙: 이전 규칙 파일로 배포합니다.
- dev에서 문제가 생겨도 prod에는 배포하지 않습니다.

## 9. 배포 문제 해결

- **`Repository "gcf-artifacts" not found`**: 첫 Functions 배포 때 Artifact Registry 저장소가 늦게 생성될 수 있습니다.
  ```bash
  gcloud artifacts repositories create gcf-artifacts \
    --repository-format=docker --location=asia-northeast3 \
    --project teaching-lab-wbmaker2-dev
  ```
  저장소 생성 후 Functions를 다시 배포합니다.
- **Callable 호출이 403 HTML**: 새 Cloud Run 서비스에 공개 호출 권한이 없을 수 있습니다.
  ```bash
  gcloud run services add-iam-policy-binding <service> \
    --region=asia-northeast3 --project teaching-lab-wbmaker2-dev \
    --member=allUsers --role=roles/run.invoker
  ```
  Callable Function은 App Check와 Firebase Auth로 보호되므로 공개 invoker가 필요합니다.
- **첫 배포가 느림**: Cloud Build·Artifact Registry·Cloud Run 최초 생성에 시간이 걸립니다. 같은 배포를 한 번 더 실행하면 정상화되는 경우가 있습니다.
