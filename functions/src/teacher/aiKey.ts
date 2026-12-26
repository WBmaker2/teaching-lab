import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS, BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { callGemini, geminiApiBaseUrl, geminiModel, isEmulator, isEnvMock } from '../ai/gemini';
import { deleteUserApiKey, loadUserApiKeyMeta, saveUserApiKey } from '../ai/keyStore';
import type {
  AiKeyCheckRequest,
  AiKeyCheckResponse,
  AiKeySaveRequest,
  AiKeyStatusResponse,
} from '../../../shared/contracts/teacher';

const saveSchema = z.object({
  apiKey: z.string().trim().min(20, 'Gemini API 키를 다시 확인해 주세요.').max(300),
});

export function normalizeGeminiApiKey(apiKey: string, requestId: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length < 20 || trimmed.length > 300) {
    throw appError('INVALID_INPUT', 'Gemini API 키를 다시 확인해 주세요.', requestId);
  }
  if (/\s/.test(trimmed)) {
    throw appError('INVALID_INPUT', 'API 키에는 공백이나 줄바꿈이 없어야 해요.', requestId);
  }
  return trimmed;
}

/** 저장 전에 Gemini 모델에 접근할 수 있는 키인지 Google API로 확인한다. */
export async function validateGeminiApiKey(apiKey: string, requestId: string): Promise<void> {
  // 로컬 에뮬레이터는 실제 키 없이도 목 AI로 화면을 확인할 수 있게 검증을 건너뛴다.
  // 실제 Gemini를 로컬에서 시험하려면 AI_LIVE_IN_EMULATOR=1 을 설정한다.
  if (isEmulator() && process.env.AI_LIVE_IN_EMULATOR !== '1') return;
  const model = geminiModel();
  let res: Response;
  try {
    res = await fetch(`${geminiApiBaseUrl()}/models/${encodeURIComponent(model)}`, {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw appError('AI_UNAVAILABLE', 'Gemini 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.', requestId);
  }

  await res.text().catch(() => '');
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    throw appError('AI_KEY_INVALID', 'Gemini API 키를 확인할 수 없어요. 키를 다시 확인해 주세요.', requestId);
  }
  if (res.status === 404) {
    throw appError(
      'AI_UNAVAILABLE',
      `Gemini 모델(${model})을 사용할 수 없어요. 관리자에게 문의해 주세요.`,
      requestId,
    );
  }
  if (!res.ok) {
    throw appError('AI_UNAVAILABLE', 'Gemini 키를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.', requestId);
  }
}

export async function storeGeminiApiKey(uid: string, apiKey: string, requestId: string): Promise<void> {
  try {
    await saveUserApiKey(uid, apiKey);
  } catch (error) {
    if (error instanceof Error && error.message === 'AI_KEY_ENCRYPTION_KEY_MISSING') {
      throw appError(
        'INTERNAL',
        '서버 암호화 설정이 아직 준비되지 않았어요. 관리자에게 문의해 주세요.',
        requestId,
      );
    }
    throw error;
  }
}

export function isEmulatorLive(): boolean {
  return isEmulator() && process.env.AI_LIVE_IN_EMULATOR === '1';
}

function statusFor(configured: boolean, meta: { last4?: string; updatedAt?: string | null } = {}): AiKeyStatusResponse {
  return {
    configured,
    ...(configured && meta.last4 ? { last4: meta.last4 } : {}),
    ...(configured ? { updatedAt: meta.updatedAt ?? null } : {}),
    model: geminiModel(),
    mockMode: isEnvMock() || (isEmulator() && !isEmulatorLive()),
  };
}

export const aiKeyStatus = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<AiKeyStatusResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      const meta = await loadUserApiKeyMeta(profile.uid);
      return statusFor(Boolean(meta), meta ?? undefined);
    } catch (error) {
      failCallable(error, { fn: 'aiKeyStatus', requestId, uid, startedAt });
    }
  },
);

export const aiKeySave = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<AiKeyStatusResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(saveSchema, request.data) as AiKeySaveRequest;
      const apiKey = normalizeGeminiApiKey(input.apiKey, requestId);
      await validateGeminiApiKey(apiKey, requestId);
      await storeGeminiApiKey(profile.uid, apiKey, requestId);

      const meta = await loadUserApiKeyMeta(profile.uid);
      logEvent({
        fn: 'aiKeySave',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { model: geminiModel() },
      });
      return statusFor(true, meta ?? { last4: apiKey.slice(-4), updatedAt: null });
    } catch (error) {
      failCallable(error, { fn: 'aiKeySave', requestId, uid, startedAt });
    }
  },
);

/** 로그인 팝업에서 키를 저장하기 전에 실제 Gemini 호출로 연결을 간단히 확인한다. */
export const aiKeyCheck = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<AiKeyCheckResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      if (!uid) {
        throw appError('UNAUTHENTICATED', '연결을 준비하지 못했어요. 새로고침 후 다시 시도해 주세요.', requestId);
      }
      const input = parseInput(saveSchema, request.data) as AiKeyCheckRequest;
      const apiKey = normalizeGeminiApiKey(input.apiKey, requestId);
      const model = geminiModel();

      if (isEnvMock() || (isEmulator() && !isEmulatorLive())) {
        return {
          ok: true,
          mock: true,
          model,
          latencyMs: Date.now() - startedAt,
          message: '로컬 목 AI 모드라 연결 확인을 통과했어요.',
        };
      }

      try {
        await callGemini({
          apiKey,
          messages: [
            { role: 'system', content: '설명 없이 짧게 답한다.' },
            { role: 'user', content: '한국어로 "준비됨"이라고만 출력하세요.' },
          ],
          sessionId: `ai-key-check-${uid}`,
          requestId,
          effort: 'minimal',
          temperature: 0,
          maxTokens: 200,
          jsonMode: false,
          timeoutMs: 10_000,
          deadlineAt: Date.now() + 20_000,
        });
        const latencyMs = Date.now() - startedAt;
        logEvent({ fn: 'aiKeyCheck', requestId, uid, durationMs: latencyMs, meta: { ok: true, model } });
        return {
          ok: true,
          mock: false,
          model,
          latencyMs,
          message: 'Gemini 3.5 Flash-Lite에 정상 연결되었어요.',
        };
      } catch (error) {
        const appCode = (error as { details?: { appCode?: string } } | null)?.details?.appCode;
        if (!appCode?.startsWith('AI_')) throw error;
        const latencyMs = Date.now() - startedAt;
        const message =
          appCode === 'AI_KEY_INVALID'
            ? 'Gemini API 키가 유효하지 않아요. 키를 다시 확인해 주세요.'
            : appCode === 'AI_BUSY'
              ? 'Gemini 사용량이 잠시 몰렸어요. 잠시 뒤 다시 확인해 주세요.'
              : 'Gemini에 연결하지 못했어요. 네트워크와 키를 확인해 주세요.';
        logEvent({
          fn: 'aiKeyCheck',
          requestId,
          uid,
          durationMs: latencyMs,
          code: appCode,
          meta: { ok: false, model },
        });
        return { ok: false, mock: false, model, latencyMs, message };
      }
    } catch (error) {
      failCallable(error, { fn: 'aiKeyCheck', requestId, uid, startedAt });
    }
  },
);

export const aiKeyRemove = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<AiKeyStatusResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      await deleteUserApiKey(profile.uid);
      logEvent({
        fn: 'aiKeyRemove',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
      });
      return statusFor(false);
    } catch (error) {
      failCallable(error, { fn: 'aiKeyRemove', requestId, uid, startedAt });
    }
  },
);
