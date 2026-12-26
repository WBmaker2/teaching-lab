# 운영·파일럿 체크리스트

> 2026-11-29 기준. 12/02 30명 파일럿 전에 아래 순서대로 확인한다.

## 1. 배포 전 확인

- [ ] `npm test` 통과
- [ ] `npm run build:prod` 통과
- [ ] `cd functions && npm run typecheck` 통과
- [ ] `firestore.rules`, `firestore.indexes.json` 함께 배포
- [ ] `VITE_FIREBASE_PROJECT_ID`가 prod인지 확인
- [ ] Functions Secret `AI_KEY_ENCRYPTION_KEY` 존재 (dev·prod 서로 다른 값)
- [ ] `AI_MOCK`이 prod에 설정되어 있지 않음
- [ ] Firebase Authentication에서 Google 로그인 제공자 사용 안 함 확인
- [ ] 배포 후 교사 설정 → **내 Gemini API 키 연결** → **연결 테스트**에서 정상 확인

## 2. 30명 파일럿 현장

### 시작 전
- [ ] 30대 기기에서 `https://teaching-lab-wbmaker2.web.app` 접속
- [ ] 학교 네트워크에서 Firebase/Functions/Google 도메인 차단 여부 확인
- [ ] 학급 코드·QR 출력
- [ ] 종이 설명 카드(대체 활동) 준비
- [ ] 교사 기기에서 대시보드와 세션 리포트 미리 열기
- [ ] 교사 Gemini 키 연결·연결 테스트 1회 실행
- [ ] 공개 시나리오는 파일럿 중 수정하지 않음

### 수업 중
- [ ] 5명씩 2~3분 간격으로 입장
- [ ] 교사 대시보드에서 진행 중/완료, 턴 수, 잠정 결과 배지 확인
- [ ] 오류 발생 시 화면의 요청 번호 기록
- [ ] AI 폴백·잠정 결과 세션은 수업 후 교사가 확인·승인

### 수업 후
- [ ] CSV로 세션 기록 백업
- [ ] 교사 설정 → AI 사용량·예상 원가 확인
- [ ] 잠정 결과 세션의 루브릭 확인·승인
- [ ] 학생 소감 3~5명 수집
- [ ] `docs/UPDATELOG.md`에 결과 기록

## 3. 장애 대응·롤백

| 상황 | 대응 |
|---|---|
| AI 응답 지연 | 웜업 1회, 잠시 후 재시도. 계속되면 종이 활동으로 전환 |
| AI 폴백 발생 | 수업은 계속 진행. 학생 리포트에 ‘잠정 결과’ 배너 표시. 교사가 확인·승인 |
| Functions 401 | App Check 토큰 문제. 새로고침 후 재시도. 지속되면 Hosting 이전 릴리스로 롤백 |
| 배포 오류 | Firebase Hosting 이전 릴리스로 롤백, Functions는 직전 정상 버전 재배포 |
| Gemini 키 오류 | 교사 설정에서 키 재확인·재연결. 학생에게는 선생님께 알리라고 안내 |
| Gemini 할당량 초과(429) | 잠시 후 재시도. 계속되면 Google AI Studio 사용량·결제 확인 |

## 4. App Check를 Firestore·Storage까지 확장

App Check는 현재 Functions에 강제되어 있다. **2026-11-29 prod Cloud Firestore는 강제 적용(`적용됨`) 상태를 확인했고, 교사 대시보드·학생 입장·수업 시작·1턴 설명 스모크 테스트를 통과했다.** Storage는 아직 사용하지 않으므로 필요할 때 적용한다. Firestore/Storage까지 강제하려면 Firebase Console에서 웹 앱의 App Check 등록과 reCAPTCHA Enterprise 키를 확인한 뒤:

1. Firebase Console → App Check → APIs → **Cloud Firestore** → 강제 사용 설정
2. **Cloud Storage** → 강제 사용 설정 (Storage를 쓰는 경우)
3. 배포된 사이트에서 학생 입장·교사 로그인·수업 시작을 다시 확인
4. 문제가 생기면 dev만 먼저 적용하고 prod는 파일럿 후 적용

> Firestore SDK는 앱에서 App Check가 초기화되어 있으면 토큰을 자동 첨부한다. 강제 설정은 콘솔에서만 가능하다.

## 5. 오류 모니터링·알림

클라이언트 오류는 `logClientError` callable을 통해 `clientErrors` 컬렉션에 쌓인다. Functions 오류는 Cloud Logging에 남는다.

권장 알림:
- Cloud Functions 오류율 5분간 5% 초과
- `teachingReply` p95 15초 초과
- `teachingFinish` p95 90초 초과
- `ai_fallback` 플래그 세션 비율 10% 초과
- `AI_KEY_INVALID` 오류 비율 5분간 5% 초과

Cloud Console → Monitoring → Alerting에서 위 조건으로 정책을 만들거나, 운영 담당자가 매일 로그를 확인한다.

## 6. 데이터 보존

- `TRANSCRIPT_RETENTION_DAYS`: prod 30, dev 7
- `aiUsageEvents`, `clientErrors`는 `expiresAt` 필드를 두었다. Firestore TTL 정책을 `expiresAt`에 설정하면 자동 삭제된다.
- 학생은 `/privacy`에서 자기 기록·프로필·익명 계정을 즉시 삭제할 수 있다.
- 교사 계정 삭제 요청은 `dataDeletionRequests`에 접수된다.

## 7. 파일럿 후 회고 질문

1. 30명 중 몇 명이 4턴 이상 설명하고 리포트까지 도달했는가?
2. AI 폴백·잠정 결과는 몇 건이었고, 교사가 승인하는 데 얼마나 걸렸는가?
3. 교사가 대시보드에서 “도움이 필요한 학생”을 실제로 찾아 개입했는가?
4. 학생이 자기 성찰·전이·복습에 답한 비율은?
5. 다음 주에 다시 쓰고 싶은 이유는 무엇인가?
