# Firebase 설정 메모

## 프로젝트

| 항목 | prod | dev |
|---|---|---|
| 프로젝트 ID | `teaching-lab-wbmaker2` | `teaching-lab-wbmaker2-dev` |
| 웹 앱 ID | `1:511057971921:web:e06ef7e0b41ead4aa213f0` | `1:978157373703:web:0e55a30c2cde711b0edda2` |
| Functions 리전 | `asia-northeast3` | `asia-northeast3` |
| Firestore | `(default)`, `asia-northeast3` | `(default)`, `asia-northeast3` |
| Hosting | https://teaching-lab-wbmaker2.web.app | https://teaching-lab-wbmaker2-dev.web.app |
| 요금제 | Blaze 연결 완료 | Blaze 연결 완료 |

- prod는 기존 운영 프로젝트를 유지합니다.
- dev는 개발·스모크 테스트·부하 테스트 전용입니다.
- 배포는 `npm run deploy:dev` / `npm run deploy:prod`로 분리합니다.

## 활성화한 API

- Cloud Functions, Cloud Run, Cloud Build, Artifact Registry, Eventarc, Pub/Sub
- Firestore, Secret Manager
- Identity Toolkit, Identity Platform (Firebase Auth 초기화)
- Firebase App Check, reCAPTCHA Enterprise
- Firebase Hosting

## Authentication

- 익명 로그인: **prod·dev 모두 켜짐** (학생·선생님 모두 익명 인증)
- Google 로그인: **사용 안 함** (앱에서 Google 로그인을 제거하고 제미나이 API key 입력으로 시작)
- 승인된 도메인
  - prod: `teaching-lab-wbmaker2.firebaseapp.com`, `teaching-lab-wbmaker2.web.app`
  - dev: `teaching-lab-wbmaker2-dev.firebaseapp.com`, `teaching-lab-wbmaker2-dev.web.app`
- 계정 허용 목록이나 관리자 페이지 없이, 각 사용자가 제미나이 API key를 입력해 바로 시작합니다.
- 데모 학급: `classrooms/demo-classroom` (코드 `DEMO01`)
- Phase 1~3 구현 완료, Phase 4 파일럿 준비 완료 (2026-11-28)

## Firestore

- 보안 규칙 배포됨
- 복합 인덱스 배포됨
- 운영 데모 데이터:
  - `classrooms/demo-classroom` — 코드 `DEMO01`
  - `teachingScenarios/fraction-size` — “분수의 크기 비교”

## Secret Manager

Gemini API 키는 선생님이 설정 화면에서 연결하며, 암호화해 Firestore `aiKeys/{uid}` 에 저장합니다. Secret Manager에는 암호화 비밀값만 둡니다.

```bash
npm run secret:set        # prod AI_KEY_ENCRYPTION_KEY
npm run secret:set:dev    # dev AI_KEY_ENCRYPTION_KEY
npm run deploy:dev
npm run deploy:prod
```

- Functions는 `AI_KEY_ENCRYPTION_KEY` 를 선언합니다.
- 에뮬레이터는 `functions/.secret.local` 의 가짜 값으로 목 AI(또는 로컬에서 연결한 키)를 사용합니다.
- 이전 OpenCode DeepSeek 키는 삭제 완료했습니다.
- 키 암호화 값은 dev와 prod에 서로 다른 임의 문자열을 사용합니다. 값을 바꾸면 저장된 키를 다시 연결해야 합니다.

## AI 사용량·보존

- 일일 호출 수: 학생 40회, 교사 100회 (`STUDENT_DAILY_CALL_LIMIT`, `TEACHER_DAILY_CALL_LIMIT`)
- `aiKeys/{uid}`: 선생님별 Gemini API 키 암호문(서버 전용, 클라이언트 읽기/쓰기 불가)
- `aiUsage/{uid}_{YYYY-MM-DD}`: 호출 수, 입력·출력·추론 토큰, 예상 원가
- `aiUsageEvents`: 학급·세션별 예상 원가 이벤트(90일 보관)
- 공용 월 예산 캡은 없앴고, 비용은 각 선생님의 Google 계정에 청구됩니다.
- `cleanupOldSessions`: 매일 04:00 KST에 `TRANSCRIPT_RETENTION_DAYS` 지난 세션·턴·교사 메모 삭제
  - prod: 30일
  - dev: 7일
- 교사는 세션 리포트에서 즉시 삭제할 수 있음

## 보안 규칙 테스트

```bash
PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH npm run test:rules
```

학생 본인 세션만 읽기, 같은 반 친구 세션 차단, 교사 학급 범위, 직접 쓰기 차단, 새 로그 컬렉션 차단, 노트북·힌트·일시정지 접근 범위 등 14개 케이스를 확인합니다.

## App Check

- **prod·dev 모두 Functions 강제 켜짐** (`ENFORCE_APP_CHECK=1`, `enforceAppCheck: true`)
- 웹 앱: Teaching Lab Web (prod), Teaching Lab Dev Web (dev)
- 제공업체: Fraud Defense (구 reCAPTCHA Enterprise)
- 사이트 키: `VITE_RECAPTCHA_SITE_KEY` (공개 값, `shared/firebaseWebConfig.json`에 저장)
- 에뮬레이터: App Check를 건너뛰고 `FUNCTIONS_EMULATOR=true`일 때 서버 강제도 해제
- 클라이언트는 App Check 초기화 후 Callable 헤더(`X-Firebase-AppCheck`)를 전송
- 첫 호출 경합을 막기 위해 모든 Callable 호출 전에 `getToken()`으로 토큰을 확보
- App Check 토큰 TTL: 1시간 (Console 설정)
- dev 부하 테스트: dev 앱의 디버그 토큰을 교환해 사용 (`scripts/load-test.mjs`, `.env.loadtest.local`)

### 확인 방법

1. 운영 사이트에서 교사 메모 저장 또는 학생 입장을 실행
2. Functions 호출이 성공하면 App Check 토큰이 유효
3. 실패하면 Functions 로그와 App Check Console의 요청 지표 확인

## 배포 체크리스트

```bash
npm test
npm run build
firebase deploy --only hosting,firestore:rules,firestore:indexes --project teaching-lab-wbmaker2
npm run deploy:functions
```

- [ ] `/join` → `DEMO01` 입장
- [ ] 4턴 설명 → 쪽지시험 → 리포트
- [ ] 교사 로그인 → 대시보드
- [ ] 교사 설정에서 Gemini 키 연결 → 연결 테스트 성공 확인
- [ ] Cloud Run 서비스에 `allUsers` / `roles/run.invoker` 확인
