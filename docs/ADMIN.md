# 마스터 관리자·선생님 계정 관리

## 현재 마스터

- `ketarou85@gmail.com`
- `functions/.env.teaching-lab-wbmaker2`, `functions/.env.teaching-lab-wbmaker2-dev`의 `ADMIN_EMAILS`에 등록되어 있습니다.
- 마스터로 로그인하면 상단 메뉴에 **관리**가 나타나고, 로그인 직후 `/teacher/admin`으로 이동합니다.

## 관리자 페이지에서 할 수 있는 일

| 동작 | 결과 |
|---|---|
| 선생님 추가 | `teacherAllowlist/{email}`을 `active: true`로 저장합니다. 그 이메일로 Google 로그인하면 선생님 대시보드가 열립니다. |
| 사용 중지 | `active: false`로 바꾸고 연결된 `users` 프로필도 `active: false`로 표시합니다. 다음 요청부터 선생님 기능이 막힙니다. |
| 다시 허용 | `active: true`로 되돌립니다. 기존 학급·수업 기록은 그대로 이어집니다. |
| 삭제 | 허용 목록 문서를 지우고 연결된 프로필을 `active: false`로 표시합니다. 다시 추가하면 같은 기록으로 이어갈 수 있습니다. |

- 삭제해도 학급·학생·수업 기록은 지우지 않습니다.
- 마스터 본인과 `ADMIN_EMAILS`에 등록된 관리자 계정은 이 화면에서 중지·삭제할 수 없습니다.
- 모든 동작은 서버에서 `ADMIN_EMAILS`를 다시 확인합니다.

## 서버 보호 방식

1. `teacherSignIn`은 `ADMIN_EMAILS`에 있으면 `role: 'admin'`, 아니면 `teacherAllowlist`가 `active: true`일 때만 `role: 'teacher'`로 로그인시킵니다.
2. `requireAdmin`은 `users` 프로필의 역할과 `ADMIN_EMAILS`를 모두 확인합니다.
3. `requireTeacher`는 선생님 호출마다 `teacherAllowlist`의 `active`를 확인합니다. 그래서 관리자가 중지·삭제하면 다음 요청부터 바로 막힙니다.

## 마스터를 바꾸거나 추가하려면

1. `functions/.env.teaching-lab-wbmaker2`와 `functions/.env.teaching-lab-wbmaker2-dev`의 `ADMIN_EMAILS`를 고칩니다. 쉼표로 여러 명을 둘 수 있습니다.
2. Functions를 배포합니다.
   ```bash
   npm run deploy:dev
   npm run deploy:prod
   ```
3. 대상 계정으로 한 번 로그인하면 `teacherSignIn`이 `role: 'admin'`으로 프로필을 갱신합니다.
   - 이미 로그인되어 있다면 로그아웃 후 다시 로그인하거나, 해당 `users/{uid}` 문서의 `role`을 `admin`으로 바꿉니다.

## 확인 체크리스트

- [ ] 마스터로 로그인 → `/teacher/admin`이 열린다.
- [ ] 선생님 이메일을 추가하면 목록에 `사용 중`으로 표시된다.
- [ ] 사용 중지 후 그 선생님 계정으로 선생님 기능 호출이 `NOT_ALLOWLISTED`로 막힌다.
- [ ] 다시 허용하면 기존 학급 기록이 그대로 보인다.
- [ ] 삭제한 계정은 목록에서 사라지고, 다시 추가할 수 있다.
- [ ] 마스터 본인 계정에는 중지·삭제 버튼이 없다.
