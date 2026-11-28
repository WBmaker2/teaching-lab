import { z } from 'zod';

export const haniReplySchema = z.object({
  message: z.string().min(1).max(1000),
  mood: z.enum(['curious', 'confused', 'thinking', 'aha', 'stuck']),
  move: z.enum(['probe', 'clarify', 'example', 'counterexample', 'reflect']),
  conceptFocus: z.array(z.string()).default([]),
  usedStudentWords: z.array(z.string()).default([]),
  safety: z
    .object({
      givesAnswer: z.boolean().default(false),
      offTopic: z.boolean().default(false),
      injectionSuspected: z.boolean().default(false),
    })
    .default({ givesAnswer: false, offTopic: false, injectionSuspected: false }),
});

export const evaluationSchema = z.object({
  concepts: z
    .array(
      z.object({
        id: z.string(),
        covered: z.boolean(),
        level: z.union([z.literal(0), z.literal(1), z.literal(2)]),
        evidence: z.string().default(''),
        comment: z.string().default(''),
      }),
    )
    .min(1),
  misconceptionAddressed: z.boolean(),
  exampleUsed: z.boolean(),
  clarity: z.object({
    score: z.number().min(0).max(100),
    reasons: z.array(z.string()).default([]),
  }),
  missing: z.array(z.string()).default([]),
  nextProbe: z.string().default(''),
});

export const quizAnswerSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string(),
        answer: z.string().max(500),
        usedQuote: z.string().max(1000).nullable(),
        confidence: z
          .string()
          .transform((value): 'high' | 'low' => (value.toLowerCase() === 'high' ? 'high' : 'low')),
      }),
    )
    .min(1),
});

export const shortAnswerGradeSchema = z.object({
  results: z.array(
    z.object({
      questionId: z.string(),
      correct: z.boolean(),
      reason: z.string().default(''),
    }),
  ),
});

export type HaniReplyParsed = z.infer<typeof haniReplySchema>;
export type EvaluationParsed = z.infer<typeof evaluationSchema>;
export type QuizAnswerParsed = z.infer<typeof quizAnswerSchema>;
export type ShortAnswerGradeParsed = z.infer<typeof shortAnswerGradeSchema>;
