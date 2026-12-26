# dev/prod 분리와 10명 AI 부하 테스트 계획

> 작성일: 2026-11-28
> 범위: dev Firebase 프로젝트 생성, 설정 분리, dev 스모크 테스트, 10명 AI 부하 테스트
> 원칙: 현재 `teaching-lab-wbmaker2`는 **prod로 유지**하고, 새 `teaching-lab-wbmaker2-dev`를 개발·테스트에 사용한다.

## 1. 목표

1. 개발·테스트가 실제 학급 데이터와 AI 사용량에 영향을 주지 않게 한다.
2. dev와 prod를 같은 소스로 배포하되, 환경 설정만 바꿔 배포할 수 있게 한다.
3. dev에서 학생 입장·교사 로그인·AI 호출·Hosting·App Check를 확인한다.
4. dev에서 10명이 실제 수업을 동시에 진행하는 AI 부하 테스트를 한다.
5. 결과를 바탕으로 30명 파일럿 일정과 전제 조건을 정한다.

## 2. 환경 구조

| 항목 | dev | prod |
|---|---|---|
| Firebase 프로젝트 | `teaching-lab-wbmaker2-dev` | `teaching-lab-wbmaker2` |
| Hosting | `https://teaching-lab-wbmaker2-dev.web.app` | `https://teaching-lab-wbmaker2.web.app` |
| Functions | `asia-northeast3` | `asia-northeast3` |
| Firestore | `asia-northeast3` | `asia-northeast3` |
| 인증 | 익명 + Google | 익명 + Google |
| App Check | reCAPTCHA Enterprise, Functions 강제 | reCAPTCHA Enterprise, Functions 강제 |
| AI | 선생님별 Gemini 3.5 Flash-Lite BYOK (암호화 저장) | 선생님별 Gemini 3.5 Flash-Lite BYOK (암호화 저장) |
| AI 일일 한도 | 학생 40회 · 교사 100회 | 학생 40회 · 교사 100회 |
| 대화 보존 | 짧게 (기본 7일) | 30일 |
| 데이터 | 데모 학급·시나리오만 | 실제 학급만 |

> Gemini API 키는 각 선생님이 설정 화면에서 연결합니다. Secret Manager에는 키 암호화용 `AI_KEY_ENCRYPTION_KEY` 만 두고 dev·prod에 서로 다른 값을 사용합니다.

## 3. 구현 단계

### 3.1 Firebase dev 프로젝트

- [x] `teaching-lab-wbmaker2-dev` 생성
- [x] Blaze 요금제 연결
- [x] Firestore `asia-northeast3` 생성
- [x] 웹 앱 등록 및 SDK 설정 확보
- [x] Hosting 기본 사이트 확인
- [x] Authentication: 익명 로그인, Google 로그인
- [x] Functions API 활성화 및 `AI_KEY_ENCRYPTION_KEY` Secret 등록
- [x] App Check 웹 앱 등록 + reCAPTCHA Enterprise 키 생성
- [x] 데모 데이터 시드

### 3.2 저장소 설정 분리

- [x] `.firebaserc`에 `default`, `dev`, `prod` 별칭 추가
- [x] `.env.dev`에 dev Firebase 웹 설정 추가
- [x] `.env.production`에 prod Firebase 웹 설정 유지
- [x] `functions/.env.<projectId>`로 dev/prod 함수 환경 분리
- [x] `package.json`에 `build:dev`, `build:prod`, `deploy:dev`, `deploy:prod`, `seed:dev`, `seed:prod` 추가
- [x] `firebase.json`의 하드코딩 프로젝트 제거 또는 정리
- [x] 시드·교사 스크립트가 프로젝트를 인자로 받도록 수정

### 3.3 배포와 스모크 테스트

- [x] dev에 Firestore 규칙·인덱스·Functions·Hosting 배포
- [x] dev 학생 입장: 익명 로그인 + `joinClass` + App Check 헤더
- [x] dev 교사 시작: 제미나이 API key 입력
- [x] dev 교사 메모 저장 또는 세션 리포트 열기
- [x] dev AI 호출 1회(수업 시작 또는 문제 생성)
- [x] prod는 변경 전과 동일하게 동작하는지 확인

### 3.4 10명 AI 부하 테스트

- [x] dev에 테스트 학급 1개와 시나리오 1개 준비
- [x] 익명 사용자 10명 생성 후 동시에 입장
- [x] 10명이 각각 수업 시작 → 설명 4턴 → 쪽지시험·리포트까지 진행
- [x] 측정:
  - 입장 성공률
  - 수업 완료율
  - 턴별 응답 p50/p95
  - 마무리(평가+쪽지시험) p50/p95
  - AI 오류·폴백 비율
  - 세션당 원가와 10명 총비용
- [x] 테스트 데이터·익명 계정 정리
- [x] 결과를 `docs/LOAD-TEST.md`에 기록

### 3.5 30명 파일럿 일정

- [x] 10명 결과가 기준을 넘으면 30명 파일럿 일정 확정
  - 30명 본 파일럿: 2026-12-02(수) 2교시
  - 예비 수업: 2026-12-01(화) 2교시
  - 예비일: 2026-12-03(목)
- [x] 기준:
  - 입장 성공률 100%
  - 수업 완료율 90% 이상
  - 치명적 오류 0건
  - 웜업 후 턴 응답 p95 10초 이내
  - 세션당 원가 파일럿 목표 이내
- [ ] 30명 파일럿 전 3~5명 예비 수업과 교사 리허설

## 4. 롤백·안전장치

- prod 배포는 `deploy:prod`로만 하고, dev 배포와 명령을 분리한다.
- dev 작업 중에는 `firebase use dev`를 확인하고, `--project`를 명시한다.
- prod Firestore·Auth·Secret에는 dev 시드 스크립트를 실행하지 않는다.
- dev App Check가 불안정하면 dev만 `ENFORCE_APP_CHECK=0`으로 낮춘다. prod는 유지한다.
- dev에서 키 없이 목 AI로 동작하고, 키를 연결하면 실제 Gemini로 동작하는지 확인한다.
- prod에 문제가 생기면 Hosting 이전 릴리스로 되돌리고, Functions는 직전 정상 버전으로 재배포한다.

## 5. 완료 기준

- [x] `npm run test`, `npm run test:rules`, `npm run build:prod` 통과
- [x] dev와 prod Hosting URL이 각각 동작
- [x] dev에서 만든 데이터가 prod에 보이지 않음
- [x] dev에서 학생 입장·교사 로그인·AI 호출 성공
- [x] 10명 AI 부하 테스트 결과 문서화
- [x] 30명 파일럿 날짜·담당·전제 조건 정리
- [x] `docs/UPDATELOG.md`, `CHANGELOG.md`, `README.md` 갱신
