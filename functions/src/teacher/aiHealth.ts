import { onCall } from 'firebase-functions/v2/https';
import { requireTeacher } from '../shared/auth';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { failCallable } from '../shared/callable';
import { callGemini } from '../ai/gemini';
import { findTeacherAiAccess } from '../ai/access';
import type { AiHealthResponse } from '../../../shared/contracts/teacher';

export const aiHealthCheck = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<AiHealthResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      const access = await findTeacherAiAccess(profile.uid);
      if (!access) {
        return {
          mode: 'live',
          ok: false,
          latencyMs: 0,
          message: 'Gemini API 키를 먼저 연결해 주세요.',
        };
      }
      if (access.mock) {
        return {
          mode: 'mock',
          ok: false,
          latencyMs: 0,
          message: '로컬 목 AI 모드예요. Gemini API 키를 연결하면 실제 AI로 확인할 수 있어요.',
        };
      }
      try {
        await callGemini({
          apiKey: access.apiKey,
          messages: [
            { role: 'system', content: '설명 없이 짧게 답한다.' },
            { role: 'user', content: '한국어로 "준비됨"이라고만 출력하세요.' },
          ],
          sessionId: `ai-health-${profile.uid}`,
          requestId,
          effort: 'minimal',
          temperature: 0,
          maxTokens: 200,
          jsonMode: false,
          timeoutMs: 10_000,
          deadlineAt: Date.now() + 20_000,
          usageContext: {
            uid: profile.uid,
            kind: 'teacher',
            feature: 'ai_health',
            classroomId: profile.classroomId ?? undefined,
          },
        });
        const latencyMs = Date.now() - startedAt;
        logEvent({ fn: 'aiHealthCheck', requestId, uid, durationMs: latencyMs, meta: { mode: 'live' } });
        return { mode: 'live', ok: true, latencyMs, message: 'Gemini 3.5 Flash-Lite 연결이 정상이에요.' };
      } catch (error) {
        const appCode = (error as { details?: { appCode?: string } } | null)?.details?.appCode;
        if (appCode !== 'AI_KEY_INVALID' && !(appCode?.startsWith('AI_') ?? false)) throw error;
        const latencyMs = Date.now() - startedAt;
        return {
          mode: 'live',
          ok: false,
          latencyMs,
          message:
            appCode === 'AI_KEY_INVALID'
              ? 'Gemini API 키가 유효하지 않아요. 설정에서 키를 다시 확인해 주세요.'
              : 'AI 호출에 실패했어요. 잠시 뒤 다시 확인해 주세요.',
        };
      }
    } catch (error) {
      failCallable(error, { fn: 'aiHealthCheck', requestId, uid, startedAt });
    }
  },
);
