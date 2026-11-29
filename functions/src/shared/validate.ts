import { z } from 'zod';
import { appError } from './errors';

const nickname = z
  .string()
  .trim()
  .min(2, '별명은 2글자 이상이어야 해요.')
  .max(10, '별명은 10글자까지 쓸 수 있어요.')
  .regex(/^[가-힣a-zA-Z0-9 ]+$/, '별명에는 한글, 영문, 숫자만 쓸 수 있어요.');

export const joinClassSchema = z.object({
  code: z.string().trim().min(4).max(12),
  nickname,
  consent: z.boolean().optional(),
});

export const teachingStartSchema = z.object({
  scenarioId: z.string().trim().min(1).max(128),
  selfRating: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  preAnswers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(40),
        answer: z.string().trim().max(500),
      }),
    )
    .max(5)
    .optional(),
});

export const teachingReplySchema = z.object({
  sessionId: z.string().trim().min(1).max(128),
  turnIndex: z.number().int().min(1).max(8),
  message: z.string().trim().min(1).max(1000),
});

export const teachingFinishSchema = z.object({
  sessionId: z.string().trim().min(1).max(128),
});

export const teachingRetrySchema = z.object({
  sessionId: z.string().trim().min(1).max(128),
});

export function parseInput<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    throw appError('INVALID_INPUT', first?.message || undefined);
  }
  return result.data;
}
