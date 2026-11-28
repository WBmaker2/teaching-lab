import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebase';
import { appError } from './errors';
import { checkBudget } from './usage';
import { kstDate } from './time';

function limitFor(kind: 'student' | 'teacher'): number {
  const raw = process.env[kind === 'student' ? 'STUDENT_DAILY_CALL_LIMIT' : 'TEACHER_DAILY_CALL_LIMIT'];
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : kind === 'student' ? 40 : 100;
}

/**
 * 사용자별 일일 AI 호출 쿼터. 트랜잭션으로 원자적으로 증가시킨다.
 * 실패한 호출도 횟수에 포함한다. (어뷰즈 방지)
 * 목 AI 모드에서는 실제 비용이 없으므로 쿼터·예산을 쓰지 않는다.
 */
export async function reserveQuota(uid: string, kind: 'student' | 'teacher', mock: boolean): Promise<void> {
  if (mock) return;

  await checkBudget();

  const date = kstDate();
  const limit = limitFor(kind);
  const ref = db.doc(`aiUsage/${uid}_${date}`);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = snap.exists ? Number(snap.data()?.count ?? 0) : 0;
    if (used >= limit) {
      throw appError('QUOTA_EXCEEDED');
    }
    tx.set(
      ref,
      {
        uid,
        date,
        kind,
        count: used + 1,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
}
