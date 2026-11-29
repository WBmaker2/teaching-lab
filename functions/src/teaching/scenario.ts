import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { PROMPT_VERSION, SUBJECTS, type TeachingScenario } from '../../../shared/contracts/teaching';
import type { ScenarioSaveRequest, ScenarioSaveResponse } from '../../../shared/contracts/teacher';

const checkQuestionSchema = z
  .object({
    id: z.string().trim().min(1).max(40),
    kind: z.enum(['choice', 'ox', 'short']),
    text: z.string().trim().min(5).max(300),
    options: z.array(z.string().trim().max(80)).max(6),
    answerIndex: z.number().int().min(0).max(5).optional(),
    answerText: z.string().trim().max(80).nullable().optional(),
    acceptableAnswers: z.array(z.string().trim().max(80)).max(5),
    explanation: z.string().trim().min(1).max(300),
    sourceQuestionId: z.string().trim().max(128).optional(),
  })
  .superRefine((question, ctx) => {
    if (question.kind === 'choice') {
      if (question.options.length !== 4) {
        ctx.addIssue({ code: 'custom', message: '4지선다는 선택지가 4개여야 해요.' });
      }
      if (new Set(question.options).size !== question.options.length) {
        ctx.addIssue({ code: 'custom', message: '선택지가 중복되었어요.' });
      }
      if (question.answerIndex === undefined || question.answerIndex >= question.options.length) {
        ctx.addIssue({ code: 'custom', message: '4지선다 정답을 골라 주세요.' });
      }
    }
    if (question.kind === 'ox') {
      if (question.options.length !== 2 || question.options[0] !== 'O' || question.options[1] !== 'X') {
        ctx.addIssue({ code: 'custom', message: 'O/X 선택지는 O, X 순서여야 해요.' });
      }
      if (question.answerIndex !== 0 && question.answerIndex !== 1) {
        ctx.addIssue({ code: 'custom', message: 'O/X 정답을 골라 주세요.' });
      }
    }
    if (question.kind === 'short') {
      if (!question.answerText && question.acceptableAnswers.length === 0) {
        ctx.addIssue({ code: 'custom', message: '단답형 정답을 입력해 주세요.' });
      }
    }
  });

const scenarioSchema = z.object({
  id: z.string().max(128).optional(),
  title: z.string().trim().min(2).max(60),
  grade: z.union([z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
  subject: z.enum([...SUBJECTS]),
  topic: z.string().trim().min(2).max(120),
  standards: z.array(z.string().trim().max(40)).max(5),
  keyConcepts: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        label: z.string().trim().min(1).max(40),
        description: z.string().trim().min(1).max(160),
        keywords: z.array(z.string().trim().max(30)).max(8).optional(),
      }),
    )
    .max(5),
  misconceptions: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        statement: z.string().trim().min(2).max(160),
        correction: z.string().trim().min(2).max(200),
        probes: z.array(z.string().trim().min(2).max(200)).min(1).max(3),
      }),
    )
    .max(3),
  checkQuestions: z.array(checkQuestionSchema).max(5),
  persona: z.object({
    name: z.string().trim().min(1).max(20),
    mode: z.enum(['peer', 'junior', 'robot']),
    tone: z.string().trim().min(1).max(160),
  }),
  introMessage: z.string().trim().max(300).optional(),
  estimatedMinutes: z.number().int().min(5).max(60).optional(),
  availableFrom: z.string().trim().max(40).nullable().optional(),
  availableUntil: z.string().trim().max(40).nullable().optional(),
  transferQuestion: checkQuestionSchema.nullable().optional(),
  studentQuestions: z.array(checkQuestionSchema).max(3).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
});

function storedQuestion(question: z.infer<typeof checkQuestionSchema>) {
  return {
    id: question.id,
    kind: question.kind,
    text: question.text,
    options: question.kind === 'short' ? [] : question.options,
    ...(question.kind === 'choice' || question.kind === 'ox'
      ? { answerIndex: question.answerIndex }
      : {}),
    ...(question.kind === 'short' && question.answerText ? { answerText: question.answerText } : {}),
    acceptableAnswers: question.kind === 'short' ? question.acceptableAnswers.filter(Boolean) : [],
    explanation: question.explanation,
    ...(question.sourceQuestionId ? { sourceQuestionId: question.sourceQuestionId } : {}),
  };
}

function assertUniqueIds(data: z.infer<typeof scenarioSchema>) {
  const ids = [
    ...data.keyConcepts.map((item) => `c:${item.id}`),
    ...data.misconceptions.map((item) => `m:${item.id}`),
    ...data.checkQuestions.map((item) => `q:${item.id}`),
    ...(data.transferQuestion ? [`t:${data.transferQuestion.id}`] : []),
    ...(data.studentQuestions ?? []).map((item) => `s:${item.id}`),
  ];
  if (new Set(ids).size !== ids.length) {
    throw appError('INVALID_INPUT', '개념·오개념·문항 ID가 중복되었어요.');
  }
}

async function hasRecentActiveSessions(scenarioId: string): Promise<boolean> {
  const cutoff = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const snap = await db
    .collection('teachingSessions')
    .where('scenarioId', '==', scenarioId)
    .where('status', '==', 'teaching')
    .where('startedAt', '>', cutoff)
    .orderBy('startedAt', 'desc')
    .limit(1)
    .get();
  return !snap.empty;
}

export const scenarioSave = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<ScenarioSaveResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) {
        throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      }

      const input = parseInput(scenarioSchema, request.data) as ScenarioSaveRequest;
      assertUniqueIds(input);
      for (const value of [input.availableFrom, input.availableUntil]) {
        if (value && Number.isNaN(Date.parse(value))) {
          throw appError('INVALID_INPUT', '공개 기간 날짜를 다시 확인해 주세요.', requestId);
        }
      }
      if (input.availableFrom && input.availableUntil && Date.parse(input.availableFrom) >= Date.parse(input.availableUntil)) {
        throw appError('INVALID_INPUT', '공개 마감은 공개 시작보다 늦어야 해요.', requestId);
      }

      const status = input.status ?? 'draft';
      if (status === 'published' && input.checkQuestions.length !== 3) {
        throw appError('INVALID_INPUT', '공개하려면 쪽지시험 3문항이 필요해요.', requestId);
      }
      if (status === 'published' && input.keyConcepts.length === 0) {
        throw appError('INVALID_INPUT', '공개하려면 핵심 개념이 1개 이상 필요해요.', requestId);
      }
      if (status === 'published' && input.misconceptions.length === 0) {
        throw appError('INVALID_INPUT', '공개하려면 오개념이 1개 이상 필요해요.', requestId);
      }

      let existing: TeachingScenario | null = null;
      let ref;
      if (input.id) {
        ref = db.doc(`teachingScenarios/${input.id}`);
        const snap = await ref.get();
        if (!snap.exists) throw appError('INVALID_INPUT', '시나리오를 찾을 수 없어요.', requestId);
        existing = { ...(snap.data() as Omit<TeachingScenario, 'id'>), id: snap.id };
        if (existing.classroomId !== profile.classroomId) {
          throw appError('FORBIDDEN', undefined, requestId);
        }
        if (existing.status === 'published' && (await hasRecentActiveSessions(input.id))) {
          throw appError(
            'INVALID_INPUT',
            '지금 이 수업을 듣는 학생이 있어요. 수업이 끝난 뒤 수정하거나, 시나리오를 복제해 새로 공개해 주세요.',
            requestId,
          );
        }
      } else {
        ref = db.collection('teachingScenarios').doc();
      }

      const payload = {
        title: input.title,
        grade: input.grade,
        subject: input.subject,
        topic: input.topic,
        standards: input.standards,
        keyConcepts: input.keyConcepts,
        misconceptions: input.misconceptions,
        checkQuestions: input.checkQuestions.map(storedQuestion),
        persona: input.persona,
        ...(input.introMessage ? { introMessage: input.introMessage } : {}),
        estimatedMinutes: input.estimatedMinutes ?? existing?.estimatedMinutes ?? 20,
        availableFrom: input.availableFrom !== undefined ? input.availableFrom : existing?.availableFrom ?? null,
        availableUntil: input.availableUntil !== undefined ? input.availableUntil : existing?.availableUntil ?? null,
        transferQuestion: input.transferQuestion !== undefined ? input.transferQuestion : existing?.transferQuestion ?? null,
        studentQuestions:
          input.studentQuestions !== undefined
            ? input.studentQuestions.map(storedQuestion)
            : existing?.studentQuestions ?? [],
        version: (existing?.version ?? 0) + 1,
        sourceTemplateId: existing?.sourceTemplateId ?? null,
        classroomId: profile.classroomId,
        teacherId: existing?.teacherId ?? profile.uid,
        status,
        promptVersion: existing?.promptVersion ?? PROMPT_VERSION,
        createdAt: existing?.createdAt ?? FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      await ref.set(payload);

      logEvent({
        fn: 'scenarioSave',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: {
          scenarioId: ref.id,
          status,
          questions: input.checkQuestions.length,
          created: !existing,
        },
      });

      return { scenarioId: ref.id, status };
    } catch (error) {
      failCallable(error, { fn: 'scenarioSave', requestId, uid, startedAt });
    }
  },
);
