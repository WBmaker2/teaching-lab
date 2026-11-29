import { onCall } from 'firebase-functions/v2/https';
import { FieldValue, type DocumentData } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { z } from 'zod';
import { findLessonTemplate } from '../../../shared/templates/lessonTemplates';
import type { TeachingScenario } from '../../../shared/contracts/teaching';
import type {
  LessonTemplateCopyRequest,
  LessonTemplateCopyResponse,
  ScenarioArchiveRequest,
  ScenarioArchiveResponse,
  ScenarioDuplicateRequest,
  ScenarioDuplicateResponse,
  ScenarioShareCreateRequest,
  ScenarioShareCreateResponse,
  ScenarioShareImportRequest,
  ScenarioShareImportResponse,
} from '../../../shared/contracts/teacher';

const idSchema = z.object({ scenarioId: z.string().trim().min(1).max(128) });

function asScenario(id: string, data: DocumentData): TeachingScenario {
  return { ...(data as Omit<TeachingScenario, 'id'>), id };
}

function uniqueId(prefix: string, index: number, used: Set<string>): string {
  let value = `${prefix}${index + 1}`;
  while (used.has(value)) value = `${prefix}${index + 1}-${used.size + 1}`;
  used.add(value);
  return value;
}

function cloneScenario(
  source: TeachingScenario,
  args: { classroomId: string; teacherId: string; title: string; sourceTemplateId?: string | null },
): Omit<TeachingScenario, 'id'> {
  const conceptIds = new Set<string>();
  const misconceptionIds = new Set<string>();
  const questionIds = new Set<string>();
  const studentQuestionIds = new Set<string>();
  const keyConcepts = source.keyConcepts.map((concept, index) => ({
    ...concept,
    id: uniqueId('c', index, conceptIds),
    keywords: concept.keywords ? [...concept.keywords] : undefined,
  }));
  const misconceptions = source.misconceptions.map((misconception, index) => ({
    ...misconception,
    id: uniqueId('m', index, misconceptionIds),
    probes: [...misconception.probes],
  }));
  const checkQuestions = source.checkQuestions.map((question, index) => ({
    ...question,
    id: uniqueId('q', index, questionIds),
    options: [...question.options],
    acceptableAnswers: [...question.acceptableAnswers],
  }));
  const transferQuestion = source.transferQuestion
    ? {
        ...source.transferQuestion,
        id: 't1',
        options: [...source.transferQuestion.options],
        acceptableAnswers: [...source.transferQuestion.acceptableAnswers],
      }
    : null;
  const studentQuestions = (source.studentQuestions ?? []).map((question, index) => ({
    ...question,
    id: uniqueId('s', index, studentQuestionIds),
    options: [...question.options],
    acceptableAnswers: [...question.acceptableAnswers],
  }));

  return {
    classroomId: args.classroomId,
    teacherId: args.teacherId,
    title: args.title.slice(0, 60),
    grade: source.grade,
    subject: source.subject,
    topic: source.topic,
    standards: [...source.standards],
    keyConcepts,
    misconceptions,
    checkQuestions,
    transferQuestion,
    studentQuestions,
    persona: { ...source.persona },
    status: 'draft',
    promptVersion: source.promptVersion,
    ...(source.introMessage ? { introMessage: source.introMessage } : {}),
    estimatedMinutes: source.estimatedMinutes ?? 20,
    availableFrom: null,
    availableUntil: null,
    version: 1,
    sourceTemplateId: args.sourceTemplateId ?? null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
}

async function loadOwnedScenario(scenarioId: string, classroomId: string): Promise<TeachingScenario> {
  const snap = await db.doc(`teachingScenarios/${scenarioId}`).get();
  if (!snap.exists) throw appError('INVALID_INPUT', '시나리오를 찾을 수 없어요.');
  const scenario = asScenario(snap.id, snap.data() ?? {});
  if (scenario.classroomId !== classroomId) throw appError('FORBIDDEN');
  return scenario;
}

export const scenarioDuplicate = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<ScenarioDuplicateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(
        idSchema.extend({ title: z.string().trim().min(2).max(60).optional() }),
        request.data,
      ) as ScenarioDuplicateRequest;
      const source = await loadOwnedScenario(input.scenarioId, profile.classroomId);
      const payload = cloneScenario(source, {
        classroomId: profile.classroomId,
        teacherId: profile.uid,
        title: input.title ?? `${source.title} (복사본)`,
        sourceTemplateId: source.sourceTemplateId ?? null,
      });
      const ref = db.collection('teachingScenarios').doc();
      await ref.set(payload);
      logEvent({
        fn: 'scenarioDuplicate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sourceId: source.id, scenarioId: ref.id },
      });
      return { scenarioId: ref.id };
    } catch (error) {
      failCallable(error, { fn: 'scenarioDuplicate', requestId, uid, startedAt });
    }
  },
);

export const scenarioArchive = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<ScenarioArchiveResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(
        idSchema.extend({ archived: z.boolean() }),
        request.data,
      ) as ScenarioArchiveRequest;
      const source = await loadOwnedScenario(input.scenarioId, profile.classroomId);
      const status = input.archived ? 'archived' : 'draft';
      await db.doc(`teachingScenarios/${source.id}`).set(
        { status, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      return { status };
    } catch (error) {
      failCallable(error, { fn: 'scenarioArchive', requestId, uid, startedAt });
    }
  },
);

export const lessonTemplateCopy = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<LessonTemplateCopyResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(
        z.object({ templateId: z.string().trim().min(1).max(128) }),
        request.data,
      ) as LessonTemplateCopyRequest;
      const template = findLessonTemplate(input.templateId);
      if (!template) throw appError('INVALID_INPUT', '수업 템플릿을 찾을 수 없어요.', requestId);
      const source = {
        ...template,
        classroomId: profile.classroomId,
        teacherId: profile.uid,
        persona: {
          name: '하니',
          mode: 'peer' as const,
          tone: '짧고 친절한 존댓말. 이모지 없이, 질문은 한 번에 하나.',
        },
        status: 'draft' as const,
        promptVersion: 'template.v1',
      } as TeachingScenario;
      const payload = cloneScenario(source, {
        classroomId: profile.classroomId,
        teacherId: profile.uid,
        title: template.title,
        sourceTemplateId: template.id,
      });
      const ref = db.collection('teachingScenarios').doc();
      await ref.set(payload);
      logEvent({
        fn: 'lessonTemplateCopy',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { templateId: template.id, scenarioId: ref.id },
      });
      return { scenarioId: ref.id };
    } catch (error) {
      failCallable(error, { fn: 'lessonTemplateCopy', requestId, uid, startedAt });
    }
  },
);

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeShareCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export const scenarioShareCreate = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<ScenarioShareCreateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(idSchema, request.data) as ScenarioShareCreateRequest;
      const source = await loadOwnedScenario(input.scenarioId, profile.classroomId);

      let code = '';
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = makeShareCode();
        const existing = await db.doc(`scenarioShares/${candidate}`).get();
        if (!existing.exists) {
          code = candidate;
          break;
        }
      }
      if (!code) throw appError('INTERNAL', '공유 코드를 만들지 못했어요. 다시 시도해 주세요.', requestId);

      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await db.doc(`scenarioShares/${code}`).set({
        code,
        scenarioId: source.id,
        teacherId: profile.uid,
        classroomId: profile.classroomId,
        createdAt: FieldValue.serverTimestamp(),
        expiresAt,
      });
      logEvent({
        fn: 'scenarioShareCreate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { scenarioId: source.id },
      });
      return { code, expiresAt: expiresAt.toISOString() };
    } catch (error) {
      failCallable(error, { fn: 'scenarioShareCreate', requestId, uid, startedAt });
    }
  },
);

export const scenarioShareImport = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<ScenarioShareImportResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(
        z.object({ code: z.string().trim().min(4).max(12) }),
        request.data,
      ) as ScenarioShareImportRequest;
      const code = input.code.trim().toUpperCase();
      const shareSnap = await db.doc(`scenarioShares/${code}`).get();
      if (!shareSnap.exists) throw appError('INVALID_INPUT', '공유 코드를 찾을 수 없어요.', requestId);
      const share = shareSnap.data() ?? {};
      const expiresAt = share.expiresAt as { toDate?: () => Date } | undefined;
      const expiry = typeof expiresAt?.toDate === 'function' ? expiresAt.toDate().getTime() : 0;
      if (expiry > 0 && expiry < Date.now()) {
        throw appError('INVALID_INPUT', '공유 코드가 만료되었어요.', requestId);
      }
      const sourceSnap = await db.doc(`teachingScenarios/${String(share.scenarioId ?? '')}`).get();
      if (!sourceSnap.exists) throw appError('INVALID_INPUT', '공유된 수업을 찾을 수 없어요.', requestId);
      const source = asScenario(sourceSnap.id, sourceSnap.data() ?? {});
      const payload = cloneScenario(source, {
        classroomId: profile.classroomId,
        teacherId: profile.uid,
        title: `${source.title} (공유본)`,
        sourceTemplateId: source.sourceTemplateId ?? null,
      });
      const ref = db.collection('teachingScenarios').doc();
      await ref.set(payload);
      logEvent({
        fn: 'scenarioShareImport',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { code, sourceId: source.id, scenarioId: ref.id },
      });
      return { scenarioId: ref.id };
    } catch (error) {
      failCallable(error, { fn: 'scenarioShareImport', requestId, uid, startedAt });
    }
  },
);
