import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { signInAnonymously, signOut } from 'firebase/auth';
import { SiteHeader, SiteFooter } from '../components/layout/SiteShell';
import { Alert } from '../components/ui/Alert';
import { HaniAvatar } from '../components/ui/HaniAvatar';
import { Icon } from '../components/ui/Icon';
import { Modal } from '../components/ui/Modal';
import { PaperCard } from '../components/ui/PaperCard';
import { StickerButton } from '../components/ui/StickerButton';
import { useAuth } from '../app/providers';
import { auth } from '../lib/firebase';
import { api } from '../lib/functions';
import { AppError, toAppError } from '../lib/errors';
import type { AiKeyCheckResponse } from '../../shared/contracts/teacher';

const AI_STUDIO_URL = 'https://aistudio.google.com/apikey';

export function Login() {
  const { profile, loading, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [modalOpen, setModalOpen] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [working, setWorking] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<AiKeyCheckResponse | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  useEffect(() => {
    if (!loading && profile && profile.role === 'teacher') {
      navigate(from || '/teacher', { replace: true });
    }
  }, [loading, profile, navigate, from]);

  const trimmedKey = apiKey.trim();
  const keyReady = trimmedKey.length >= 20 && !/\s/.test(trimmedKey);

  function openKeyModal() {
    setError(null);
    setCheckResult(null);
    setModalOpen(true);
  }

  function closeKeyModal() {
    if (working || checking) return;
    setModalOpen(false);
    setError(null);
    setCheckResult(null);
  }

  async function ensureLoginAuth() {
    if (auth.currentUser && (!auth.currentUser.isAnonymous || profile?.role === 'student')) {
      await signOut(auth);
    }
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
  }

  async function handleCheckKey() {
    if (!keyReady || checking || working) return;
    setChecking(true);
    setError(null);
    setCheckResult(null);
    try {
      await ensureLoginAuth();
      const result = await api.aiKeyCheck({ apiKey: trimmedKey });
      setCheckResult(result);
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setChecking(false);
    }
  }

  async function handleKeySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!keyReady || working || checking) return;
    setWorking(true);
    setError(null);
    try {
      await ensureLoginAuth();
      await api.teacherKeySignIn({ apiKey: trimmedKey });
      await refreshProfile();
      setApiKey('');
      setCheckResult(null);
      setModalOpen(false);
      navigate(from || '/teacher', { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setWorking(false);
    }
  }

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
                  <span className="eyebrow">선생님 시작</span>
                  <h1 style={{ marginTop: 6 }}>선생님, 반가워요</h1>
                </div>
              </div>
              <p className="muted" style={{ marginBottom: 22 }}>
                제미나이 API key를 입력하면 선생님 대시보드가 열려요. 키는 암호화해 서버에만 보관하고 브라우저로 다시
                내려보내지 않아요.
              </p>

              <div className="stack">
                <StickerButton
                  type="button"
                  variant="primary"
                  size="lg"
                  block
                  pulse
                  onClick={openKeyModal}
                  iconAfter="arrow-right"
                >
                  제미나이 API key 입력
                </StickerButton>
                <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
                  <Icon name="shield" width={15} height={15} />
                  <span className="tiny muted">AI Studio에서 발급받은 Gemini API key를 사용해요.</span>
                </div>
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
              <span className="tiny muted">선생님이 연결한 AI 키는 암호화해 서버에만 보관되고 브라우저로 내려오지 않아요.</span>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />

      <Modal
        open={modalOpen}
        onClose={closeKeyModal}
        title="제미나이 API key 입력"
        footer={
          <button type="button" className="btn btn--sm" onClick={closeKeyModal} disabled={working || checking}>
            닫기
          </button>
        }
      >
        <div className="stack" style={{ gap: 14 }}>
          <p className="small muted" style={{ margin: 0 }}>
            아직 키가 없다면 아래 버튼으로 AI Studio API key 발급 페이지를 열어 새 키를 만드세요.
            발급받은 키를 아래 입력칸에 붙여넣으면 선생님 대시보드가 열려요.
          </p>

          <a
            href={AI_STUDIO_URL}
            target="_blank"
            rel="noreferrer"
            className="btn btn--primary btn--block"
          >
            AI Studio에서 API key 발급받기
            <Icon name="arrow-right" width={18} height={18} />
          </a>
          <p className="tiny muted" style={{ margin: 0 }}>
            버튼을 누르면 AI Studio API key 발급 페이지가 새 탭에서 열려요. 키는 Google 계정의 사용량에 따라
            청구되며, 무료 등급으로도 사용할 수 있어요.
          </p>

          {error && <Alert requestId={error.requestId}>{error.message}</Alert>}
          {checkResult && (
            <Alert variant={checkResult.ok ? 'info' : 'sun'}>
              {checkResult.ok
                ? `연결이 확인되었어요 · ${checkResult.message}${checkResult.mock ? '' : ` (${checkResult.latencyMs}ms)`}`
                : `연결을 확인하지 못했어요 · ${checkResult.message}`}
            </Alert>
          )}

          <form className="stack" onSubmit={handleKeySubmit} noValidate style={{ gap: 12 }}>
            <div className="field">
              <label htmlFor="login-gemini-key">제미나이 API key</label>
              <input
                id="login-gemini-key"
                className="input"
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                value={apiKey}
                onChange={(event) => {
                  setApiKey(event.target.value);
                  setCheckResult(null);
                  setError(null);
                }}
                placeholder="AIza..."
                maxLength={300}
                disabled={working || checking}
                autoFocus
              />
              <p className="field__hint">
                AI Studio에서 만든 키를 그대로 붙여넣고, 필요하면 <strong>연결 확인</strong>으로 먼저 테스트해 보세요.
              </p>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={handleCheckKey}
                disabled={!keyReady || checking || working}
              >
                {checking ? '연결 확인 중' : '연결 확인'}
              </button>
              <StickerButton
                type="submit"
                variant="primary"
                pulse={keyReady && !working && !checking}
                loading={working}
                disabled={!keyReady || working || checking}
                style={{ flex: 1 }}
              >
                키 확인하고 시작하기
              </StickerButton>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
