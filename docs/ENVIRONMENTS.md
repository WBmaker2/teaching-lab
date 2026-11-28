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
| 인증 | 익명 + Google | 익명 + Google |
| App Check | reCAPTCHA Enterprise, Functions 강제 | reCAPTCHA Enterprise, Functions 강제 |
| AI 키 | Secret Manager `OPENCODE_API_KEY` | Secret Manager `OPENCODE_API_KEY` |
| AI 월 예산 | $10 | $60 |
| 대화 보존 | 7일 | 30일 |
| 데이터 | 데모 학급·시험 데이터 | 실제 학급만 |

> dev와 prod는 Secret Manager의 키 값이 같은 버전을 복사해 사용합니다. 예산 캡은 분리되어 있지만,
> 키 자체를 완전히 격리하려면 OpenCode에서 dev 전용 키를 발급해 교체하는 것을 권장합니다.

## 2. 저장소 설정

- `.firebaserc` — `default`/`prod`는 운영, `dev`는 개발 프로젝트
- `.env` — 로컬 에뮬레이터용 공통 설정
- `.env.development` — `npm run dev`가 에뮬레이터를 쓰도록 설정
- `.env.dev` — dev 클라우드 빌드 (`vite build --mode dev`)
- `.env.production` — prod 클라우드 빌드 (`vite build --mode production`)
- `functions/.env` — 공통 Functions 설정
- `functions/.env.teaching-lab-wbmaker2-dev` — dev 예산·보존 기간
- `functions/.env.teaching-lab-wbmaker2` — prod 예산·보존 기간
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
npm run seed:dev -- --teacher=teacher@school.kr
npm run teacher:dev -- teacher@school.kr

# prod
npm run build:prod
npm run deploy:prod
npm run deploy:hosting:prod
npm run seed:prod -- --teacher=teacher@school.kr
npm run teacher:prod -- teacher@school.kr

# 테스트
npm test
npm run test:rules
```

`deploy:dev`와 `deploy:prod`는 각각 프로젝트를 명시하므로, 다른 환경에 잘못 배포할 위험을 줄입니다.
그래도 배포 전에는 `firebase use`와 명령의 `--project`를 확인합니다.

## 4. Secret Manager

```bash
firebase functions:secrets:set OPENCODE_API_KEY --project teaching-lab-wbmaker2-dev
firebase functions:secrets:set OPENCODE_API_KEY --project teaching-lab-wbmaker2
```

- 운영 키를 교체할 때는 prod만 재배포합니다.
- dev 키를 별도로 발급하면 개발 키 유출이 운영에 영향을 주지 않습니다.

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
npm run seed:dev -- --teacher=teacher@school.kr
npm run seed:prod -- --teacher=teacher@school.kr
```

- `scripts/seed-cloud.mjs`는 Firebase CLI 로그인 토큰으로 Firestore REST를 호출합니다.
  서비스 계정 키를 저장하지 않아도 됩니다.
- dev에는 데모 학급 `DEMO01`과 `fraction-size` 시나리오만 둡니다.
- prod에는 실제 학급 코드와 시나리오만 두고, 부하 테스트·문제 은행 실험 데이터는 만들지 않습니다.

## 7. 승격 체크리스트

- [ ] dev에서 학생 입장·교사 Google 로그인·AI 호출 성공
- [ ] Firestore 규칙 테스트 통과 (`npm run test:rules`)
- [ ] 단위 테스트·빌드 통과
- [ ] 접근성 점검(axe) 통과
- [ ] App Check 강제 후 dev 스모크 테스트 통과
- [ ] Secret Manager 키가 운영 전용인지 확인
- [ ] Hosting 도메인·승인된 도메인 확인
- [ ] 예산 캡·보존 기간 확인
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
