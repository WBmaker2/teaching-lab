import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { SiteHeader, SiteFooter } from '../components/layout/SiteShell';
import { Alert } from '../components/ui/Alert';
import { HaniAvatar } from '../components/ui/HaniAvatar';
import { Icon } from '../components/ui/Icon';
import { PaperCard } from '../components/ui/PaperCard';
import { StickerButton } from '../components/ui/StickerButton';
import { useAuth } from '../app/providers';
import { auth } from '../lib/firebase';
import { api } from '../lib/functions';
import { AppError, toAppError } from '../lib/errors';

function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.6V6.7H1.4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.4 6.7l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z"
      />
    </svg>
  );
}

export function Login() {
  const { user, profile, loading, refreshProfile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [working, setWorking] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (
      !loading &&
      profile &&
      (profile.role === 'teacher' || profile.role === 'admin') &&
      profile.active !== false
    ) {
      navigate(from || (profile.role === 'admin' ? '/teacher/admin' : '/teacher'), { replace: true });
    }
  }, [loading, profile, navigate, from]);

  async function handleGoogleLogin() {
    setError(null);
    setNotice('');
    setWorking(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      const result = await api.teacherSignIn({});
      await refreshProfile();
      navigate(from || (result.profile.role === 'admin' ? '/teacher/admin' : '/teacher'), {
        replace: true,
      });
    } catch (caught) {
      const code = (caught as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setNotice('로그인 창을 닫았어요. 다시 시도해 주세요.');
      } else if (code === 'auth/popup-blocked') {
        setNotice('브라우저가 로그인 창을 막았어요. 팝업을 허용해 주세요.');
      } else if (code === 'auth/operation-not-allowed') {
        setNotice('선생님 Google 로그인이 아직 켜지지 않았어요. Firebase Console에서 Google 로그인을 사용 설정해 주세요.');
      } else if (code === 'auth/unauthorized-domain') {
        setNotice('이 주소는 승인된 도메인이 아니에요. Firebase Console의 승인된 도메인을 확인해 주세요.');
      } else if (code === 'auth/network-request-failed') {
        setNotice('네트워크가 불안정해요. 연결을 확인하고 다시 시도해 주세요.');
      } else {
        setError(toAppError(caught));
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleSwitchAccount() {
    await signOutUser();
    setError(null);
    setNotice('다른 Google 계정으로 로그인해 주세요.');
  }

  const signedInButNotTeacher = Boolean(user && !profile && !loading);

  return (
    <div className="page">
      <SiteHeader mode="landing" />
      <main className="page__main">
        <div className="container">
          <div className="login-card">
            <PaperCard className="reveal">
              <div className="row" style={{ gap: 14, marginBottom: 18 }}>
                <HaniAvatar mood="aha" />
                <div>
                  <span className="eyebrow">교사 로그인</span>
                  <h1 style={{ marginTop: 6 }}>선생님, 반가워요</h1>
                </div>
              </div>
              <p className="muted" style={{ marginBottom: 22 }}>
                Google 계정으로 로그인하면 학급 대시보드로 이동해요. 승인된 교사만 들어올 수 있어요.
              </p>

              {notice && (
                <div style={{ marginBottom: 14 }}>
                  <Alert variant="info">{notice}</Alert>
                </div>
              )}
              {error && (
                <div style={{ marginBottom: 14 }}>
                  <Alert requestId={error.requestId}>{error.message}</Alert>
                </div>
              )}
              {signedInButNotTeacher && (
                <div style={{ marginBottom: 14 }}>
                  <Alert variant="sun">
                    로그인은 됐지만 교사 프로필이 없어요. 승인 목록을 확인하거나 학생으로 입장해 주세요.
                  </Alert>
                </div>
              )}
              {!loading && profile && profile.active === false && (
                <div style={{ marginBottom: 14 }}>
                  <Alert variant="sun">
                    이용이 중지된 계정이에요. 관리자에게 다시 허용을 요청해 주세요.
                  </Alert>
                </div>
              )}

              <div className="stack">
                <StickerButton
                  type="button"
                  variant="primary"
                  size="lg"
                  block
                  loading={working}
                  onClick={handleGoogleLogin}
                  iconAfter="arrow-right"
                >
                  Google로 로그인
                </StickerButton>
                <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
                  <GoogleMark />
                  <span className="tiny muted">Google 계정의 이메일만 교사 확인에 사용해요.</span>
                </div>
                {user && (
                  <button type="button" className="link-button" onClick={handleSwitchAccount}>
                    다른 Google 계정으로 로그인
                  </button>
                )}
              </div>

              <div style={{ marginTop: 24, paddingTop: 18, borderTop: '1.5px dashed var(--line)' }}>
                <div className="row row--between">
                  <span className="small muted">학생이신가요?</span>
                  <Link to="/join" className="btn btn--sm btn--outline">
                    학급 코드로 입장
                    <Icon name="arrow-right" width={16} height={16} />
                  </Link>
                </div>
              </div>
            </PaperCard>

            <div className="row" style={{ gap: 8, marginTop: 16, justifyContent: 'center' }}>
              <Icon name="lock" width={15} height={15} />
              <span className="tiny muted">AI 키는 서버에만 보관되고 브라우저로 내려오지 않아요.</span>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
