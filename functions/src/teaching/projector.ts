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
import { mockHaniIntro } from '../ai/mock';
import { deleteSessionData } from './deleteData';
import { getTeacherAiAccess } from '../ai/access';
import {
  INITIAL_UNDERSTANDING,
  INTRO_STEPS,
  PROMPT_VERSION,
  TURN_LIMITS,
  type TeachingScenario,
  type TeachingSession,
} from '../../../shared/contracts/teaching';
import type {
  ProjectorEndRequest,
  ProjectorEndResponse,
  ProjectorStartRequest,
  ProjectorStartResponse,
} from '../../../shared/contracts/classroom';

function scenarioIsOpen(scenario: TeachingScenario, now = Date.now()): boolean {
  const from = scenario.availableFrom ? Date.parse(scenario.availableFrom) : NaN;
  const until = scenario.availableUntil ? Date.parse(scenario.availableUntil) : NaN;
  if (Number.isFinite(from) && now < from) return false;
  if (Number.isFinite(until) && now > until) return false;
  return true;
}

export const projectorStart = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<ProjectorStartResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(
        z.object({ scenarioId: z.string().trim().min(1).max(128) }),
        request.data,
      ) as ProjectorStartRequest;

      const scenarioSnap = await db.doc(`teachingScenarios/${input.scenarioId}`).get();
      if (!scenarioSnap.exists) throw appError('INVALID_INPUT', '수업을 찾을 수 없어요.', requestId);
      const scenario = {
        ...(scenarioSnap.data() as Omit<TeachingScenario, 'id'>),
        id: scenarioSnap.id,
      } as TeachingScenario;
      if (scenario.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', '우리 학급의 수업만 프로젝터로 열 수 있어요.', requestId);
      }
      if (scenario.status !== 'published') {
        throw appError('FORBIDDEN', '공개된 수업만 프로젝터로 열 수 있어요.', requestId);
      }
      if (!scenarioIsOpen(scenario)) {
        throw appError('FORBIDDEN', '지금은 이 수업을 열 수 있는 기간이 아니에요.', requestId);
      }

      const access = await getTeacherAiAccess(profile.uid);
      const intro = mockHaniIntro(scenario);
      const sessionRef = db.collection('teachingSessions').doc();
      const session: Omit<TeachingSession, 'id'> = {
        scenarioId: scenario.id,
        classroomId: profile.classroomId,
        studentUid: profile.uid,
        studentLabel: profile.displayName ?? profile.label ?? '선생님',
        status: 'teaching',
        turnCount: 0,
        startedAt: FieldValue.serverTimestamp(),
        understanding: { before: INITIAL_UNDERSTANDING },
        baselineSource: 'default',
        quiz: [],
        flags: [],
        promptVersion: scenario.promptVersion || PROMPT_VERSION,
        attempt: 1,
        retryOf: null,
        retrySessionId: null,
        scenarioSnapshot: { ...scenario, version: scenario.version ?? 1 },
        scenarioVersion: scenario.version ?? 1,
        aiMode: access.mock ? 'mock' : 'live',
        projector: true,
      };

      const batch = db.batch();
      batch.set(sessionRef, session);
      batch.set(sessionRef.collection('turns').doc('t000-hani'), {
        role: 'hani',
        text: intro,
        mood: 'confused',
        createdAt: FieldValue.serverTimestamp(),
      });
      await batch.commit();

      logEvent({
        fn: 'projectorStart',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: sessionRef.id, scenarioId: scenario.id },
      });

      return {
        sessionId: sessionRef.id,
        hani: { message: intro, mood: 'confused' },
        scenario: {
          title: scenario.title,
          topic: scenario.topic,
          keyConcepts: scenario.keyConcepts.map((concept) => ({ id: concept.id, label: concept.label })),
          misconception: scenario.misconceptions[0]?.statement ?? '',
          introSteps: INTRO_STEPS,
          version: scenario.version ?? 1,
        },
        turnLimit: TURN_LIMITS,
        baseline: INITIAL_UNDERSTANDING,
      };
    } catch (error) {
      failCallable(error, { fn: 'projectorStart', requestId, uid, startedAt });
    }
  },
);

export const projectorEnd = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<ProjectorEndResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(
        z.object({ sessionId: z.string().trim().min(1).max(128) }),
        request.data,
      ) as ProjectorEndRequest;
      const sessionRef = db.doc(`teachingSessions/${input.sessionId}`);
      const sessionSnap = await sessionRef.get();
      if (!sessionSnap.exists) return { deleted: true };
      const session = sessionSnap.data() ?? {};
      if (session.projector !== true || session.studentUid !== profile.uid) {
        throw appError('FORBIDDEN', '프로젝터 세션만 종료할 수 있어요.', requestId);
      }
      if (session.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', undefined, requestId);
      }
      await deleteSessionData(input.sessionId);
      logEvent({
        fn: 'projectorEnd',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: input.sessionId },
      });
      return { deleted: true };
    } catch (error) {
      failCallable(error, { fn: 'projectorEnd', requestId, uid, startedAt });
    }
  },
);
