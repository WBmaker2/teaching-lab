import { db } from '../shared/firebase';

/** 세션 문서와 하위 turns·teacherNotes·hints를 함께 삭제한다. */
export async function deleteSessionData(sessionId: string): Promise<void> {
  const sessionRef = db.doc(`teachingSessions/${sessionId}`);
  const [turns, notes, hints] = await Promise.all([
    sessionRef.collection('turns').get(),
    sessionRef.collection('teacherNotes').get(),
    sessionRef.collection('hints').get(),
  ]);
  const refs = [
    ...turns.docs.map((doc) => doc.ref),
    ...notes.docs.map((doc) => doc.ref),
    ...hints.docs.map((doc) => doc.ref),
    sessionRef,
  ];
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db.batch();
    for (const ref of refs.slice(i, i + 400)) batch.delete(ref);
    await batch.commit();
  }
}
