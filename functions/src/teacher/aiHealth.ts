import { onCall } from 'firebase-functions/v2/https';
import { requireTeacher } from '../shared/auth';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { failCallable, isAiFailure } from '../shared/callable';
import { callOpenCode, isMockMode } from '../ai/opencode';
import type { AiHealthResponse } from '../../../shared/contracts/teacher';

export const aiHealthCheck = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<AiHealthResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      const mode = isMockMode() ? 'mock' : 'live';
      if (mode === 'mock') {
        return {
          mode,
          ok: false,
          latencyMs: 0,
          message: 'mock 모드예요. OPENCODE_API_KEY와 OPENCODE_MOCK 설정을 확인해 주세요.',
        };
      }
      try {
        await callOpenCode({
          messages: [
            { role: 'system', content: '설명 없이 짧게 답한다.' },
            { role: 'user', content: '한국어로 "준비됨"이라고만 출력하세요.' },
          ],
          sessionId: `ai-health-${profile.uid}`,
          requestId,
          effort: 'low',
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
        logEvent({ fn: 'aiHealthCheck', requestId, uid, durationMs: latencyMs, meta: { mode } });
        return { mode, ok: true, latencyMs, message: '실제 AI 연결이 정상이에요.' };
      } catch (error) {
        if (!isAiFailure(error)) throw error;
        const latencyMs = Date.now() - startedAt;
        return { mode, ok: false, latencyMs, message: 'AI 호출에 실패했어요. 잠시 뒤 다시 확인해 주세요.' };
      }
    } catch (error) {
      failCallable(error, { fn: 'aiHealthCheck', requestId, uid, startedAt });
    }
  },
);
