import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildGeminiRequest, extractGeminiText } from './gemini';
import { decryptApiKey, encryptApiKey } from './crypto';
import { usageFromResponse } from '../shared/usage';

describe('Gemini 요청 변환', () => {
  it('system 메시지는 systemInstruction 으로, assistant 는 model 역할로 바꾼다', () => {
    const body = buildGeminiRequest({
      messages: [
        { role: 'system', content: '너는 하니다.' },
        { role: 'user', content: '설명할게' },
        { role: 'assistant', content: '{"ok":true}' },
        { role: 'user', content: '다시 JSON만' },
      ],
      effort: 'high',
      temperature: 0.2,
      maxTokens: 1200,
      jsonMode: true,
    });
    expect(body.systemInstruction?.parts[0].text).toBe('너는 하니다.');
    expect(body.contents.map((item) => item.role)).toEqual(['user', 'model', 'user']);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.maxOutputTokens).toBe(1200);
    expect(body.generationConfig.thinkingConfig.thinkingLevel).toBe('HIGH');
  });

  it('마지막 턴이 model 이면 user 턴을 덧붙인다', () => {
    const body = buildGeminiRequest({
      messages: [
        { role: 'user', content: '안녕' },
        { role: 'assistant', content: '안녕!' },
      ],
      jsonMode: false,
    });
    expect(body.contents.at(-1)?.role).toBe('user');
    expect(body.generationConfig.responseMimeType).toBeUndefined();
  });

  it('이미지 data URL 은 inlineData 로 바꾼다', () => {
    const body = buildGeminiRequest({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '읽어 줘' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
          ],
        },
      ],
      effort: 'low',
    });
    expect(body.contents[0].parts).toEqual([
      { text: '읽어 줘' },
      { inlineData: { mimeType: 'image/png', data: 'AAAA' } },
    ]);
  });
});

describe('Gemini 응답 파싱', () => {
  it('thought 파트를 빼고 답변 텍스트만 꺼낸다', () => {
    const result = extractGeminiText({
      candidates: [
        {
          content: {
            parts: [
              { text: '생각 중', thought: true },
              { text: '준비됨' },
            ],
          },
          finishReason: 'STOP',
        },
      ],
    });
    expect(result.text).toBe('준비됨');
    expect(result.finishReason).toBe('STOP');
  });

  it('Gemini usageMetadata 로 토큰과 예상 원가를 계산한다', () => {
    const usage = usageFromResponse({
      promptTokenCount: 1000,
      candidatesTokenCount: 200,
      thoughtsTokenCount: 100,
    });
    expect(usage.promptTokens).toBe(1000);
    expect(usage.completionTokens).toBe(200);
    expect(usage.reasoningTokens).toBe(100);
    // 1000 * 0.30/1M + 300 * 2.50/1M = 0.0003 + 0.00075 = 0.00105
    expect(usage.costUsd).toBeCloseTo(0.00105, 8);
  });
});

describe('API 키 암호화', () => {
  const previous = process.env.AI_KEY_ENCRYPTION_KEY;
  beforeEach(() => {
    process.env.AI_KEY_ENCRYPTION_KEY = 'test-encryption-secret-for-unit-tests';
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.AI_KEY_ENCRYPTION_KEY;
    else process.env.AI_KEY_ENCRYPTION_KEY = previous;
  });

  it('암호문에는 원래 키가 없고 같은 사용자만 복호화한다', () => {
    const key = 'AIzaTESTKEY1234567890abcdefghijklmnop';
    const encrypted = encryptApiKey('teacher-1', key);
    expect(encrypted.ciphertext).not.toContain(key);
    expect(encrypted.last4).toBe(key.slice(-4));
    expect(decryptApiKey('teacher-1', encrypted)).toBe(key);
    expect(() => decryptApiKey('teacher-2', encrypted)).toThrow();
  });

  it('암호화 비밀값이 없으면 저장하지 않고 오류를 낸다', () => {
    delete process.env.AI_KEY_ENCRYPTION_KEY;
    expect(() => encryptApiKey('teacher-1', 'AIzaTESTKEY1234567890abcdefghijklmnop')).toThrow(
      'AI_KEY_ENCRYPTION_KEY_MISSING',
    );
  });
});
