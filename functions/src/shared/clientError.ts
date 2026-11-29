import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { db } from './firebase';
import { appError, newRequestId } from './errors';
import { logEvent } from './logger';
import { BASE_OPTIONS } from './options';
import { parseInput } from './validate';
import { failCallable } from './callable';
import type { ClientErrorReportRequest, ClientErrorReportResponse } from '../../../shared/contracts/teacher';

export const logClientError = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 10 },
  async (request): Promise<ClientErrorReportResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      if (!uid) throw appError('UNAUTHENTICATED', undefined, requestId);
      const input = parseInput(
        z.object({
          message: z.string().trim().min(1).max(500),
          stack: z.string().max(4000).optional(),
          url: z.string().max(500).optional(),
          userAgent: z.string().max(500).optional(),
        }),
        request.data,
      ) as ClientErrorReportRequest;
      await db.collection('clientErrors').add({
        uid,
        message: input.message,
        stack: input.stack ?? '',
        url: input.url ?? '',
        userAgent: input.userAgent ?? '',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });
      logEvent({
        fn: 'logClientError',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        code: 'CLIENT_ERROR',
      });
      return { logged: true };
    } catch (error) {
      failCallable(error, { fn: 'logClientError', requestId, uid, startedAt });
    }
  },
);
