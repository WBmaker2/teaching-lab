# 학습 연속성·교실 오케스트레이션·증거 팩 구현 계획

> 작성일: 2026-11-29
> 목표: 한 차시 수업을 학기 단위 학습으로 연결하고, 교사가 수업 중 직접 개입하며, 학교에 보여 줄 학습 증거를 만든다.
> 원칙: 기존 파일럿 안정성과 App Check·보안 규칙을 유지한다.

## 1. 구현 범위

### A. 학습 연속성

- [x] A1. `studentNotebooks/{uid}`에 하니의 노트북 저장
  - 수업이 끝날 때마다 “네가 잘 가르쳐 준 것”, “아직 헷갈리는 것”, 하니의 한마디 기록
  - 최근 20개 기록 유지
- [x] A2. 개념 지도
  - 학생별 개념 mastery를 누적해 `/student`와 교사 세션 리포트에 표시
  - 개념별 평균 수준, 마지막 학습 시점, 관련 수업 표시
- [x] A3. 이어하기 코드
  - 8자리 코드를 발급하고 해시만 Firestore에 저장
  - 새 기기에서 코드로 익명 계정 복구
  - Join 화면에 “이어하기 코드로 입장” 추가

### B. 교실 오케스트레이션

- [x] B1. 프로젝터 모드
  - 교사가 `/teacher/projector/:scenarioId`에서 하니와 시범 대화
  - 큰 글씨, 학생 화면과 분리
  - 교사 계정으로 projector 세션 시작·답변
- [x] B2. 교사 힌트
  - 교사가 진행 중인 학생 세션에 힌트 전송
  - 학생 화면에 “선생님 힌트” 배너 표시
- [x] B3. 전체 일시정지
  - `classroomLive/{classroomId}`에 paused 상태 저장
  - 학생 화면 전체에 일시정지 오버레이
  - 교사 대시보드에서 일시정지·재개

### C. 증거 팩

- [x] C1. 독립 사전·사후 확인
  - 기존 `transferQuestion`을 수업 전·후에 같은 문항으로 사용
  - `evidencePreAnswer`, `evidencePreCorrect`, `transferAnswer`, `transferCorrect` 저장
- [x] C2. 지연 평가
  - 다음 날 복습 답변을 자동 확인해 `retentionCorrect` 저장
  - 학생 홈 복습 카드 유지
- [x] C3. 학급 효과 리포트
  - 사전 정답률 → 사후 정답률, 변화량, 지연 평가 정답률
  - 교사 대시보드 `증거 팩` 카드에 표시

## 2. 데이터 모델

### 새 컬렉션

```text
studentNotebooks/{uid}
  classroomId, studentUid, entries[], conceptMastery{}, updatedAt

rejoinCodeHashes/{sha256(code)}
  uid, classroomId, createdAt, expiresAt, lastUsedAt

classroomLive/{classroomId}
  paused, message, updatedBy, updatedAt

teachingSessions/{sessionId}/hints/{hintId}
  text, teacherUid, createdAt
```

### 세션 추가 필드

```text
projector?: boolean
evidencePreAnswer?: string
evidencePreCorrect?: boolean
transferCorrect?: boolean
```

## 3. API

- `rejoinWithCode({ code })` → custom token + classroom 정보
- `projectorStart({ scenarioId })` → projector session
- `setClassPause({ paused, message? })`
- `sendStudentHint({ sessionId, text })`
- `saveTransferAnswer`에 `transferCorrect` 저장 추가
- `saveRetentionAnswer`의 `retentionCorrect` 유지
- `teachingStart`에 `preAnswer` 추가

## 4. 화면

- `/join`: 입장 / 이어하기 코드 탭
- `/student`: 하니의 노트북, 내 개념 지도, 이어하기 코드 카드
- `/student/lesson/:id`: 수업 전 도전 문제 답변
- `/student/session/:id`: 선생님 힌트 배너, 전체 일시정지 오버레이
- `/student/session/:id/report`: 수업 전/후 답변 비교
- `/teacher`: 전체 일시정지·재개, 증거 팩 카드
- `/teacher/sessions/:id`: 힌트 보내기, 학생 개념 지도, 사전/사후 답변
- `/teacher/projector/:scenarioId`: 프로젝터 모드

## 5. 보안 규칙

- `studentNotebooks`: 본인 또는 같은 학급 교사 읽기, 쓰기 Functions 전용
- `rejoinCodeHashes`: 클라이언트 읽기·쓰기 금지
- `classroomLive`: 같은 학급 읽기, 쓰기 Functions 전용
- `hints`: 학생 본인 또는 같은 학급 교사 읽기, 쓰기 Functions 전용

## 6. 완료 기준

- [x] 기존 학생·교사 흐름이 그대로 동작
- [x] 수업 후 하니의 노트북과 개념 지도가 쌓임
- [x] 새 기기에서 이어하기 코드로 같은 학생 기록 복구
- [x] 프로젝터 모드에서 교사가 하니와 대화
- [x] 교사 힌트가 학생 화면에 표시
- [x] 전체 일시정지 중 학생 입력이 막히고 재개됨
- [x] 사전·사후·지연 평가 데이터가 교사 대시보드에 집계됨
- [x] `npm test`, `npm run build:prod`, Functions typecheck, 보안 규칙 테스트 통과
- [x] `UPDATELOG`, `CHANGELOG`, `README` 갱신
