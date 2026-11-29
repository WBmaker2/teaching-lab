import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireStudent } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { parseInput, teachingStartSchema } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { mockHaniIntro } from '../ai/mock';
import { isMockMode } from '../ai/opencode';
import {
  INITIAL_UNDERSTANDING,
  INTRO_STEPS,
  PROMPT_VERSION,
  TURN_LIMITS,
  type TeachingScenario,
  type TeachingSession,
} from '../../../shared/contracts/teaching';
import { baselineFromSelfRating } from '../../../shared/scoring';
import type { TeachingStartRequest, TeachingStartResponse } from '../../../shared/contracts/classroom';

function scenarioIsOpen(scenario: TeachingScenario, now = Date.now()): boolean {
  const from = scenario.availableFrom ? Date.parse(scenario.availableFrom) : NaN;
  const until = scenario.availableUntil ? Date.parse(scenario.availableUntil) : NaN;
  if (Number.isFinite(from) && now < from) return false;
  if (Number.isFinite(until) && now > until) return false;
  return true;
}

async function memoryForStudent(uid: string, scenario: TeachingScenario): Promise<string | null> {
  try {
    const snap = await db
      .collection('teachingSessions')
      .where('studentUid', '==', uid)
      .orderBy('startedAt', 'desc')
      .limit(5)
      .get();
    const previous = snap.docs
      .map((doc) => doc.data() as TeachingSession)
      .find((session) => session.status === 'report' && session.report && session.scenarioId !== scenario.id);
    if (!previous?.report) return null;
    const strength = previous.report.strengths[0] ?? previous.report.haniNote;
    const title = previous.scenarioSnapshot?.title ?? '지난 수업';
    return `지난번 ‘${title}’에서 네가 가르쳐 준 걸 기억해. ${strength}`.slice(0, 240);
  } catch {
    return null;
  }
}

export const teachingStart = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<TeachingStartResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireStudent(uid);
      const input = parseInput(teachingStartSchema, request.data) as TeachingStartRequest;

      const scenarioSnap = await db.doc(`teachingScenarios/${input.scenarioId}`).get();
      if (!scenarioSnap.exists) throw appError('INVALID_INPUT', '수업을 찾을 수 없어요.', requestId);
      const scenario = {
        ...(scenarioSnap.data() as Omit<TeachingScenario, 'id'>),
        id: scenarioSnap.id,
      } as TeachingScenario;

      if (scenario.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', '우리 학급의 수업이 아니에요.', requestId);
      }
      if (scenario.status !== 'published') {
        throw appError('FORBIDDEN', '아직 공개되지 않은 수업이에요.', requestId);
      }
      if (!scenarioIsOpen(scenario)) {
        throw appError('FORBIDDEN', '지금은 이 수업을 들을 수 있는 기간이 아니에요.', requestId);
      }

      const memory = await memoryForStudent(profile.uid, scenario);
      const baseIntro = mockHaniIntro(scenario);
      const intro = memory ? `${memory}\n\n${baseIntro}`.slice(0, 600) : baseIntro;
      const before = input.selfRating ? baselineFromSelfRating(input.selfRating) : INITIAL_UNDERSTANDING;
      const baselineSource = input.selfRating ? 'self' : 'default';
      const sessionRef = db.collection('teachingSessions').doc();
      const session: Omit<TeachingSession, 'id'> = {
        scenarioId: scenario.id,
        classroomId: profile.classroomId,
        studentUid: profile.uid,
        studentLabel: profile.label,
        status: 'teaching',
        turnCount: 0,
        startedAt: FieldValue.serverTimestamp(),
        understanding: { before },
        baselineSource,
        quiz: [],
        flags: [],
        promptVersion: scenario.promptVersion || PROMPT_VERSION,
        attempt: 1,
        retryOf: null,
        retrySessionId: null,
        scenarioSnapshot: { ...scenario, version: scenario.version ?? 1 },
        scenarioVersion: scenario.version ?? 1,
        aiMode: isMockMode() ? 'mock' : 'live',
        ...(memory ? { haniMemory: memory } : {}),
        ...(profile.preview ? { preview: true } : {}),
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
        fn: 'teachingStart',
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
        baseline: before,
        ...(memory ? { memory } : {}),
      };
    } catch (error) {
      failCallable(error, { fn: 'teachingStart', requestId, uid, startedAt });
    }
  },
);
