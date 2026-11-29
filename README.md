# 티칭 랩 (Teaching Lab)

> 학생이 AI 친구 **하니**에게 개념을 설명하고, 하니의 쪽지시험으로 이해도를 확인하는 초등 3~6학년 국어·수학·사회·과학·영어 수업 앱.

- 운영 주소: **https://teaching-lab-wbmaker2.web.app**
- 개발 주소: **https://teaching-lab-wbmaker2-dev.web.app**
- Firebase 프로젝트: `teaching-lab-wbmaker2` (prod), `teaching-lab-wbmaker2-dev` (dev)
- 현재 단계: **Phase 1~4 구현 완료 (v0.15.0)**
- 보안: Firebase App Check(reCAPTCHA Enterprise) 운영 Functions 강제
- AI: `deepseek-v4.1-flash` (OpenCode Go/Console OpenAI 호환 API). 키는 Firebase Secret Manager에만 둡니다.
- 로컬 에뮬레이터는 목 AI·App Check 예외, dev·prod는 실제 AI·App Check Functions 강제입니다.
- 교사 가이드: [`docs/TEACHER-GUIDE.md`](./docs/TEACHER-GUIDE.md)
- 파일럿 체크리스트: [`docs/PILOT.md`](./docs/PILOT.md)
- 파일럿 실행 상태: [`docs/PILOT-STATUS.md`](./docs/PILOT-STATUS.md)
- 개선 실행 계획: [`docs/PLAN-IMPROVEMENTS.md`](./docs/PLAN-IMPROVEMENTS.md)
- 연속성·오케스트레이션·증거 팩 계획: [`docs/PLAN-CONTINUITY-ORCHESTRATION-EVIDENCE.md`](./docs/PLAN-CONTINUITY-ORCHESTRATION-EVIDENCE.md)
- 운영·알림·App Check 절차: [`docs/OPERATIONS.md`](./docs/OPERATIONS.md)
- dev/prod 분리 가이드: [`docs/ENVIRONMENTS.md`](./docs/ENVIRONMENTS.md)
- 10명 부하 테스트 결과: [`docs/LOAD-TEST.md`](./docs/LOAD-TEST.md)
- 개발 사이트 사용자 테스트: [`docs/USER-TEST-DEV.md`](./docs/USER-TEST-DEV.md)
- 구현 계획: [`docs/PLAN-DEV-PROD.md`](./docs/PLAN-DEV-PROD.md)
- 설계문서: [`DESIGN.md`](./DESIGN.md)

---

## 지금 되는 것

| 흐름 | 상태 |
|---|---|
| 학생 학급 코드 + 별명 입장 (익명 인증) | 동작 |
| 하니와 4~8턴 설명 대화 | 동작 (운영 실제 AI / 로컬 목 AI) |
| “설명 마치기” 확인 → 하니의 쪽지시험 3문항 | 동작 |
| 근거 인용 검증 + 서버 채점 + 이해도 계산 | 동작 |
| 학생 결과 리포트 (이해도 게이지·강점·빈틈·다음 단계) | 동작 |
| 1회 다시 설명(재도전) + 1·2차 성장 비교 | 동작 |
| 학생 자기진단 baseline·자기 성찰 | 동작 |
| 근거 정답률·개념 적용 정답률 분리 | 동작 |
| 전이 문항·다음 날 복습(지연 평가) | 동작 |
| 하니의 기억(이전 수업 연결) | 동작 |
| 하니의 노트북·누적 개념 지도 | 동작 |
| 이어하기 코드로 다른 기기에서 기록 복구 | 동작 |
| 교사 발표용 프로젝터 모드(종료 시 세션 자동 삭제) | 동작 |
| 교사 힌트·학급 전체 일시정지 | 동작 |
| 독립 사전·사후 확인 + 학급 증거 팩 | 동작 |
| 교사 Google 로그인 + 실시간 학급 라이브 보드 | 동작 |
| 교사 세션 리포트 (대화 전문·루브릭·쪽지시험·메모·CSV) | 동작 |
| 시나리오 빌더 4단계 + 공개 | 동작 |
| 시나리오 스냅샷·버전·공개 기간·전이 문항 | 동작 |
| 자동 저장(localStorage)·이탈 경고·복제·보관 | 동작 |
| 수업 라이브러리 템플릿·공유 코드 | 동작 |
| 교사 루브릭 수정·승인·AI-교사 일치도 | 동작 |
| 학급 개념 히트맵·놓친 개념 Top 3·도움 필요 학생 | 동작 |
| AI 사용량·비용 대시보드(학급·세션별) | 동작 |
| 2022 개정 교육과정 성취기준 드롭다운 (국어·수학·사회·과학·영어) | 동작 |
| 3~6학년 선택 | 동작 |
| 쪽지시험 선택지 강조 | 동작 |
| 성취기준 선택 → 주제 자동 입력·수정 | 동작 |
| 2단계 AI 개념·오개념 작성 도우미 | 동작 |
| 3단계 AI 쪽지시험 문제 생성 | 동작 |
| 공개 완료 팝업·교사용 학생 체험 | 동작 |
| 쪽지시험 진행 화면·개념 적용 채점 | 동작 |
| 학급 생성·6자리 코드·QR·학생 명단·CSV | 동작 |
| 문제 제작소 (지문 → AI 초안 → 품질 검수 → 승인 → JSON/CSV) | 동작 (텍스트·이미지·PDF 지문) |
| 문항 검수 전체 선택·일괄 승인 | 동작 |
| 문항 승인 완료 팝업·교사용 문항 학생 체험 | 동작 |
| 교과서 사진·PDF 혼합(합쳐 최대 5쪽/장) → 지문 텍스트 추출 (드래그·붙여넣기 포함) | 동작 (원본 미저장) |
| 문제 제작소 → 학생 도전 문제 / 하니 쪽지시험으로 보내기 | 동작 |
| 학생이 직접 푸는 도전 문제 채점·교사 리포트 | 동작 |
| 마스터 관리자 페이지에서 선생님 Google 계정 추가·중지·삭제 | 동작 |
| AI 사용량 기록·월 예산 소프트 캡 | 동작 |
| 대화 30일 자동 삭제·교사 즉시 삭제 | 동작 |
| Firestore 보안 규칙 단위 테스트 | 14개 통과 |
| App Check(reCAPTCHA Enterprise) 운영 Functions 강제 | 동작 (Firestore 확장은 [`docs/OPERATIONS.md`](./docs/OPERATIONS.md)) |
| CSP·개인정보 안내·가입 동의·내 기록 삭제 | 동작 |
| GitHub Actions CI·Playwright 스모크 E2E·클라이언트 오류 수집 | 동작 |
| dev/prod Firebase 프로젝트 분리 | 완료 |
| 30명 동시 입장 부하 테스트 | 30/30 성공 (6.7초) |
| 10명 동시 AI 전체 수업 부하 테스트 | 10/10 완료 · 폴백 0 · 설명 p95 9.3초 · 마무리 p95 27초 |
| 실제 30명 학급 파일럿 | 2026-12-02(수) 2교시 예정 |

학생 화면에는 0~100 원점수를 보여 주지 않고, 이해도 게이지와 별 3단계로 보여 줍니다. 교사 화면에서는 원점수를 볼 수 있습니다.

---

## 빠른 시작 (로컬)

### 준비물

- Node.js 22 이상
- Firebase CLI (`npm i -g firebase-tools`)
- Java 21 (Firestore 에뮬레이터용)
  - macOS Homebrew: `brew install openjdk@21`
  - 에뮬레이터 실행 시 `PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH` 를 붙입니다.

### 설치

```bash
npm install
cd functions && npm install && cd ..

cp functions/.env.example functions/.env
cp functions/.secret.local.example functions/.secret.local
```

`.secret.local` 의 값은 **에뮬레이터용 가짜 키**입니다. 실제 키를 여기에 넣지 마세요.

### 실행

터미널 3개를 씁니다.

```bash
# 1) 에뮬레이터 (Auth + Firestore + Functions)
PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH npm run emulators

# 2) 데모 학급·시나리오 시드
npm run seed

# 3) 웹
npm run dev
```

- 웹: http://localhost:5183
- 에뮬레이터 UI: http://localhost:4000
- 체험 학급 코드: **DEMO01**
- 학생은 아무 별명이나 입력하면 됩니다. (같은 학급에서 별명 중복 불가)

### 교사로 확인하기 (에뮬레이터)

```bash
npm run teacher -- teacher@example.com --emu
```

그다음 http://localhost:5183/login 에서 Google 로그인 → 에뮬레이터 계정 추가 화면에서
`teacher@example.com` 을 입력합니다.

### 테스트

```bash
npm test          # 점수·근거 검증·턴 정렬·문제 검증·폴백 단위 테스트
npm run build:dev # 타입 검사 + dev 빌드
npm run build:prod# 타입 검사 + prod 빌드
cd functions && npm run typecheck
npm run test:rules  # Firestore 보안 규칙 테스트 (Java/에뮬레이터 필요)
npx playwright install chromium
npm run test:e2e    # Playwright 스모크 E2E (먼저 npm run build:prod)
```

### dev/prod 배포

```bash
npm run deploy:dev   # teaching-lab-wbmaker2-dev
npm run deploy:prod  # teaching-lab-wbmaker2
```

- dev: https://teaching-lab-wbmaker2-dev.web.app
- prod: https://teaching-lab-wbmaker2.web.app
- 환경 변수와 Functions 예산·보존 기간은 [`docs/ENVIRONMENTS.md`](./docs/ENVIRONMENTS.md)를 참고하세요.

---

## 실제 AI 연결 (dev·운영)

- 로컬 에뮬레이터: `functions/.secret.local` 의 가짜 키로 목 AI
- dev·prod: Secret Manager의 `OPENCODE_API_KEY` 로 실제 AI

```bash
# dev 키 등록
npm run secret:set:dev

# prod 키 등록
npm run secret:set

# 배포
npm run deploy:dev
npm run deploy:prod
```

- `isMockMode()` 는 `OPENCODE_API_KEY` 가 없거나 `EMULATOR_MOCK...` 으로 시작할 때만 목 AI를 씁니다.
- `.env` 에 `OPENCODE_MOCK` 을 넣으면 운영에서도 목 AI가 됩니다. 실제 배포 시에는 넣지 마세요.
- 지역: 모든 Callable Function은 `asia-northeast3` 에 배포됩니다.

### 키 교체

1. OpenCode Console에서 새 키 발급
2. `npm run secret:set` 로 새 값 저장
3. `npm run deploy:functions`
4. 정상 확인 후 이전 키 폐기

---

## 교사 계정 설정 (운영)

1. Firebase Console → Authentication → Sign-in method → **Google** 사용 설정
   - 최초 1회는 콘솔에서 켜야 OAuth 클라이언트가 자동 생성됩니다.
2. 허용 목록 + 데모 학급 연결:
   ```bash
   gcloud auth application-default login   # Firebase 프로젝트와 같은 Google 계정
   npm run teacher -- teacher@school.kr
   ```
3. https://teaching-lab-wbmaker2.web.app/login 에서 Google 로그인

> 학생은 Google 계정이 필요 없습니다. 익명 인증 + 6자리(현재 DEMO01) 학급 코드를 씁니다.

---

## 배포

```bash
npm run build
firebase deploy --only hosting,firestore:rules,firestore:indexes --project teaching-lab-wbmaker2
npm run deploy:functions
```

- Hosting: https://teaching-lab-wbmaker2.web.app
- Functions: `asia-northeast3`
- Firestore rules/indexes: `firestore.rules`, `firestore.indexes.json`
- Storage rules: 이미지·PDF 원본을 저장하지 않음 (지문 텍스트만 저장)

### 배포 후 확인

- `/join` 에서 학급 코드 `DEMO01` 로 입장
- 4턴 이상 설명 → “설명 마치기” → 쪽지시험 → 리포트
- 교사 로그인 → 대시보드에 학생 수·최근 세션·완료율 표시

> Functions 2세대의 Cloud Run 서비스는 `allUsers` + `roles/run.invoker` 가 있어야 Callable 호출이 됩니다.
> Firebase CLI가 자동으로 설정하지만, 배포가 중간에 실패한 함수는 빠질 수 있습니다.
> 호출 시 401 “request was not authenticated” 가 보이면:
> ```bash
> gcloud run services add-iam-policy-binding teachingfinish \
>   --member=allUsers --role=roles/run.invoker \
>   --region=asia-northeast3 --project teaching-lab-wbmaker2
> ```
> (`teachingfinish` 자리에 문제가 된 함수의 Cloud Run 서비스 이름을 넣습니다.)

---

## 구조

```
src/                     React 19 + TypeScript + Vite
  app/                   라우터, AuthProvider
  pages/                 랜딩·입장·학생·교사 화면
  components/            디자인 시스템, 채팅, 모달, 가드
  lib/                   Firebase, Callable 래퍼, 오류 변환
  styles/                디자인 토큰 + 전역 스타일
functions/src/           Firebase Functions v2 (Node 22)
  classroom/             joinClass, teacherSignIn, classroomCreate
  teaching/              teachingStart/Reply/Finish/Retry, scenarioSave, teacherNote, delete
  maintenance/           cleanupOldSessions (30일 보존 삭제)
  factory/               문제 생성·검증·품질 검수·교사 검수·시나리오 전송
  ai/                    OpenCode 어댑터, JSON 검증, 목 AI, 프롬프트
  shared/                권한·쿼터·검증·안전·오류
shared/                  웹·Functions 공용 계약
  contracts/             JSON 타입
  curriculum/            2022 개정 교육과정 성취기준
  templates/             큐레이션 수업 템플릿
  prompts/               프롬프트 버전 파일
  scoring.ts             근거 검증·채점·이해도 공식 (서버에서만 사용)
  scenarios/             첫 시나리오 데이터
scripts/                 seed, set-teacher
docs/                    UPDATELOG, Firebase 설정 메모, 교사 가이드, 파일럿 체크리스트, 운영·개선 계획
```

### 핵심 원칙

- **AI는 질문자, 코드는 심판.** 점수·상태 전이는 서버 코드가 계산합니다.
- 수업은 시작 시점의 시나리오 스냅샷으로 진행해, 수업 중 교사 수정과 분리합니다.
- AI가 빈 응답을 돌려주면 과목 중립 저장 질문으로 자동 전환하고, 결과는 ‘잠정’으로 표시합니다.
- 하니의 쪽지시험 답은 `usedQuote` 가 학생 발화의 부분 문자열일 때만 정답으로 인정합니다.
- 학생은 자기 세션만 읽을 수 있고, 쓰기는 모두 Functions를 통과합니다.
- API 키는 브라우저 번들·`VITE_*`·로그에 넣지 않습니다.
- 개인정보 패턴은 저장 전에 가립니다. 로그에는 학생 발화 원문을 남기지 않습니다.

---

## Phase 4 파일럿 준비와 남은 것

### 준비 완료
- 교사 가이드와 30명 파일럿 체크리스트
- dev/prod Firebase 프로젝트 분리 (`teaching-lab-wbmaker2-dev` / `teaching-lab-wbmaker2`)
- dev 학생 입장·교사 Google 로그인·AI·교사 메모 스모크 테스트
- 교과서 이미지 지문 추출 (원본 미저장, 181자 6.9초)
- AI 사용량 기록·월 예산 소프트 캡
- 30일 자동 삭제 + 교사 세션 즉시 삭제
- Firestore 보안 규칙 단위 테스트 14개 통과
- App Check(reCAPTCHA Enterprise) 운영 Functions 강제
- 30명 동시 입장 30/30 성공 (6.7초)
- 10명 동시 AI 전체 수업 10/10 완료, AI 폴백 0건, 세션당 약 $0.0034
- axe 접근성 자동 점검: 랜딩·로그인·입장·교사 대시보드·설정·시나리오 빌더·학생 홈·수업 인트로·티칭 화면 **위반 0건**
- AI 폴백, 토큰 한도, 재시도, 클라이언트 타임아웃
- 문제 제작소 실제 AI 생성(5문항 약 29초), 품질 검수(약 23초, 91~94점)

### 남은 것
- 실제 30명 학급 파일럿 (2026-12-02 수 2교시 목표)
- 3~5명 예비 수업과 교사 리허설
- App Check를 Firestore·Storage까지 강제 적용 (절차: [`docs/OPERATIONS.md`](./docs/OPERATIONS.md))
- 30명 동시 AI 호출 실측(10명 결과 기반 예상 비용 약 $0.10/수업)
- 파일럿 후 교사 루브릭-AI 일치도 데이터로 프롬프트 보정

설계문서의 Phase 4 로드맵을 따릅니다.
