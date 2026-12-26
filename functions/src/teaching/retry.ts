import { onCall } from 'firebase-functions/v2/https';
import { FieldValue, type DocumentData } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireStudent } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput, teachingRetrySchema } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { mockHaniIntro } from '../ai/mock';
import { getClassroomAiAccess } from '../ai/access';
import {
  INITIAL_UNDERSTANDING,
  INTRO_STEPS,
  PROMPT_VERSION,
  TURN_LIMITS,
  type TeachingScenario,
  type TeachingSession,
} from '../../../shared/contracts/teaching';
import type { TeachingRetryRequest, TeachingRetryResponse } from '../../../shared/contracts/classroom';

function asSession(data: DocumentData): TeachingSession {
  return data as TeachingSession;
}

/**
 * 1회 다시 설명. 기존 리포트는 그대로 보존하고 새 세션을 만든다.
 * 같은 원본에서 두 번 호출해도 같은 재도전 세션을 돌려준다.
 */
export const teachingRetry = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<TeachingRetryResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireStudent(uid);
      const input = parseInput(teachingRetrySchema, request.data) as TeachingRetryRequest;

      const originalRef = db.doc(`teachingSessions/${input.sessionId}`);
      const originalSnap = await originalRef.get();
      if (!originalSnap.exists) throw appError('FORBIDDEN', '수업을 찾을 수 없어요.', requestId);
      const original = asSession(originalSnap.data() ?? {});

      if (original.studentUid !== profile.uid || original.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', undefined, requestId);
      }
      if (original.status !== 'report' || !original.report) {
        throw appError('SESSION_CLOSED', '설명을 마친 뒤에 다시 설명할 수 있어요.', requestId);
      }
      if (original.retryOf) {
        throw appError('SESSION_CLOSED', '다시 설명은 1회만 할 수 있어요.', requestId);
      }
      if (Number(original.attempt ?? 1) >= 2) {
        throw appError('SESSION_CLOSED', '다시 설명은 1회만 할 수 있어요.', requestId);
      }

      let scenario: TeachingScenario;
      if (original.scenarioSnapshot) {
        scenario = original.scenarioSnapshot;
      } else {
        const scenarioSnap = await db.doc(`teachingScenarios/${original.scenarioId}`).get();
        if (!scenarioSnap.exists) throw appError('INVALID_INPUT', '수업 정보를 찾을 수 없어요.', requestId);
        scenario = {
          ...(scenarioSnap.data() as Omit<TeachingScenario, 'id'>),
          id: scenarioSnap.id,
        } as TeachingScenario;
      }

      const access = await getClassroomAiAccess(profile.classroomId);
      const intro = mockHaniIntro(scenario);
      const baselineBefore = Math.max(
        0,
        Math.min(
          100,
          Math.round(
            Number(
              original.report?.understandingAfter ??
                original.understanding?.after ??
                INITIAL_UNDERSTANDING,
            ),
          ),
        ),
      );
      const result = await db.runTransaction(async (tx) => {
        const fresh = await tx.get(originalRef);
        const freshSession = asSession(fresh.data() ?? {});

        if (freshSession.retrySessionId) {
          const existing = await tx.get(db.doc(`teachingSessions/${freshSession.retrySessionId}`));
          if (existing.exists) {
            return { sessionId: freshSession.retrySessionId, reused: true, before: baselineBefore };
          }
        }

        const beforeRaw = Number(
          freshSession.report?.understandingAfter ??
            freshSession.understanding?.after ??
            INITIAL_UNDERSTANDING,
        );
        const before = Math.max(0, Math.min(100, Math.round(beforeRaw)));
        const retryRef = db.collection('teachingSessions').doc();
        const session: Omit<TeachingSession, 'id'> = {
          scenarioId: freshSession.scenarioId,
          classroomId: freshSession.classroomId,
          studentUid: profile.uid,
          studentLabel: freshSession.studentLabel || profile.label,
          status: 'teaching',
          turnCount: 0,
          startedAt: FieldValue.serverTimestamp(),
          understanding: { before },
          baselineSource: 'retry',
          quiz: [],
          flags: [],
          promptVersion: freshSession.promptVersion || scenario.promptVersion || PROMPT_VERSION,
          attempt: 2,
          retryOf: originalRef.id,
          retrySessionId: null,
          scenarioSnapshot: freshSession.scenarioSnapshot ?? { ...scenario, version: scenario.version ?? 1 },
          scenarioVersion: freshSession.scenarioVersion ?? scenario.version ?? 1,
          aiMode: access.mock ? 'mock' : 'live',
          ...(freshSession.preview ? { preview: true } : {}),
        };

        tx.set(retryRef, session);
        tx.set(retryRef.collection('turns').doc('t000-hani'), {
          role: 'hani',
          text: intro,
          mood: 'confused',
          createdAt: FieldValue.serverTimestamp(),
        });
        tx.update(originalRef, {
          retrySessionId: retryRef.id,
          updatedAt: FieldValue.serverTimestamp(),
        });

        return { sessionId: retryRef.id, reused: false, before };
      });

      logEvent({
        fn: 'teachingRetry',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: {
          originalSessionId: originalRef.id,
          sessionId: result.sessionId,
          reused: result.reused,
        },
      });

      return {
        sessionId: result.sessionId,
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
        baseline: result.before,
      };
    } catch (error) {
      failCallable(error, { fn: 'teachingRetry', requestId, uid, startedAt });
    }
  },
);
