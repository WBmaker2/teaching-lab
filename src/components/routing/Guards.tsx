import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../app/providers';
import { HaniAvatar } from '../ui/HaniAvatar';
import { ClassPauseGate } from './ClassPauseGate';

export function LoadingScreen({ label = '수업을 준비하고 있어요' }: { label?: string }) {
  return (
    <div className="loading-screen">
      <div className="loading-screen__mark">
        <HaniAvatar decorative />
      </div>
      <p className="muted">{label}</p>
    </div>
  );
}

/**
 * 로그인/입장 직후에는 AuthProvider의 프로필 state가 아직 반영되지 않았을 수 있다.
 * 그 순간 바로 리다이렉트하면 방금 만든 프로필을 놓치므로, 한 번 더 읽고 기다린다.
 */
function useProfileProbe(shouldProbe: boolean): boolean {
  const { refreshProfile } = useAuth();
  const [probing, setProbing] = useState(false);
  const tried = useRef(false);

  useEffect(() => {
    if (!shouldProbe || tried.current) return;
    tried.current = true;
    setProbing(true);
    refreshProfile()
      .catch(() => undefined)
      .finally(() => setProbing(false));
  }, [shouldProbe, refreshProfile]);

  return shouldProbe && (!tried.current || probing);
}

export function RequireStudent({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  const probing = useProfileProbe(Boolean(user && !profile && !loading));

  if (loading || probing) return <LoadingScreen label="내 수업을 찾고 있어요" />;
  if (!user || !profile) return <Navigate to="/join" state={{ from: location.pathname }} replace />;
  if (profile.role === 'teacher' || profile.role === 'admin') return <Navigate to="/teacher" replace />;
  return <ClassPauseGate>{children}</ClassPauseGate>;
}

export function RequireTeacher({ children }: { children: ReactNode }) {
  const { user, profile, loading, signOutUser } = useAuth();
  const location = useLocation();
  const probing = useProfileProbe(Boolean(user && !profile && !loading));

  if (loading || probing) return <LoadingScreen label="선생님 화면을 열고 있어요" />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!profile) return <Navigate to="/login" replace />;
  if (profile.role === 'student') return <Navigate to="/student" replace />;
  if (profile.active === false) {
    return (
      <div className="center-screen">
        <div className="stack" style={{ maxWidth: 460, textAlign: 'center', alignItems: 'center' }}>
          <HaniAvatar mood="stuck" size="lg" decorative />
          <h1>선생님 이용이 중지되었어요</h1>
          <p className="muted">관리자에게 다시 허용을 요청해 주세요. 기존 학급과 수업 기록은 그대로 남아 있어요.</p>
          <button type="button" className="btn btn--primary" onClick={() => void signOutUser()}>
            로그아웃
          </button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
