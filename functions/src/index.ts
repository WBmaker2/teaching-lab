import './shared/projectSettings'; // 다른 모듈이 환경 변수를 읽기 전에 먼저 실행해야 한다
import { joinClass } from './classroom/join';
import { rejoinWithCode } from './classroom/rejoin';
import { teacherSignIn } from './classroom/teacher';
import { classroomCreate } from './classroom/create';
import {
  adminAddTeacher,
  adminListTeachers,
  adminRemoveTeacher,
  adminSetTeacherActive,
} from './admin/teachers';
import { teachingStart } from './teaching/start';
import { projectorEnd, projectorStart } from './teaching/projector';
import { sendStudentHint, setClassPause } from './teaching/orchestration';
import { teachingReply } from './teaching/reply';
import { teachingFinish } from './teaching/finish';
import { teachingRetry } from './teaching/retry';
import { scenarioSave } from './teaching/scenario';
import {
  lessonTemplateCopy,
  scenarioArchive,
  scenarioDuplicate,
  scenarioShareCreate,
  scenarioShareImport,
} from './teaching/scenarioActions';
import {
  saveRetentionAnswer,
  saveStudentAnswers,
  saveStudentReflection,
  saveTransferAnswer,
  teacherReviewSave,
} from './teaching/learningEvidence';
import { scenarioDraft } from './teaching/scenarioDraft';
import { scenarioQuizDraft } from './teaching/scenarioQuizDraft';
import { saveTeacherNote } from './teaching/teacherNote';
import { factoryCreateBank } from './factory/create';
import { factoryExtract } from './factory/extract';
import { factoryGenerate } from './factory/generate';
import { factoryQuality } from './factory/quality';
import { factoryReview } from './factory/review';
import { factoryToScenario } from './factory/toScenario';
import { deleteSession } from './teaching/delete';
import { previewCreate } from './teaching/preview';
import { cleanupOldSessions } from './maintenance/cleanup';
import { teacherUsageSummary } from './teacher/usage';
import { aiHealthCheck } from './teacher/aiHealth';
import { logClientError } from './shared/clientError';
import { requestDataDeletion } from './privacy/dataDeletion';

export {
  joinClass,
  rejoinWithCode,
  teacherSignIn,
  classroomCreate,
  adminListTeachers,
  adminAddTeacher,
  adminSetTeacherActive,
  adminRemoveTeacher,
  teachingStart,
  projectorStart,
  projectorEnd,
  setClassPause,
  sendStudentHint,
  teachingReply,
  teachingFinish,
  teachingRetry,
  scenarioSave,
  scenarioDuplicate,
  scenarioArchive,
  scenarioShareCreate,
  scenarioShareImport,
  lessonTemplateCopy,
  teacherReviewSave,
  saveStudentReflection,
  saveTransferAnswer,
  saveStudentAnswers,
  saveRetentionAnswer,
  scenarioDraft,
  scenarioQuizDraft,
  saveTeacherNote,
  factoryCreateBank,
  factoryExtract,
  factoryGenerate,
  factoryQuality,
  factoryReview,
  factoryToScenario,
  deleteSession,
  previewCreate,
  cleanupOldSessions,
  teacherUsageSummary,
  aiHealthCheck,
  logClientError,
  requestDataDeletion,
};
