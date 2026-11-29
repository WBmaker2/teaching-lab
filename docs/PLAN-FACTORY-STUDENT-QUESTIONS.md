# 문제 제작소 → 학생 도전 문제 · 교과서 파일 입력 개선 계획

작성일: 2026-11-29
대상 화면: 문제 제작소(`/teacher/factory`), 문제 은행 편집(`/teacher/factory/:bankId`), 시나리오 빌더, 학생 리포트, 교사 세션 리포트

## 1. 배경

- 문제 제작소에서 만든 문항은 지금까지 **하니의 쪽지시험**으로만 보내졌다.
  - 수업 중 학생이 설명하면, 하니가 그 설명을 근거로 문항을 푼다.
  - 따라서 "문제 제작소에서 만든 문제를 누가 푸는가"가 화면 어디에도 드러나지 않아 혼동이 생긴다.
- 교사가 만든 문항은 **학생이 직접 풀 수 있어야** 한다는 요구가 확인되었다.
- 교과서 사진 입력은 파일 선택만 가능해, 캡처·드래그·PDF를 쓰는 실제 수업 준비 흐름과 맞지 않는다.

## 2. 목표

1. 문제 제작소에서 승인한 문항을 **학생이 직접 푸는 도전 문제**로 시나리오에 보낼 수 있게 한다.
2. 하니의 쪽지시험과 학생 도전 문제를 **역할·저장 위치·화면에서 분리**한다.
3. 교과서 자료를 **드래그 앤 드롭**, **Ctrl+V 붙여넣기**, **PDF**로도 입력할 수 있게 한다.
4. 기존 수업 흐름(하니 쪽지시험·이해도 계산)은 바꾸지 않는다.

## 3. 결정 사항

| 결정 | 내용 |
|---|---|
| 학생 문항 저장 위치 | `teachingScenarios.studentQuestions` (최대 3문항, `CheckQuestion[]`) |
| 학생 답안 저장 위치 | `teachingSessions.studentAnswers` (`{ questionId, answer, correct }[]`) |
| 하니 쪽지시험 | 기존 `checkQuestions` 그대로. 공개 시 3문항 필요 규칙 유지 |
| 문제 제작소 전송 | 대상 선택: **학생 도전 문제(기본)** / 하니 쪽지시험 |
| 학생 도전 문제 채점 | 서버가 `gradeQuizAnswer()`로 채점. AI 호출 없음 |
| 이해도 점수 | 학생 도전 문제는 이해도(45·35·20)에 넣지 않고 별도 결과로 표시 |
| 기존 전이 문항 | `transferQuestion`은 그대로 유지. 학생 도전 문제와 별도 영역으로 표시 |
| PDF 처리 | 클라이언트에서 최대 5쪽을 이미지로 렌더링한 뒤 기존 `factoryExtract`(비전)로 쪽별 추출 |
| 파일 저장 | 기존 원칙과 동일. 원본 파일은 저장하지 않고 추출한 지문만 저장 |

### 문제 제작소에서 학생 문항만 보냈을 때

- 새 시나리오는 `checkQuestions`가 비어 있는 초안으로 만들어진다.
- 시나리오 빌더 3단계로 바로 이동하고, "하니 쪽지시험 3문항을 AI로 만들어 주세요" 안내를 보여 준다.
- 공개 규칙(3문항)은 그대로라서, 교사가 3단계에서 문제를 만들기 전에는 공개할 수 없다.
- 이는 "학생 문제"와 "하니 문제"를 섞지 않기 위한 의도된 마찰이다.

## 4. 데이터 구조

```ts
// shared/contracts/teaching.ts
interface TeachingScenario {
  // 기존
  checkQuestions: CheckQuestion[];       // 하니가 푸는 쪽지시험
  transferQuestion?: CheckQuestion | null; // 기존 서술형 전이 문항
  // 추가
  studentQuestions?: CheckQuestion[];    // 학생이 직접 푸는 도전 문제 (0~3)
}

interface StudentChallengeAnswer {
  questionId: string;
  answer: string;
  correct: boolean;
}

interface TeachingSession {
  // 추가
  studentAnswers?: StudentChallengeAnswer[];
}
```

- 학생 문항 ID는 `s1`, `s2`, `s3`으로 만들어 `q*`(하니 쪽지시험), `t1`(전이 문항)과 충돌하지 않게 한다.
- `sourceQuestionId`에 문제 은행 원본 문항 ID를 남긴다.

## 5. 서버 변경

| 파일 | 변경 |
|---|---|
| `functions/src/teaching/scenario.ts` | `studentQuestions` 검증·저장, ID 중복 검사에 `s:` 추가 |
| `functions/src/factory/toScenario.ts` | `target: 'student' \| 'hani'` 추가. `student`면 `studentQuestions`로 매핑 |
| `functions/src/teaching/learningEvidence.ts` | `saveStudentAnswers` 추가: 본인 세션·report 상태 확인, 서버 채점, 저장 |
| `functions/src/index.ts` | 새 callable export |
| `functions/src/teaching/scenarioActions.ts` | 복제·공유 가져오기·템플릿 복사 시 `studentQuestions`도 복제(ID 재발급) |
| `shared/contracts/teacher.ts` | `ScenarioSaveRequest.studentQuestions`, `StudentAnswersSaveRequest/Response` 추가 |
| `shared/contracts/factory.ts` | `FactoryToScenarioRequest.target`, `sourceType: 'pdf'` 추가 |
| `src/lib/functions.ts` | `saveStudentAnswers` 호출 래퍼 추가 |

### `saveStudentAnswers` 처리 순서

1. 학생 로그인 확인
2. 세션 소유자 확인
3. `session.status === 'report'` 확인
4. 세션 스냅샷의 `studentQuestions`와 답안의 `questionId` 대조(모르는 ID 거부)
5. `gradeQuizAnswer()`로 문항별 채점
6. `studentAnswers`와 `updatedAt` 저장
7. `{ saved, results: [{ questionId, correct }] }` 반환

## 6. 화면 변경

### 문제 제작소 편집 화면

- 전송 버튼 위에 "이 문항은 누가 푸나요?" 선택 카드 추가
  - **학생이 직접 풀기 (기본)**: 수업 후 리포트에서 학생이 답한다.
  - **하니가 풀기**: 수업 중 하니의 쪽지시험으로 쓴다.
- 버튼 문구를 선택에 따라 바꾼다: `학생 도전 문제로 보내기 (n/3)` / `하니 쪽지시험으로 보내기 (n/3)`
- 학생을 선택해 보내면 `/teacher/scenarios/:id?step=3`으로 이동해 하니 쪽지시험 보충 안내를 보여 준다.

### 시나리오 빌더

- 3단계 상단: 학생 도전 문제가 있으면 "4단계에 저장됨 · 하니 쪽지시험은 따로 필요" 안내
- 4단계: `학생 도전 문제 (학생이 직접 풀어요)` 편집 영역 추가
  - 4지선다·O/X·단답형 편집, 최대 3개
  - 기존 문항 편집 UI를 `QuestionEditorCard` 컴포넌트로 분리해 재사용
- 4단계 미리보기 통계에 도전 문제 개수 표시

### 학생 리포트

- `학생 도전 문제` 카드 추가 (도전 문제가 있을 때만)
  - 문항별 선택지/입력, 제출 버튼(펄스), 제출 후 정답 여부·해설 표시
  - 이미 제출한 기록이 있으면 불러와 표시
  - "이해도에는 반영되지 않고, 선생님이 도전 결과를 따로 봅니다" 안내
- 기존 `transferQuestion` 카드는 `전이 문항 — 내 말로 답하기`로 이름을 명확히 한다.

### 교사 세션 리포트

- `학생 도전 문제 결과` 카드 추가: 학생 답, 정답 여부, 정답·해설
- CSV 내보내기에 도전 문제 행 추가

## 7. 교과서 파일 입력 개선

### 지원

- 이미지: JPG·PNG·WEBP를 포함한 브라우저가 읽을 수 있는 이미지, **한 번에 최대 5장**
- PDF: 1개, 최대 5쪽, 각 쪽을 1,600px JPEG로 렌더링한 뒤 기존 비전 추출 호출
- 입력 방법: 파일 선택, 드래그 앤 드롭, Ctrl+V(스크린샷) 붙여넣기
- 이미지와 PDF는 섞지 않는다. PDF를 넣으면 이미지 선택은 비워진다.

### 구현

- `pdfjs-dist` 추가. PDF를 볼 때만 동적 import해 초기 번들 무게를 줄인다.
- `src/lib/pdf.ts`
  - `inspectPdf(file)`: 쪽 수 + 1쪽 미리보기
  - `renderPdfPages(file, onProgress)`: 최대 5쪽을 `CompressedImage`로 변환
- `src/lib/image.ts`: 캔버스 → JPEG 인코딩 헬퍼를 공용으로 분리
- `FactoryHome.tsx`
  - 파일 검증(이미지/PDF, 20MB)
  - 드롭존(`.image-dropzone`)과 드래그 상태 스타일
  - 문서 레벨 `paste` 이벤트로 스크린샷 붙여넣기
  - PDF는 쪽별 추출 후 합치고, 20,000자 제한에 맞춰 자른다
  - 진행 표시: `2/5쪽 읽는 중`
- `functions/src/factory/create.ts`, `shared/contracts/factory.ts`: `sourceType`에 `'pdf'` 허용
- PDF 렌더링용 `cmaps`·`standard_fonts`를 `public/pdfjs/`로 복사하는 `scripts/copy-pdfjs-assets.mjs` 추가(`postinstall`)
  - 생성물은 `.gitignore`에 추가

## 8. 검증 계획

1. `npm run build` — TypeScript + Vite 빌드 통과
2. `npm test` — 기존 단위 테스트 + 새 채점 테스트 통과
3. `npm --prefix functions run build` — Functions 빌드 통과
4. 수동 확인
   - 문제 제작소에서 학생 도전 문제로 전송 → 4단계에 3문항 표시
   - 하니 쪽지시험 3문항 없이 공개 시도 → 기존 안내 유지
   - 학생 리포트에서 도전 문제 제출 → 정답/해설 표시, 새로고침 후 유지
   - 교사 리포트에서 학생 답·정답 여부 확인, CSV 확인
   - 이미지 드래그·스크린샷 붙여넣기·PDF 1쪽 입력
5. `docs/UPDATELOG.md`, `CHANGELOG.md` 기록

## 9. 위험과 대응

| 위험 | 대응 |
|---|---|
| PDF 렌더링 실패(암호·손상·폰트) | "화면을 캡처해 붙여넣어 달라"는 안내로 대체 |
| PDF 5쪽 초과 | 앞 5쪽만 읽고 "나머지는 직접 붙여넣어 달라" 안내 |
| AI 추출 비용 증가 | 쪽별 순차 호출, 최대 5쪽, 진행 표시 |
| 기존 시나리오 호환 | `studentQuestions`가 없는 문서는 빈 배열로 처리 |
| 학생 답안 재제출 | 서버에서 최신 답안으로 덮어쓰고 결과를 다시 계산 |
| 하니 쪽지시험 0문항 | 공개 차단 규칙 유지 + 3단계 안내와 AI 생성 버튼 안내 |

## 10. 작업 순서

1. 계약·서버(스키마, 채점 callable, 복제)
2. 시나리오 빌더(도전 문제 편집)
3. 문제 제작소(전송 대상 선택, 문구)
4. 학생 리포트·교사 리포트
5. 파일 입력(드래그·붙여넣기·PDF)
6. 테스트·빌드·문서 기록

## 11. 구현 결과 (2026-11-29)

- 위 1~6단계를 모두 반영했다. 버전은 `0.14.0`.
- `npm run build`, `npm test`(38개), `npm --prefix functions run build` 통과.
- 브라우저에서 한글 PDF 1쪽을 불러와 900px 미리보기와 1,600px JPEG 렌더링이 되는 것을 확인했다.
  - 렌더링된 미리보기에서 글자 픽셀(어두운 픽셀 3,164개)을 확인해 빈 페이지가 아님을 검증했다.
- PDF 보조 글꼴은 `npm install` 때 `public/pdfjs/`로 복사하며, 생성물은 `.gitignore`에 넣었다.
- 학생 도전 문제는 수업 이해도 계산에 넣지 않고 별도 결과로 표시한다.
- 학생 도전 문제만 보낸 시나리오는 하니 쪽지시험 3문항을 3단계에서 만들기 전까지 공개할 수 없다.

