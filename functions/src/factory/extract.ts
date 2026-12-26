import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { reserveQuota } from '../shared/quota';
import { getTeacherAiAccess } from '../ai/access';
import { callGemini } from '../ai/gemini';
import type { FactoryExtractRequest, FactoryExtractResponse } from '../../../shared/contracts/factory';

const schema = z.object({
  imageDataUrl: z.string().min(100).max(5_500_000),
});

const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

export const factoryExtract = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 90 },
  async (request): Promise<FactoryExtractResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('FORBIDDEN', '먼저 학급을 만들어 주세요.', requestId);

      const input = parseInput(schema, request.data) as FactoryExtractRequest;
      const match = DATA_URL.exec(input.imageDataUrl);
      if (!match) {
        throw appError('INVALID_INPUT', 'JPG·PNG·WEBP 이미지만 올릴 수 있어요.', requestId);
      }
      const bytes = Buffer.byteLength(match[2], 'base64');
      if (bytes > 3 * 1024 * 1024) {
        throw appError('INVALID_INPUT', '이미지는 3MB 이하로 압축해 주세요.', requestId);
      }
      const access = await getTeacherAiAccess(profile.uid);
      if (access.mock) {
        throw appError(
          'AI_UNAVAILABLE',
          '이미지 읽기는 Gemini API 키를 연결한 뒤 사용할 수 있어요. 지문을 직접 붙여넣어 주세요.',
          requestId,
        );
      }

      await reserveQuota(profile.uid, 'teacher', false);

      const result = await callGemini({
        apiKey: access.apiKey,
        messages: [
          {
            role: 'system',
            content:
              '너는 교과서 페이지를 읽는 도우미다. 이미지에 보이는 설명문·표·그림 설명을 한국어로 그대로 옮긴다. 문제를 만들거나 답을 쓰지 않는다. 다른 말 없이 추출한 텍스트만 출력한다.',
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: '이미지에서 문제 제작에 필요한 설명문을 추출해 주세요. 문단과 줄바꿈을 최대한 유지하고, 보이지 않는 내용은 추측하지 마세요.',
              },
              { type: 'image_url', image_url: { url: input.imageDataUrl } },
            ],
          },
        ],
        sessionId: `factory-extract-${requestId}`,
        requestId,
        effort: 'low',
        temperature: 0.1,
        maxTokens: 4000,
        jsonMode: false,
        usageContext: { uid: profile.uid, kind: 'teacher', feature: 'factory_extract', classroomId: profile.classroomId ?? undefined },
      });

      const text = result.text
        .replace(/```[a-z]*/gi, '')
        .replace(/```/g, '')
        .trim()
        .slice(0, 20000);
      if (text.length < 10) throw appError('AI_EMPTY', undefined, requestId);

      logEvent({
        fn: 'factoryExtract',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { imageBytes: bytes, textLength: text.length },
      });

      return { text };
    } catch (error) {
      failCallable(error, { fn: 'factoryExtract', requestId, uid, startedAt });
    }
  },
);
