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

- 익명 로그인: **prod·dev 모두 켜짐**
- Google 로그인: **prod·dev 모두 켜짐**
  - prod 공개용 이름: Teaching Lab
  - dev 공개용 이름: Teaching Lab Dev
  - 지원 이메일: ketarou85@gmail.com
- 승인된 도메인
  - prod: `teaching-lab-wbmaker2.firebaseapp.com`, `teaching-lab-wbmaker2.web.app`
  - dev: `teaching-lab-wbmaker2-dev.firebaseapp.com`, `teaching-lab-wbmaker2-dev.web.app`
- 교사 허용 목록: `teacherAllowlist/ketarou85@gmail.com` (prod·dev 모두)
- 데모 학급 담당: `classrooms/demo-classroom.teacherEmail = ketarou85@gmail.com` (prod·dev 모두)
- Phase 1~3 구현 완료, Phase 4 파일럿 준비 완료 (2026-11-28)

## Firestore

- 보안 규칙 배포됨
- 복합 인덱스 배포됨
- 운영 데모 데이터:
  - `classrooms/demo-classroom` — 코드 `DEMO01`
  - `teachingScenarios/fraction-size` — “분수의 크기 비교”

## Secret Manager

```bash
npm run secret:set        # prod OPENCODE_API_KEY
npm run secret:set:dev    # dev OPENCODE_API_KEY
npm run deploy:dev        # dev 시크릿 주입 + 실제 AI
npm run deploy:prod       # prod 시크릿 주입 + 실제 AI
```

Functions는 `OPENCODE_API_KEY` 를 항상 선언합니다.
에뮬레이터는 `functions/.secret.local` 의 `EMULATOR_MOCK_KEY` 를 사용해 목 AI로 동작합니다.

- prod 시크릿 버전: 3 (2026-11-28에 정상 키로 교체)
- dev 시크릿: prod 키 값을 복사해 버전 1로 등록 (예산 캡은 별도)
- 이전 버전 1·2는 비활성화했습니다.
- 첫 실제 AI 호출은 모델 준비로 1분 안팎 걸릴 수 있고, 이후에는 수 초 내 응답합니다.
- 실제 AI 검증: 대화 턴 4.3~6.0초, 평가·쪽지시험 포함 마무리 약 15초(따뜻한 인스턴스 기준).
- 문제 생성: 5문항 약 29초, 품질 검수 약 23초, 이미지 지문 181자 약 6.9초.

## AI 사용량·보존

- 일일 호출 수: 학생 40회, 교사 100회 (`STUDENT_DAILY_CALL_LIMIT`, `TEACHER_DAILY_CALL_LIMIT`)
- `aiUsage/{uid}_{YYYY-MM-DD}`: 호출 수, 입력·출력·추론 토큰, 원가
- `system/aiBudget`: 월별 원가 합계
  - prod: `AI_MONTHLY_BUDGET_USD=60`
  - dev: `AI_MONTHLY_BUDGET_USD=10`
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
- 사이트 키: `VITE_RECAPTCHA_SITE_KEY` (공개 값, `.env.dev`/`.env.production`에 각각 저장)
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
- [ ] Secret Manager 키 등록 후 실제 AI 응답 확인
- [ ] Cloud Run 서비스에 `allUsers` / `roles/run.invoker` 확인
