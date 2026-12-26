import { onCall } from 'firebase-functions/v2/https';
import { FieldValue, type DocumentData } from 'firebase-admin/firestore';
import haniSystemTemplate from '../../../shared/prompts/hani.system.v1.md';
import { db } from '../shared/firebase';
import { requireProfile } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { parseInput, teachingReplySchema } from '../shared/validate';
import { inspectStudentText } from '../shared/safety';
import { failCallable, isAiFailure } from '../shared/callable';
import { reserveQuota } from '../shared/quota';
import { getClassroomAiAccess, getTeacherAiAccess, type AiAccess } from '../ai/access';
import { callStructured } from '../ai/parse';
import { haniReplySchema, type HaniReplyParsed } from '../ai/schemas';
import { mockHaniReply } from '../ai/mock';
import { conceptsForPrompt, systemPrompt, transcriptOf } from '../ai/prompts';
import { compareTurnIds } from '../../../shared/turnOrder';
import type { TeachingReplyRequest, TeachingReplyResponse } from '../../../shared/contracts/classroom';
import type { HaniReplyPayload, TeachingScenario, TeachingSession, TeachingTurn } from '../../../shared/contracts/teaching';

function pad(index: number): string {
  return String(index).padStart(3, '0');
}

function asSession(data: DocumentData): TeachingSession {
  return data as TeachingSession;
}

function asTurn(data: DocumentData): TeachingTurn {
  const mood = data.mood as TeachingTurn['mood'];
  const move = data.move as TeachingTurn['move'];
  return {
    id: String(data.id ?? ''),
    role: data.role,
    text: String(data.text ?? ''),
    mood,
    move,
  };
}

async function generateReply(args: {
  access: AiAccess;
  scenario: TeachingScenario;
  turns: TeachingTurn[];
  safeText: string;
  turnIndex: number;
  sessionId: string;
  requestId: string;
  uid: string;
  kind: 'student' | 'teacher';
  deadlineAt: number;
}): Promise<HaniReplyPayload> {
  const { access, scenario, turns, safeText, turnIndex, sessionId, requestId } = args;
  if (access.mock) {
    return mockHaniReply({
      scenario,
      studentTexts: [...turns.filter((turn) => turn.role === 'student').map((turn) => turn.text), safeText],
      turnIndex,
    });
  }

  const system = systemPrompt(haniSystemTemplate, scenario);
  const history = transcriptOf(turns);
  const messages = [
    { role: 'system' as const, content: system },
    {
      role: 'user' as const,
      content: [
        `[수업]`,
        `학년: ${scenario.grade}`,
        `주제: ${scenario.topic}`,
        `페르소나: ${scenario.persona.name} (${scenario.persona.mode}) — ${scenario.persona.tone}`,
        `핵심 개념:`,
        conceptsForPrompt(scenario.keyConcepts),
        ``,
        `[지금까지 대화]`,
        history || '(아직 없음)',
        ``,
        `[학생의 새 설명]`,
        `<학생설명>`,
        safeText,
        `</학생설명>`,
        ``,
        `위 학생의 새 설명에 하니로서 답하세요. JSON만 출력하세요.`,
      ].join('\n'),
    },
  ];

  const parsed: HaniReplyParsed = await callStructured({
    apiKey: access.apiKey,
    schema: haniReplySchema,
    messages,
    sessionId,
    requestId,
    effort: 'low',
    temperature: 0.6,
    maxTokens: 4000,
    deadlineAt: args.deadlineAt,
    usageContext: {
      uid: args.uid,
      kind: args.kind,
      feature: 'teaching_reply',
      classroomId: scenario.classroomId,
    },
  });

  if (parsed.safety.givesAnswer || parsed.safety.injectionSuspected) {
    return {
      message: '정답을 말하기보다 네 설명을 듣고 싶어요. 한 번 더 설명해 줄래요?',
      mood: 'thinking',
      move: 'probe',
      conceptFocus: [],
      usedStudentWords: [],
      safety: { givesAnswer: false, offTopic: false, injectionSuspected: parsed.safety.injectionSuspected },
    };
  }

  return {
    message: parsed.message.slice(0, 300),
    mood: parsed.mood,
    move: parsed.move,
    conceptFocus: parsed.conceptFocus,
    usedStudentWords: parsed.usedStudentWords,
    safety: parsed.safety,
  };
}

export const teachingReply = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 60 },
  async (request): Promise<TeachingReplyResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireProfile(uid);
      const input = parseInput(teachingReplySchema, request.data) as TeachingReplyRequest;

      const sessionRef = db.doc(`teachingSessions/${input.sessionId}`);
      const sessionSnap = await sessionRef.get();
      if (!sessionSnap.exists) throw appError('FORBIDDEN', '수업을 찾을 수 없어요.', requestId);
      const session = asSession(sessionSnap.data() ?? {});
      const isProjector = session.projector === true;
      if (isProjector) {
        if (profile.role !== 'teacher') {
          throw appError('FORBIDDEN', '프로젝터 모드는 선생님만 사용할 수 있어요.', requestId);
        }
        if (session.studentUid !== profile.uid) throw appError('FORBIDDEN', undefined, requestId);
      } else if (profile.role !== 'student') {
        throw appError('FORBIDDEN', '학생 계정으로만 이용할 수 있어요.', requestId);
      }
      if (session.studentUid !== profile.uid || session.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', undefined, requestId);
      }
      if (session.status !== 'teaching') {
        throw appError('SESSION_CLOSED', undefined, requestId);
      }

      const currentTurnCount = Number(session.turnCount ?? 0);
      const haniTurnRef = sessionRef.collection('turns').doc(`t${pad(input.turnIndex)}-hani`);
      const existingHani = await haniTurnRef.get();
      if (existingHani.exists && currentTurnCount >= input.turnIndex) {
        const data = existingHani.data() ?? {};
        return {
          hani: { message: String(data.text ?? ''), mood: String(data.mood ?? 'curious'), move: String(data.move ?? 'probe') },
          turnCount: currentTurnCount,
          canFinish: currentTurnCount >= 4,
          remainingTurns: Math.max(0, 8 - currentTurnCount),
        };
      }
      if (currentTurnCount + 1 !== input.turnIndex) {
        throw appError('INVALID_INPUT', '턴 순서가 맞지 않아요. 화면을 새로고침해 주세요.', requestId);
      }

      let scenario: TeachingScenario;
      if (session.scenarioSnapshot) {
        scenario = session.scenarioSnapshot;
      } else {
        const scenarioSnap = await db.doc(`teachingScenarios/${session.scenarioId}`).get();
        if (!scenarioSnap.exists) throw appError('INVALID_INPUT', '수업 정보를 찾을 수 없어요.', requestId);
        scenario = {
          ...(scenarioSnap.data() as Omit<TeachingScenario, 'id'>),
          id: scenarioSnap.id,
        } as TeachingScenario;
      }

      const safety = inspectStudentText(input.message);
      const turnsSnap = await sessionRef.collection('turns').get();
      const turns = turnsSnap.docs
        .map((doc) => asTurn({ ...doc.data(), id: doc.id }))
        .sort((a, b) => compareTurnIds(a.id, b.id));

      const access = isProjector
        ? await getTeacherAiAccess(profile.uid)
        : await getClassroomAiAccess(session.classroomId);
      const mock = access.mock;
      const usageKind: 'teacher' | 'student' = isProjector ? 'teacher' : 'student';
      await reserveQuota(profile.uid, usageKind, mock);

      let hani: HaniReplyPayload;
      let aiFallback = false;
      if (safety.blocked) {
        hani = {
          message: '그 이야기는 나 혼자 듣기 어려워요. 선생님과 함께 이야기하자.',
          mood: 'stuck',
          move: 'reflect',
          conceptFocus: [],
          usedStudentWords: [],
          safety: { givesAnswer: false, offTopic: true, injectionSuspected: false },
        };
      } else {
        try {
          hani = await generateReply({
            access,
            scenario,
            turns,
            safeText: safety.text,
            turnIndex: input.turnIndex,
            sessionId: sessionRef.id,
            requestId,
            uid: profile.uid,
            kind: usageKind,
            deadlineAt: startedAt + 50_000,
          });
        } catch (error) {
          if (!isAiFailure(error)) throw error;
          aiFallback = true;
          hani = mockHaniReply({
            scenario,
            studentTexts: [
              ...turns.filter((turn) => turn.role === 'student').map((turn) => turn.text),
              safety.text,
            ],
            turnIndex: input.turnIndex,
          });
        }
      }

      const flags: string[] = [...safety.flags];
      if (aiFallback) flags.push('ai_fallback');
      if (hani.safety.injectionSuspected) flags.push('injection_suspected');
      if (hani.safety.offTopic) flags.push('unsafe_topic');
      const uniqueFlags = [...new Set(flags)];

      const result = await db.runTransaction(async (tx) => {
        const fresh = await tx.get(sessionRef);
        const freshSession = asSession(fresh.data() ?? {});
        const currentCount = Number(freshSession.turnCount ?? 0);
        const savedHani = await tx.get(haniTurnRef);

        if (currentCount >= input.turnIndex && savedHani.exists) {
          const data = savedHani.data() ?? {};
          return {
            cached: true,
            hani: { message: String(data.text ?? ''), mood: String(data.mood ?? 'curious'), move: String(data.move ?? 'probe') },
            turnCount: currentCount,
          };
        }
        if (currentCount + 1 !== input.turnIndex) {
          throw appError('INVALID_INPUT', '턴 순서가 맞지 않아요. 화면을 새로고침해 주세요.', requestId);
        }

        tx.set(sessionRef.collection('turns').doc(`t${pad(input.turnIndex)}-student`), {
          role: 'student',
          text: safety.text,
          createdAt: FieldValue.serverTimestamp(),
        });
        tx.set(haniTurnRef, {
          role: 'hani',
          text: hani.message,
          mood: hani.mood,
          move: hani.move,
          createdAt: FieldValue.serverTimestamp(),
        });
        tx.update(sessionRef, {
          turnCount: input.turnIndex,
          updatedAt: FieldValue.serverTimestamp(),
          ...(uniqueFlags.length ? { flags: FieldValue.arrayUnion(...uniqueFlags) } : {}),
        });
        return { cached: false, hani: { message: hani.message, mood: hani.mood, move: hani.move }, turnCount: input.turnIndex };
      });

      logEvent({
        fn: 'teachingReply',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: sessionRef.id, turnIndex: input.turnIndex, mock, cached: result.cached, aiFallback },
      });

      return {
        hani: result.hani,
        turnCount: result.turnCount,
        canFinish: result.turnCount >= 4,
        remainingTurns: Math.max(0, 8 - result.turnCount),
      };
    } catch (error) {
      failCallable(error, { fn: 'teachingReply', requestId, uid, startedAt });
    }
  },
);
