import { useEffect, useState, type ReactNode } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { HaniAvatar } from '../ui/HaniAvatar';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';

export function ClassPauseGate({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [paused, setPaused] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!profile?.classroomId) {
      setPaused(false);
      return undefined;
    }
    const unsubscribe = onSnapshot(
      doc(db, 'classroomLive', profile.classroomId),
      (snap) => {
        const data = snap.data();
        setPaused(data?.paused === true);
        setMessage(typeof data?.message === 'string' ? data.message : '');
      },
      () => {
        setPaused(false);
      },
    );
    return unsubscribe;
  }, [profile?.classroomId]);

  return (
    <>
      {children}
      {paused && (
        <div className="class-pause" role="alertdialog" aria-modal="true" aria-label="선생님이 수업을 잠시 멈췄어요">
          <div className="class-pause__card">
            <HaniAvatar mood="thinking" size="lg" float />
            <h2 className="display">잠깐 쉬어 갈까요?</h2>
            <p>{message || '선생님이 수업을 잠시 멈췄어요. 다시 시작할 때까지 기다려 주세요.'}</p>
            <span className="tiny muted">선생님이 다시 시작하면 화면이 돌아와요.</span>
          </div>
        </div>
      )}
    </>
  );
}
