import type { z } from 'zod';
import { appError } from '../shared/errors';
import type { AiUsageContext } from '../shared/usage';
import { callGemini, type ChatMessage } from './gemini';

/**
 * 코드 블록·설명 문장이 섞여도 첫 번째 JSON 객체만 꺼낸다.
 * 문자열 안의 중괄호는 세지 않는다.
 */
export function extractJson(text: string): string {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  if (start === -1) throw new Error('JSON_NOT_FOUND');

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < cleaned.length; i += 1) {
    const char = cleaned[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return cleaned.slice(start, i + 1);
    }
  }
  throw new Error('JSON_INCOMPLETE');
}

export function parseWithSchema<T>(schema: z.ZodType<T>, text: string): T {
  try {
    const raw = extractJson(text);
    return schema.parse(JSON.parse(raw));
  } catch (error) {
    const issues = (error as { issues?: Array<{ path?: Array<string | number>; code?: string; message?: string }> })
      .issues;
    console.log(
      JSON.stringify({
        severity: 'WARNING',
        fn: 'gemini',
        code: 'AI_INVALID_JSON_DETAIL',
        textLength: text.length,
        issues: issues?.slice(0, 6).map((issue) => ({
          path: issue.path?.join('.'),
          code: issue.code,
          message: issue.message,
        })),
      }),
    );
    throw appError('AI_INVALID_JSON');
  }
}

function isRetryableEmpty(error: unknown): boolean {
  const details = (error as { details?: { appCode?: string } } | null)?.details;
  return details?.appCode === 'AI_EMPTY' || details?.appCode === 'AI_INVALID_JSON';
}

function expandedTokens(maxTokens: number): number {
  return Math.min(Math.max(maxTokens * 2, 1200), 8000);
}

function remainingMs(deadlineAt?: number): number | undefined {
  if (!deadlineAt) return undefined;
  return deadlineAt - Date.now();
}

function assertTimeLeft(deadlineAt?: number, requestId?: string): void {
  const remaining = remainingMs(deadlineAt);
  if (remaining !== undefined && remaining < 2_000) {
    throw appError('AI_UNAVAILABLE', 'AI 응답 시간이 부족해요. 잠시 뒤 다시 시도해 주세요.', requestId);
  }
}

async function callWithEmptyRetry(args: {
  apiKey: string;
  messages: ChatMessage[];
  sessionId: string;
  requestId: string;
  effort?: 'minimal' | 'low' | 'high' | 'max';
  temperature?: number;
  maxTokens: number;
  usageContext?: AiUsageContext;
  deadlineAt?: number;
}): Promise<string> {
  const timeoutMs = Math.min(45_000, remainingMs(args.deadlineAt) ?? 45_000);
  try {
    const result = await callGemini({ ...args, timeoutMs });
    return result.text;
  } catch (error) {
    if (!isRetryableEmpty(error)) throw error;
    assertTimeLeft(args.deadlineAt, args.requestId);
    const retryTimeout = Math.min(45_000, remainingMs(args.deadlineAt) ?? 45_000);
    const result = await callGemini({
      ...args,
      timeoutMs: retryTimeout,
      messages: [
        ...args.messages,
        { role: 'user', content: '이전 응답이 비었습니다. 설명 없이 요청한 JSON만 다시 출력하세요.' },
      ],
      maxTokens: expandedTokens(args.maxTokens),
    });
    return result.text;
  }
}

/** 스키마가 깨지면 "JSON만 다시"로 1회 복구를 시도한다. */
export async function callStructured<T>(args: {
  apiKey: string;
  schema: z.ZodType<T>;
  messages: ChatMessage[];
  sessionId: string;
  requestId: string;
  effort?: 'minimal' | 'low' | 'high' | 'max';
  temperature?: number;
  maxTokens?: number;
  usageContext?: AiUsageContext;
  /** epoch ms. 이 시각을 넘으면 새 호출을 시작하지 않는다. */
  deadlineAt?: number;
}): Promise<T> {
  const maxTokens = args.maxTokens ?? 800;
  let lastText = await callWithEmptyRetry({ ...args, maxTokens });

  // JSON이 깨지면 최대 2번 복구한다. 첫 복구는 원문을 보여 주고,
  // 두 번째는 원문을 빼고 스키마 준수만 다시 요구해 잘못된 문맥을 끊는다.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return parseWithSchema(args.schema, lastText);
    } catch {
      console.log(
        JSON.stringify({
          severity: 'WARNING',
          fn: 'gemini',
          code: 'AI_INVALID_JSON',
          attempt: attempt + 1,
          textLength: lastText.length,
        }),
      );
      const repairMessages: ChatMessage[] = [...args.messages];
      if (lastText.includes('{')) {
        repairMessages.push({ role: 'assistant', content: lastText });
      }
      repairMessages.push({
        role: 'user',
        content:
          attempt === 0
            ? '이전 응답이 JSON 스키마에 맞지 않았습니다. 설명 없이 요청한 JSON만 다시 출력하세요.'
            : 'JSON 형식을 다시 확인하세요. 코드 블록·설명·주석 없이 스키마에 맞는 JSON 객체 하나만 출력하세요.',
      });
      assertTimeLeft(args.deadlineAt, args.requestId);
      const repaired = await callGemini({
        apiKey: args.apiKey,
        messages: repairMessages,
        sessionId: args.sessionId,
        effort: args.effort,
        temperature: 0,
        maxTokens: expandedTokens(maxTokens),
        requestId: args.requestId,
        usageContext: args.usageContext,
        timeoutMs: Math.min(45_000, remainingMs(args.deadlineAt) ?? 45_000),
        deadlineAt: args.deadlineAt,
      });
      lastText = repaired.text;
    }
  }

  return parseWithSchema(args.schema, lastText);
}
