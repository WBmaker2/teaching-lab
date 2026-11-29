import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { kstMonth } from '../shared/time';
import { monthlyBudgetLimit } from '../shared/usage';
import type {
  UsageSummaryRequest,
  UsageSummaryResponse,
  UsageDayRow,
  UsageFeatureRow,
  UsageSessionRow,
} from '../../../shared/contracts/teacher';

function addToMap<T extends { calls: number; costUsd: number }>(
  map: Map<string, T>,
  key: string,
  calls: number,
  costUsd: number,
  factory: () => T,
): void {
  const current = map.get(key) ?? factory();
  current.calls += calls;
  current.costUsd += costUsd;
  map.set(key, current);
}

export const teacherUsageSummary = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<UsageSummaryResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) {
        return {
          days: 30,
          calls: 0,
          costUsd: 0,
          promptTokens: 0,
          completionTokens: 0,
          monthCostUsd: 0,
          monthBudgetUsd: monthlyBudgetLimit(),
          byDay: [],
          byFeature: [],
          bySession: [],
        };
      }
      const input = parseInput(
        z.object({ days: z.number().int().min(1).max(90).optional() }),
        request.data ?? {},
      ) as UsageSummaryRequest;
      const days = input.days ?? 30;
      const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const snap = await db
        .collection('aiUsageEvents')
        .where('classroomId', '==', profile.classroomId)
        .where('createdAt', '>=', start)
        .limit(2000)
        .get();

      let calls = 0;
      let costUsd = 0;
      let promptTokens = 0;
      let completionTokens = 0;
      const byDay = new Map<string, UsageDayRow>();
      const byFeature = new Map<string, UsageFeatureRow>();
      const bySession = new Map<string, UsageSessionRow>();

      for (const doc of snap.docs) {
        const data = doc.data();
        const docCalls = 1;
        const docCost = Number(data.costUsd ?? 0);
        calls += docCalls;
        costUsd += docCost;
        promptTokens += Number(data.promptTokens ?? 0);
        completionTokens += Number(data.completionTokens ?? 0);
        const createdAt = data.createdAt as { toDate?: () => Date } | undefined;
        const date = typeof createdAt?.toDate === 'function' ? createdAt.toDate().toISOString().slice(0, 10) : 'unknown';
        addToMap(byDay, date, docCalls, docCost, () => ({ date, calls: 0, costUsd: 0 }));
        const feature = String(data.feature ?? 'unknown');
        addToMap(byFeature, feature, docCalls, docCost, () => ({ feature, calls: 0, costUsd: 0 }));
        const sessionId = String(data.sessionId ?? 'unknown');
        const isTeachingSession =
          !sessionId.startsWith('factory-') &&
          !sessionId.startsWith('scenario-') &&
          !sessionId.startsWith('ai-health-');
        if (isTeachingSession) {
          addToMap(bySession, sessionId, docCalls, docCost, () => ({ sessionId, calls: 0, costUsd: 0 }));
        }
      }

      const budgetSnap = await db.doc('system/aiBudget').get();
      const budget = budgetSnap.exists ? budgetSnap.data() ?? {} : {};
      const monthCostUsd = budget.month === kstMonth() ? Number(budget.costUsd ?? 0) : 0;

      const sortByDate = (a: UsageDayRow, b: UsageDayRow) => a.date.localeCompare(b.date);
      const sortByCost = (a: { costUsd: number }, b: { costUsd: number }) => b.costUsd - a.costUsd;

      logEvent({
        fn: 'teacherUsageSummary',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { classroomId: profile.classroomId, days, calls },
      });

      return {
        days,
        calls,
        costUsd: Math.round(costUsd * 1_000_000) / 1_000_000,
        promptTokens,
        completionTokens,
        monthCostUsd: Math.round(monthCostUsd * 1_000_000) / 1_000_000,
        monthBudgetUsd: monthlyBudgetLimit(),
        byDay: [...byDay.values()].sort(sortByDate),
        byFeature: [...byFeature.values()].sort(sortByCost),
        bySession: [...bySession.values()].sort(sortByCost).slice(0, 20),
      };
    } catch (error) {
      failCallable(error, { fn: 'teacherUsageSummary', requestId, uid, startedAt });
    }
  },
);
