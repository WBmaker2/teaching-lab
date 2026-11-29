import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { db } from '../shared/firebase';
import { requireStudent, requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import type {
  RetentionAnswerSaveRequest,
  RetentionAnswerSaveResponse,
  StudentAnswersSaveRequest,
  StudentAnswersSaveResponse,
  StudentReflectionSaveRequest,
  StudentReflectionSaveResponse,
  TeacherReviewSaveRequest,
  TeacherReviewSaveResponse,
  TransferAnswerSaveRequest,
  TransferAnswerSaveResponse,
} from '../../../shared/contracts/teacher';
import type {
  ConceptMastery,
  NotebookEntry,
  TeachingEvaluation,
  TeachingReport,
  TeachingScenario,
  TeachingSession,
} from '../../../shared/contracts/teaching';
import { clampScore, conceptScoreOf, gradeQuizAnswer, quizScoreOf, understandingAfterOf } from '../../../shared/scoring';

const sessionInput = z.object({ sessionId: z.string().trim().min(1).max(128) });

async function loadSession(sessionId: string): Promise<TeachingSession> {
  const snap = await db.doc(`teachingSessions/${sessionId}`).get();
  if (!snap.exists) throw appError('INVALID_INPUT', '수업을 찾을 수 없어요.');
  return { ...(snap.data() as Omit<TeachingSession, 'id'>), id: snap.id };
}

function agreementOf(evaluation: TeachingEvaluation | undefined, levels: Record<string, 0 | 1 | 2>): number {
  if (!evaluation || evaluation.concepts.length === 0) return 0;
  const same = evaluation.concepts.filter((concept) => levels[concept.id] === concept.level).length;
  return Math.round((same / evaluation.concepts.length) * 100);
}

function masteryKey(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** 수업이 끝난 뒤 하니의 노트북과 개념 지도를 갱신한다. */
export async function updateStudentNotebook(args: {
  uid: string;
  classroomId: string;
  sessionId: string;
  scenario: TeachingScenario;
  report: TeachingReport;
  evaluation?: TeachingEvaluation;
}): Promise<void> {
  const ref = db.doc(`studentNotebooks/${args.uid}`);
  const snap = await ref.get();
  const current = snap.data() ?? {};
  const currentEntries = Array.isArray(current.entries) ? (current.entries as NotebookEntry[]) : [];
  const entry: NotebookEntry = {
    sessionId: args.sessionId,
    scenarioId: args.scenario.id,
    title: args.scenario.title,
    understood: args.report.strengths[0] ?? '',
    stillLearning: args.report.gaps[0]?.label ?? '',
    haniNote: args.report.haniNote,
    createdAt: new Date().toISOString(),
  };
  const entries = [...currentEntries, entry].slice(-20);

  const mastery: Record<string, ConceptMastery> = {
    ...((current.conceptMastery as Record<string, ConceptMastery> | undefined) ?? {}),
  };
  for (const concept of args.evaluation?.concepts ?? []) {
    const key = masteryKey(concept.label);
    const previous = mastery[key];
    mastery[key] = {
      label: concept.label,
      levelSum: (previous?.levelSum ?? 0) + concept.level,
      count: (previous?.count ?? 0) + 1,
      lastLevel: concept.level,
      lastSeen: new Date().toISOString(),
      scenarioTitle: args.scenario.title,
    };
  }

  await ref.set(
    {
      classroomId: args.classroomId,
      studentUid: args.uid,
      entries,
      conceptMastery: mastery,
      updatedAt: new Date(),
    },
    { merge: true },
  );
}

export const teacherReviewSave = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<TeacherReviewSaveResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(
        sessionInput.extend({
          conceptLevels: z.record(z.string(), z.union([z.literal(0), z.literal(1), z.literal(2)])),
          clarityScore: z.number().int().min(0).max(100).optional(),
          comment: z.string().trim().max(1000).nullable().optional(),
          approve: z.boolean(),
        }),
        request.data,
      ) as TeacherReviewSaveRequest;
      const session = await loadSession(input.sessionId);
      if (session.classroomId !== profile.classroomId) throw appError('FORBIDDEN', undefined, requestId);
      if (session.status !== 'report') throw appError('SESSION_CLOSED', '결과가 나온 뒤에 확인할 수 있어요.', requestId);

      const evaluation = session.evaluation;
      if (evaluation) {
        const validIds = new Set(evaluation.concepts.map((concept) => concept.id));
        const unknown = Object.keys(input.conceptLevels).filter((id) => !validIds.has(id));
        if (unknown.length > 0) throw appError('INVALID_INPUT', '평가 항목을 다시 확인해 주세요.', requestId);
      }
      const aiAgreement = agreementOf(evaluation, input.conceptLevels);
      const adjusted = (() => {
        if (!session.report || !evaluation) return null;
        const concepts = evaluation.concepts.map((concept) => ({
          ...concept,
          level: input.conceptLevels[concept.id] ?? concept.level,
        }));
        const conceptScore = conceptScoreOf(concepts);
        const clarityScore = clampScore(input.clarityScore ?? session.report.clarityScore);
        const quizScore = session.report.quizScore ?? quizScoreOf(session.quiz ?? []);
        const after = understandingAfterOf(conceptScore, quizScore, clarityScore);
        return {
          report: {
            ...session.report,
            conceptScore,
            clarityScore,
            understandingAfter: after,
          },
          understanding: {
            ...(session.understanding ?? {}),
            before: session.report.understandingBefore,
            after,
            delta: after - session.report.understandingBefore,
            conceptScore,
            quizScore,
            clarityScore,
          },
        };
      })();

      await db.doc(`teachingSessions/${session.id}`).update({
        teacherReview: {
          approved: input.approve,
          reviewedAt: new Date().toISOString(),
          reviewerUid: profile.uid,
          ...(input.comment ? { comment: input.comment } : {}),
          conceptLevels: input.conceptLevels,
          ...(input.clarityScore !== undefined ? { clarityScore: input.clarityScore } : {}),
          aiAgreement,
        },
        ...(input.approve ? { provisional: false } : {}),
        ...(adjusted
          ? {
              report: { ...adjusted.report, ...(input.approve ? { provisional: false } : {}) },
              understanding: adjusted.understanding,
            }
          : input.approve && session.report
            ? { report: { ...session.report, provisional: false } }
            : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'teacherReviewSave',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: session.id, approved: input.approve, aiAgreement },
      });
      return {
        approved: input.approve,
        aiAgreement,
        ...(adjusted
          ? {
              conceptScore: adjusted.report.conceptScore,
              clarityScore: adjusted.report.clarityScore,
              understandingAfter: adjusted.report.understandingAfter,
            }
          : {}),
      };
    } catch (error) {
      failCallable(error, { fn: 'teacherReviewSave', requestId, uid, startedAt });
    }
  },
);

export const saveStudentReflection = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<StudentReflectionSaveResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireStudent(uid);
      const input = parseInput(
        sessionInput.extend({ text: z.string().trim().max(500) }),
        request.data,
      ) as StudentReflectionSaveRequest;
      const session = await loadSession(input.sessionId);
      if (session.studentUid !== profile.uid) throw appError('FORBIDDEN', undefined, requestId);
      if (session.status !== 'report') throw appError('SESSION_CLOSED', undefined, requestId);
      await db.doc(`teachingSessions/${session.id}`).update({
        reflection: { text: input.text, submittedAt: new Date().toISOString() },
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { saved: true };
    } catch (error) {
      failCallable(error, { fn: 'saveStudentReflection', requestId, uid, startedAt });
    }
  },
);

export const saveTransferAnswer = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<TransferAnswerSaveResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireStudent(uid);
      const input = parseInput(
        sessionInput.extend({ text: z.string().trim().max(1000) }),
        request.data,
      ) as TransferAnswerSaveRequest;
      const session = await loadSession(input.sessionId);
      if (session.studentUid !== profile.uid) throw appError('FORBIDDEN', undefined, requestId);
      await db.doc(`teachingSessions/${session.id}`).update({
        transferAnswer: input.text,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { saved: true };
    } catch (error) {
      failCallable(error, { fn: 'saveTransferAnswer', requestId, uid, startedAt });
    }
  },
);

export const saveStudentAnswers = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<StudentAnswersSaveResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireStudent(uid);
      const input = parseInput(
        sessionInput.extend({
          answers: z
            .array(
              z.object({
                questionId: z.string().trim().min(1).max(40),
                answer: z.string().trim().max(500),
              }),
            )
            .min(1)
            .max(5),
        }),
        request.data,
      ) as StudentAnswersSaveRequest;
      const session = await loadSession(input.sessionId);
      if (session.studentUid !== profile.uid) throw appError('FORBIDDEN', undefined, requestId);
      if (session.status !== 'report') {
        throw appError('SESSION_CLOSED', '수업이 끝난 뒤에 도전 문제를 풀 수 있어요.', requestId);
      }

      const questions = session.scenarioSnapshot?.studentQuestions ?? [];
      if (questions.length === 0) {
        throw appError('INVALID_INPUT', '이 수업에는 도전 문제가 없어요.', requestId);
      }

      const questionById = new Map(questions.map((question) => [question.id, question]));
      const answerById = new Map(input.answers.map((item) => [item.questionId, item.answer]));
      if (answerById.size !== input.answers.length) {
        throw appError('INVALID_INPUT', '같은 문제에 답이 두 번 들어 있어요.', requestId);
      }
      const unknown = [...answerById.keys()].filter((id) => !questionById.has(id));
      if (unknown.length > 0) {
        throw appError('INVALID_INPUT', '도전 문제를 다시 확인해 주세요.', requestId);
      }
      if (answerById.size !== questions.length) {
        throw appError('INVALID_INPUT', '모든 도전 문제에 답해 주세요.', requestId);
      }

      const graded = questions.map((question) => {
        const answer = (answerById.get(question.id) ?? '').trim();
        return {
          questionId: question.id,
          answer,
          correct: gradeQuizAnswer(question, answer),
        };
      });

      await db.doc(`teachingSessions/${session.id}`).update({
        studentAnswers: graded,
        updatedAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'saveStudentAnswers',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: session.id, questions: graded.length, correct: graded.filter((item) => item.correct).length },
      });

      return {
        saved: true,
        results: graded.map((item) => ({ questionId: item.questionId, correct: item.correct })),
      };
    } catch (error) {
      failCallable(error, { fn: 'saveStudentAnswers', requestId, uid, startedAt });
    }
  },
);

export const saveRetentionAnswer = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<RetentionAnswerSaveResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireStudent(uid);
      const input = parseInput(
        sessionInput.extend({ text: z.string().trim().max(1000) }),
        request.data,
      ) as RetentionAnswerSaveRequest;
      const session = await loadSession(input.sessionId);
      if (session.studentUid !== profile.uid) throw appError('FORBIDDEN', undefined, requestId);
      const retentionQuestion = session.scenarioSnapshot?.transferQuestion ?? null;
      await db.doc(`teachingSessions/${session.id}`).update({
        retentionAnswer: input.text,
        ...(retentionQuestion ? { retentionCorrect: gradeQuizAnswer(retentionQuestion, input.text) } : {}),
        retentionCompletedAt: new Date().toISOString(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { saved: true };
    } catch (error) {
      failCallable(error, { fn: 'saveRetentionAnswer', requestId, uid, startedAt });
    }
  },
);
