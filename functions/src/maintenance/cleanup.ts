import { onSchedule } from 'firebase-functions/v2/scheduler';
import { Timestamp } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { REGION } from '../shared/options';
import { deleteSessionData } from '../teaching/deleteData';

/**
 * 대화 보존 기간(기본 30일)이 지난 세션을 매일 04:00 KST에 삭제한다.
 * 원본 이미지·프롬프트는 저장하지 않으며, 세션·턴·교사 메모만 지운다.
 */
export const cleanupOldSessions = onSchedule(
  {
    region: REGION,
    timeZone: 'Asia/Seoul',
    schedule: 'every day 04:00',
    timeoutSeconds: 540,
    memory: '512MiB',
    maxInstances: 1,
  },
  async () => {
    const parsed = Number(process.env.TRANSCRIPT_RETENTION_DAYS);
    const days = Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
    const cutoff = Timestamp.fromMillis(Date.now() - days * 24 * 60 * 60 * 1000);
    let deleted = 0;

    for (let round = 0; round < 10; round += 1) {
      const snap = await db
        .collection('teachingSessions')
        .where('startedAt', '<', cutoff)
        .limit(200)
        .get();
      if (snap.empty) break;
      for (const doc of snap.docs) {
        await deleteSessionData(doc.id);
        deleted += 1;
      }
      if (snap.size < 200) break;
    }

    // 탭을 닫아 projectorEnd를 호출하지 못한 시범 세션도 6시간 뒤 정리한다.
    let deletedProjectors = 0;
    const projectorCutoff = Timestamp.fromMillis(Date.now() - 6 * 60 * 60 * 1000);
    for (let round = 0; round < 5; round += 1) {
      const snap = await db
        .collection('teachingSessions')
        .where('projector', '==', true)
        .where('startedAt', '<', projectorCutoff)
        .limit(200)
        .get();
      if (snap.empty) break;
      for (const doc of snap.docs) {
        await deleteSessionData(doc.id);
        deletedProjectors += 1;
      }
      if (snap.size < 200) break;
    }

    console.log(
      JSON.stringify({
        severity: 'INFO',
        fn: 'cleanupOldSessions',
        deleted,
        deletedProjectors,
        retentionDays: days,
        cutoff: cutoff.toDate().toISOString(),
      }),
    );
  },
);
