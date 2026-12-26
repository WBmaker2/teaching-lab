import { appError } from '../shared/errors';
import { recordAiUsage, usageFromResponse, type AiUsageContext } from '../shared/usage';

export interface ChatContentPart {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: { url: string };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ChatContentPart[];
}

export type Effort = 'minimal' | 'low' | 'high' | 'max';

const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export function geminiApiBaseUrl(): string {
  return (process.env.GEMINI_API_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
}

export function geminiModel(): string {
  return process.env.GEMINI_MODEL ?? DEFAULT_MODEL;
}

/** 로컬·테스트에서만 쓰는 전역 목 AI 스위치. 운영에서는 선생님별 키 유무로 결정한다. */
export function isEnvMock(): boolean {
  return process.env.AI_MOCK === '1';
}

export function isEmulator(): boolean {
  return process.env.FUNCTIONS_EMULATOR === 'true';
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface GeminiRequestBody {
  systemInstruction?: { parts: { text: string }[] };
  contents: GeminiContent[];
  generationConfig: {
    temperature: number;
    maxOutputTokens: number;
    responseMimeType?: string;
    thinkingConfig: { thinkingLevel: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' };
  };
}

const EFFORT_TO_LEVEL: Record<Effort, 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH'> = {
  minimal: 'MINIMAL',
  low: 'LOW',
  high: 'HIGH',
  max: 'HIGH',
};

const DATA_URL = /^data:([^;,]+);base64,(.+)$/;

function contentText(content: string | ChatContentPart[]): string {
  if (typeof content === 'string') return content;
  return content
    .map((part) => (part.type === 'text' ? part.text ?? '' : ''))
    .filter(Boolean)
    .join('\n');
}

function toGeminiParts(content: string | ChatContentPart[]): GeminiPart[] {
  if (typeof content === 'string') {
    return content.length > 0 ? [{ text: content }] : [];
  }
  const parts: GeminiPart[] = [];
  for (const part of content) {
    if (part.type === 'text') {
      if (part.text) parts.push({ text: part.text });
      continue;
    }
    if (part.type === 'image_url') {
      const match = DATA_URL.exec(part.image_url?.url ?? '');
      if (!match) continue;
      parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
    }
  }
  return parts;
}

/**
 * 내부 ChatMessage(OpenAI 호환 형태)를 Gemini generateContent 요청으로 바꾼다.
 * - system 메시지는 systemInstruction 으로 모은다.
 * - assistant 는 model 역할로 바꾼다.
 * - Gemini 3.5 Flash-Lite 는 마지막 턴이 model 이면 오류를 내므로 user 턴을 덧붙인다.
 */
export function buildGeminiRequest(args: {
  messages: ChatMessage[];
  effort?: Effort;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}): GeminiRequestBody {
  const { messages, effort = 'low', temperature = 0.4, maxTokens = 800, jsonMode = true } = args;
  const systemTexts: string[] = [];
  const contents: GeminiContent[] = [];

  for (const message of messages) {
    if (message.role === 'system') {
      const text = contentText(message.content).trim();
      if (text) systemTexts.push(text);
      continue;
    }
    const role: GeminiContent['role'] = message.role === 'assistant' ? 'model' : 'user';
    const parts = toGeminiParts(message.content);
    if (parts.length === 0) continue;
    const last = contents.at(-1);
    if (last && last.role === role) last.parts.push(...parts);
    else contents.push({ role, parts });
  }

  if (contents.length === 0) contents.push({ role: 'user', parts: [{ text: '' }] });
  if (contents.at(-1)?.role === 'model') {
    contents.push({ role: 'user', parts: [{ text: '이어서 진행해 주세요.' }] });
  }

  return {
    ...(systemTexts.length > 0
      ? { systemInstruction: { parts: [{ text: systemTexts.join('\n\n') }] } }
      : {}),
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      thinkingConfig: { thinkingLevel: EFFORT_TO_LEVEL[effort] },
    },
  };
}

/** Gemini generateContent 응답에서 답변 텍스트만 꺼낸다. thought 파트는 제외한다. */
export function extractGeminiText(payload: unknown): {
  text: string;
  finishReason?: string;
  blockReason?: string;
} {
  const json = (payload ?? {}) as {
    candidates?: { content?: { parts?: { text?: unknown; thought?: unknown }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  const candidate = json.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const text = parts
    .filter((part) => part.thought !== true && typeof part.text === 'string')
    .map((part) => part.text as string)
    .join('');
  return {
    text,
    finishReason: candidate?.finishReason,
    blockReason: json.promptFeedback?.blockReason,
  };
}

interface CallOptions {
  apiKey: string;
  messages: ChatMessage[];
  sessionId: string;
  effort?: Effort;
  temperature?: number;
  maxTokens?: number;
  requestId: string;
  /** false면 JSON 모드 없이 일반 텍스트로 응답받는다. (이미지 OCR 등) */
  jsonMode?: boolean;
  usageContext?: AiUsageContext;
  /** 한 번의 HTTP 호출에 허용할 시간. 기본 45초, 함수 deadline에 맞춰 줄인다. */
  timeoutMs?: number;
  /** epoch ms. 재시도를 포함한 전체 호출이 이 시각을 넘지 않게 한다. */
  deadlineAt?: number;
}

function isInvalidKeyResponse(status: number, body: string): boolean {
  if (status === 401 || status === 403) return true;
  if (status !== 400) return false;
  return /API_KEY_INVALID|API key not valid|API_KEY_SERVICE_BLOCKED|PERMISSION_DENIED|UNAUTHENTICATED/i.test(body);
}

/**
 * Gemini Developer API(generateContent) 어댑터.
 * API 키는 호출한 선생님의 키를 인자로 받고, 로그·오류 메시지에 남기지 않는다.
 */
export async function callGemini({
  apiKey,
  messages,
  sessionId,
  effort = 'low',
  temperature = 0.4,
  maxTokens = 800,
  requestId,
  jsonMode = true,
  usageContext,
  timeoutMs = 45_000,
  deadlineAt,
}: CallOptions): Promise<{ text: string; usage?: unknown }> {
  if (!apiKey) throw appError('AI_KEY_REQUIRED', undefined, requestId);

  const model = geminiModel();
  const body = buildGeminiRequest({ messages, effort, temperature, maxTokens, jsonMode });
  const url = `${geminiApiBaseUrl()}/models/${encodeURIComponent(model)}:generateContent`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const remaining = deadlineAt ? deadlineAt - Date.now() : undefined;
    if (remaining !== undefined && remaining < 1_000) {
      throw appError('AI_UNAVAILABLE', undefined, requestId);
    }
    const callTimeout = Math.max(1_000, Math.min(timeoutMs, remaining ?? timeoutMs, 45_000));
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(callTimeout),
      });
    } catch {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      throw appError('AI_UNAVAILABLE', undefined, requestId);
    }

    if (!res.ok) {
      const errorBody = await res.text().catch(() => '');
      if (isInvalidKeyResponse(res.status, errorBody)) {
        throw appError('AI_KEY_INVALID', undefined, requestId);
      }
      if (res.status === 429 && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        continue;
      }
      if (res.status === 429) throw appError('AI_BUSY', undefined, requestId);
      if (res.status >= 500 && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      console.log(
        JSON.stringify({
          severity: 'WARNING',
          fn: 'gemini',
          code: 'GEMINI_HTTP_ERROR',
          status: res.status,
          model,
        }),
      );
      throw appError('AI_UNAVAILABLE', undefined, requestId);
    }

    const json = (await res.json()) as {
      candidates?: unknown;
      usageMetadata?: unknown;
      promptFeedback?: unknown;
    };
    const extracted = extractGeminiText(json);

    if (usageContext) {
      try {
        await recordAiUsage({
          ...usageContext,
          usage: usageFromResponse(json.usageMetadata),
          model,
          sessionId,
        });
      } catch (error) {
        console.log(
          JSON.stringify({
            severity: 'WARNING',
            fn: 'aiUsage',
            code: 'USAGE_RECORD_FAILED',
            message: error instanceof Error ? error.message : 'unknown',
          }),
        );
      }
    }

    if (extracted.text.trim() === '') {
      console.log(
        JSON.stringify({
          severity: 'WARNING',
          fn: 'gemini',
          code: 'AI_EMPTY',
          finishReason: extracted.finishReason,
          blockReason: extracted.blockReason,
          usage: json.usageMetadata,
        }),
      );
      throw appError('AI_EMPTY', undefined, requestId);
    }
    return { text: extracted.text, usage: json.usageMetadata };
  }

  throw appError('AI_BUSY', undefined, requestId);
}
