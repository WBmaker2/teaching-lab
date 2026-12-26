import { httpsCallable } from 'firebase/functions';
import { ensureAppCheckToken, functions } from './firebase';
import { toAppError } from './errors';
import type {
  JoinClassRequest,
  JoinClassResponse,
  RejoinCodeRequest,
  RejoinCodeResponse,
  ProjectorStartRequest,
  ProjectorStartResponse,
  ProjectorEndRequest,
  ProjectorEndResponse,
  TeacherSignInResponse,
  TeacherKeySignInRequest,
  TeachingFinishRequest,
  TeachingFinishResponse,
  TeachingReplyRequest,
  TeachingReplyResponse,
  TeachingRetryRequest,
  TeachingRetryResponse,
  TeachingStartRequest,
  TeachingStartResponse,
} from '../../shared/contracts/classroom';
import type {
  ClassroomCreateRequest,
  ClassroomCreateResponse,
  DeleteSessionRequest,
  DeleteSessionResponse,
  ScenarioSaveRequest,
  ScenarioSaveResponse,
  ScenarioDraftRequest,
  ScenarioDraftResponse,
  ScenarioQuizDraftRequest,
  ScenarioQuizDraftResponse,
  ScenarioDuplicateRequest,
  ScenarioDuplicateResponse,
  ScenarioArchiveRequest,
  ScenarioArchiveResponse,
  ScenarioShareCreateRequest,
  ScenarioShareCreateResponse,
  ScenarioShareImportRequest,
  ScenarioShareImportResponse,
  LessonTemplateCopyRequest,
  LessonTemplateCopyResponse,
  TeacherReviewSaveRequest,
  TeacherReviewSaveResponse,
  StudentReflectionSaveRequest,
  StudentReflectionSaveResponse,
  StudentAnswersSaveRequest,
  StudentAnswersSaveResponse,
  ClassPauseRequest,
  ClassPauseResponse,
  StudentHintSendRequest,
  StudentHintSendResponse,
  TransferAnswerSaveRequest,
  TransferAnswerSaveResponse,
  RetentionAnswerSaveRequest,
  RetentionAnswerSaveResponse,
  UsageSummaryRequest,
  UsageSummaryResponse,
  AiHealthResponse,
  AiKeyStatusResponse,
  AiKeySaveRequest,
  AiKeyCheckRequest,
  AiKeyCheckResponse,
  ClientErrorReportRequest,
  ClientErrorReportResponse,
  DataDeletionRequest,
  DataDeletionResponse,
  PreviewCreateRequest,
  PreviewCreateResponse,
  TeacherNoteSaveRequest,
  TeacherNoteSaveResponse,
} from '../../shared/contracts/teacher';
import type {
  FactoryCreateBankRequest,
  FactoryCreateBankResponse,
  FactoryExtractRequest,
  FactoryExtractResponse,
  FactoryGenerateRequest,
  FactoryGenerateResponse,
  FactoryQualityRequest,
  FactoryQualityResponse,
  FactoryReviewRequest,
  FactoryReviewResponse,
  FactoryToScenarioRequest,
  FactoryToScenarioResponse,
} from '../../shared/contracts/factory';

async function call<Request, Response>(name: string, data: Request, timeout: number): Promise<Response> {
  await ensureAppCheckToken();
  try {
    const fn = httpsCallable<Request, Response>(functions, name, { timeout });
    const result = await fn(data);
    return result.data;
  } catch (error) {
    throw toAppError(error);
  }
}

export const api = {
  joinClass: (data: JoinClassRequest) =>
    call<JoinClassRequest, JoinClassResponse>('joinClass', data, 20_000),
  rejoinWithCode: (data: RejoinCodeRequest) =>
    call<RejoinCodeRequest, RejoinCodeResponse>('rejoinWithCode', data, 20_000),
  projectorStart: (data: ProjectorStartRequest) =>
    call<ProjectorStartRequest, ProjectorStartResponse>('projectorStart', data, 20_000),
  projectorEnd: (data: ProjectorEndRequest) =>
    call<ProjectorEndRequest, ProjectorEndResponse>('projectorEnd', data, 30_000),
  setClassPause: (data: ClassPauseRequest) =>
    call<ClassPauseRequest, ClassPauseResponse>('setClassPause', data, 15_000),
  sendStudentHint: (data: StudentHintSendRequest) =>
    call<StudentHintSendRequest, StudentHintSendResponse>('sendStudentHint', data, 15_000),
  teacherKeySignIn: (data: TeacherKeySignInRequest) =>
    call<TeacherKeySignInRequest, TeacherSignInResponse>('teacherKeySignIn', data, 30_000),
  teachingStart: (data: TeachingStartRequest) =>
    call<TeachingStartRequest, TeachingStartResponse>('teachingStart', data, 30_000),
  teachingReply: (data: TeachingReplyRequest) =>
    call<TeachingReplyRequest, TeachingReplyResponse>('teachingReply', data, 90_000),
  teachingFinish: (data: TeachingFinishRequest) =>
    call<TeachingFinishRequest, TeachingFinishResponse>('teachingFinish', data, 240_000),
  teachingRetry: (data: TeachingRetryRequest) =>
    call<TeachingRetryRequest, TeachingRetryResponse>('teachingRetry', data, 30_000),
  classroomCreate: (data: ClassroomCreateRequest) =>
    call<ClassroomCreateRequest, ClassroomCreateResponse>('classroomCreate', data, 20_000),
  scenarioSave: (data: ScenarioSaveRequest) =>
    call<ScenarioSaveRequest, ScenarioSaveResponse>('scenarioSave', data, 20_000),
  scenarioDuplicate: (data: ScenarioDuplicateRequest) =>
    call<ScenarioDuplicateRequest, ScenarioDuplicateResponse>('scenarioDuplicate', data, 20_000),
  scenarioArchive: (data: ScenarioArchiveRequest) =>
    call<ScenarioArchiveRequest, ScenarioArchiveResponse>('scenarioArchive', data, 20_000),
  scenarioShareCreate: (data: ScenarioShareCreateRequest) =>
    call<ScenarioShareCreateRequest, ScenarioShareCreateResponse>('scenarioShareCreate', data, 20_000),
  scenarioShareImport: (data: ScenarioShareImportRequest) =>
    call<ScenarioShareImportRequest, ScenarioShareImportResponse>('scenarioShareImport', data, 20_000),
  lessonTemplateCopy: (data: LessonTemplateCopyRequest) =>
    call<LessonTemplateCopyRequest, LessonTemplateCopyResponse>('lessonTemplateCopy', data, 20_000),
  teacherReviewSave: (data: TeacherReviewSaveRequest) =>
    call<TeacherReviewSaveRequest, TeacherReviewSaveResponse>('teacherReviewSave', data, 20_000),
  saveStudentReflection: (data: StudentReflectionSaveRequest) =>
    call<StudentReflectionSaveRequest, StudentReflectionSaveResponse>('saveStudentReflection', data, 15_000),
  saveStudentAnswers: (data: StudentAnswersSaveRequest) =>
    call<StudentAnswersSaveRequest, StudentAnswersSaveResponse>('saveStudentAnswers', data, 20_000),
  saveTransferAnswer: (data: TransferAnswerSaveRequest) =>
    call<TransferAnswerSaveRequest, TransferAnswerSaveResponse>('saveTransferAnswer', data, 15_000),
  saveRetentionAnswer: (data: RetentionAnswerSaveRequest) =>
    call<RetentionAnswerSaveRequest, RetentionAnswerSaveResponse>('saveRetentionAnswer', data, 15_000),
  teacherUsageSummary: (data: UsageSummaryRequest = {}) =>
    call<UsageSummaryRequest, UsageSummaryResponse>('teacherUsageSummary', data, 20_000),
  aiHealthCheck: () =>
    call<Record<string, never>, AiHealthResponse>('aiHealthCheck', {}, 35_000),
  aiKeyStatus: () =>
    call<Record<string, never>, AiKeyStatusResponse>('aiKeyStatus', {}, 15_000),
  aiKeySave: (data: AiKeySaveRequest) =>
    call<AiKeySaveRequest, AiKeyStatusResponse>('aiKeySave', data, 30_000),
  aiKeyCheck: (data: AiKeyCheckRequest) =>
    call<AiKeyCheckRequest, AiKeyCheckResponse>('aiKeyCheck', data, 30_000),
  aiKeyRemove: () =>
    call<Record<string, never>, AiKeyStatusResponse>('aiKeyRemove', {}, 15_000),
  logClientError: (data: ClientErrorReportRequest) =>
    call<ClientErrorReportRequest, ClientErrorReportResponse>('logClientError', data, 10_000),
  requestDataDeletion: (data: DataDeletionRequest = {}) =>
    call<DataDeletionRequest, DataDeletionResponse>('requestDataDeletion', data, 130_000),
  scenarioDraft: (data: ScenarioDraftRequest) =>
    call<ScenarioDraftRequest, ScenarioDraftResponse>('scenarioDraft', data, 90_000),
  scenarioQuizDraft: (data: ScenarioQuizDraftRequest) =>
    call<ScenarioQuizDraftRequest, ScenarioQuizDraftResponse>('scenarioQuizDraft', data, 90_000),
  previewCreate: (data: PreviewCreateRequest) =>
    call<PreviewCreateRequest, PreviewCreateResponse>('previewCreate', data, 20_000),
  saveTeacherNote: (data: TeacherNoteSaveRequest) =>
    call<TeacherNoteSaveRequest, TeacherNoteSaveResponse>('saveTeacherNote', data, 15_000),
  deleteSession: (data: DeleteSessionRequest) =>
    call<DeleteSessionRequest, DeleteSessionResponse>('deleteSession', data, 20_000),
  factoryCreateBank: (data: FactoryCreateBankRequest) =>
    call<FactoryCreateBankRequest, FactoryCreateBankResponse>('factoryCreateBank', data, 20_000),
  factoryExtract: (data: FactoryExtractRequest) =>
    call<FactoryExtractRequest, FactoryExtractResponse>('factoryExtract', data, 120_000),
  factoryGenerate: (data: FactoryGenerateRequest) =>
    call<FactoryGenerateRequest, FactoryGenerateResponse>('factoryGenerate', data, 180_000),
  factoryQuality: (data: FactoryQualityRequest) =>
    call<FactoryQualityRequest, FactoryQualityResponse>('factoryQuality', data, 120_000),
  factoryReview: (data: FactoryReviewRequest) =>
    call<FactoryReviewRequest, FactoryReviewResponse>('factoryReview', data, 20_000),
  factoryToScenario: (data: FactoryToScenarioRequest) =>
    call<FactoryToScenarioRequest, FactoryToScenarioResponse>('factoryToScenario', data, 20_000),
};
