import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { signInAnonymously, signInWithCustomToken, signOut } from 'firebase/auth';
import { SiteHeader } from '../components/layout/SiteShell';
import { Alert } from '../components/ui/Alert';
import { HaniAvatar } from '../components/ui/HaniAvatar';
import { Icon } from '../components/ui/Icon';
import { PaperCard } from '../components/ui/PaperCard';
import { StickerButton } from '../components/ui/StickerButton';
import { useAuth } from '../app/providers';
import { auth } from '../lib/firebase';
import { api } from '../lib/functions';
import { AppError, toAppError } from '../lib/errors';

const NICKNAME_PATTERN = /^[가-힣a-zA-Z0-9 ]{2,10}$/;

export function Join() {
  const { profile, loading, refreshProfile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const from = (location.state as { from?: string } | null)?.from ?? '/student';
  const queryCode = searchParams.get('code')?.toUpperCase() ?? '';

  const [code, setCode] = useState(queryCode || (import.meta.env.DEV ? 'DEMO01' : ''));
  const [nickname, setNickname] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [notice, setNotice] = useState('');
  const [consent, setConsent] = useState(false);
  const [mode, setMode] = useState<'join' | 'rejoin'>('join');
  const [rejoinCode, setRejoinCode] = useState('');

  const isTeacher = profile?.role === 'teacher' || profile?.role === 'admin';
  const alreadyJoined = profile?.role === 'student' && Boolean(profile.classroomId);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice('');

    const normalizedCode = code.trim().toUpperCase();
    const normalizedNickname = nickname.trim().replace(/\s+/g, ' ');
    if (!/^[A-Z0-9]{4,12}$/.test(normalizedCode)) {
      setNotice('학급 코드는 영문과 숫자 4~12자리예요.');
      return;
    }
    if (!NICKNAME_PATTERN.test(normalizedNickname)) {
      setNotice('별명은 한글·영문·숫자로 2~10글자까지 쓸 수 있어요.');
      return;
    }
    if (!consent) {
      setNotice('개인정보 수집·이용 안내를 확인하고 동의해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        await signOut(auth);
      }
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const result = await api.joinClass({ code: normalizedCode, nickname: normalizedNickname, consent });
      if (result.rejoinCode && auth.currentUser) {
        window.localStorage.setItem(`teaching-lab-rejoin-${auth.currentUser.uid}`, result.rejoinCode);
      }
      await refreshProfile();
      navigate(from || '/student', { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRejoin(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice('');
    const normalized = rejoinCode.trim().toUpperCase().replace(/[\s-]/g, '');
    if (normalized.length < 6) {
      setNotice('이어하기 코드를 8자리로 입력해 주세요.');
      return;
    }
    setSubmitting(true);
    try {
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        await signOut(auth);
      }
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const result = await api.rejoinWithCode({ code: normalized });
      await signInWithCustomToken(auth, result.token);
      if (auth.currentUser) {
        window.localStorage.setItem(`teaching-lab-rejoin-${auth.currentUser.uid}`, normalized);
      }
      await refreshProfile();
      navigate('/student', { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLeave() {
    await signOutUser();
    setError(null);
  }

  if (loading) {
    return (
      <div className="page">
        <SiteHeader mode="landing" />
        <div className="center-screen">
          <p className="muted">입장 정보를 확인하고 있어요.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <SiteHeader mode="landing" />
      <main className="page__main">
        <div className="container">
          <div className="join-layout">
            <div>
              <PaperCard className="join-card reveal">
                <span className="tape" aria-hidden="true" />
                {isTeacher ? (
                  <>
                    <h1>선생님 계정이에요</h1>
                    <p className="muted" style={{ marginBottom: 18 }}>
                      학생으로 입장하려면 먼저 로그아웃해 주세요.
                    </p>
                    <div className="row">
                      <Link to="/teacher" className="btn btn--primary">
                        교사 대시보드로
                      </Link>
                      <button type="button" className="btn btn--ghost" onClick={handleLeave}>
                        로그아웃
                      </button>
                    </div>
                  </>
                ) : alreadyJoined ? (
                  <>
                    <h1>이미 입장했어요</h1>
                    <p className="muted" style={{ marginBottom: 6 }}>
                      {profile?.classroomName ?? '학급'}에서 <strong>{profile?.label}</strong> 이름으로 수업 중이에요.
                    </p>
                    <div className="row" style={{ marginTop: 18 }}>
                      <Link to="/student" className="btn btn--primary btn-pulse">
                        내 수업으로 가기
                        <Icon name="arrow-right" width={18} height={18} />
                      </Link>
                      <button type="button" className="btn btn--ghost" onClick={handleLeave}>
                        다른 이름으로 입장
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="eyebrow">학생 입장</span>
                    <h1 style={{ marginTop: 10 }}>
                      {mode === 'rejoin' ? '기기를 바꿔도 이어서 해요' : '하니의 선생님이 되어 볼까요?'}
                    </h1>
                    <p className="muted" style={{ marginBottom: 14 }}>
                      {mode === 'rejoin'
                        ? '전에 저장해 둔 8자리 이어하기 코드를 입력하면 같은 기록으로 돌아와요.'
                        : '선생님이 알려 준 학급 코드와 내 별명을 입력해요. 구글 계정은 필요 없어요.'}
                    </p>
                    <div className="row" style={{ gap: 6, marginBottom: 18 }}>
                      <button
                        type="button"
                        className={`btn btn--sm${mode === 'join' ? ' btn--primary' : ''}`}
                        onClick={() => setMode('join')}
                      >
                        학급 코드로 입장
                      </button>
                      <button
                        type="button"
                        className={`btn btn--sm${mode === 'rejoin' ? ' btn--primary' : ''}`}
                        onClick={() => setMode('rejoin')}
                      >
                        이어하기 코드로 입장
                      </button>
                    </div>

                    {notice && (
                      <div style={{ marginBottom: 14 }}>
                        <Alert variant="sun">{notice}</Alert>
                      </div>
                    )}
                    {error && (
                      <div style={{ marginBottom: 14 }}>
                        <Alert requestId={error.requestId}>{error.message}</Alert>
                      </div>
                    )}

                    <form
                      className="stack"
                      onSubmit={handleRejoin}
                      noValidate
                      style={{ display: mode === 'rejoin' ? undefined : 'none' }}
                    >
                      <div className="field">
                        <label htmlFor="rejoin-code">이어하기 코드</label>
                        <input
                          id="rejoin-code"
                          className="input input--code"
                          value={rejoinCode}
                          onChange={(event) => setRejoinCode(event.target.value.toUpperCase())}
                          placeholder="예: ABCD2345"
                          autoComplete="one-time-code"
                          maxLength={16}
                          aria-describedby="rejoin-code-help"
                        />
                        <span className="field__hint" id="rejoin-code-help">
                          기기를 바꿀 때 저장해 둔 8자리 코드를 입력해요.
                        </span>
                      </div>
                      <StickerButton
                        type="submit"
                        variant="primary"
                        size="lg"
                        block
                        pulse
                        loading={submitting}
                        disabled={!rejoinCode.trim()}
                        iconAfter="arrow-right"
                      >
                        {submitting ? '기록을 불러오는 중' : '이어서 하기'}
                      </StickerButton>
                    </form>

                    <form
                      className="stack"
                      onSubmit={handleSubmit}
                      noValidate
                      style={{ display: mode === 'join' ? undefined : 'none' }}
                    >
                      <div className="field">
                        <label htmlFor="class-code">학급 코드</label>
                        <input
                          id="class-code"
                          className="input input--code"
                          value={code}
                          onChange={(event) => setCode(event.target.value.toUpperCase())}
                          placeholder="DEMO01"
                          autoComplete="off"
                          inputMode="text"
                          maxLength={12}
                          aria-describedby="class-code-help"
                          required
                        />
                        <span className="field__hint" id="class-code-help">
                          선생님이 알려 준 코드를 입력해요.
                          {import.meta.env.DEV && ' 체험용 코드는 DEMO01이에요.'}
                        </span>
                      </div>
                      <div className="field">
                        <label htmlFor="nickname">내 별명</label>
                        <input
                          id="nickname"
                          className="input"
                          value={nickname}
                          onChange={(event) => setNickname(event.target.value)}
                          placeholder="예: 분수탐험가"
                          autoComplete="nickname"
                          maxLength={10}
                          aria-describedby="nickname-help"
                          required
                        />
                        <span className="field__hint" id="nickname-help">
                          실명 대신 별명을 써요. 같은 학급에서 같은 별명은 쓸 수 없어요.
                        </span>
                      </div>
                      <label className="consent-check">
                        <input
                          type="checkbox"
                          checked={consent}
                          onChange={(event) => setConsent(event.target.checked)}
                        />
                        <span>
                          <Link to="/privacy" className="link-button" target="_blank" rel="noreferrer">
                            개인정보 수집·이용 안내
                          </Link>
                          를 확인했고, 수업 기록 저장에 동의해요.
                        </span>
                      </label>
                      <StickerButton
                        type="submit"
                        variant="primary"
                        size="lg"
                        block
                        pulse
                        loading={submitting}
                        disabled={!consent}
                        iconAfter="arrow-right"
                      >
                        {submitting ? '입장하는 중' : '수업 입장하기'}
                      </StickerButton>
                    </form>

                    <p
                      className="tiny muted"
                      style={{ marginTop: 16, display: mode === 'join' ? undefined : 'none' }}
                    >
                      계속하면 수업 기록 저장에 필요한 최소 정보(별명, 학급, 대화 기록)만 수집하는 데 동의하게 돼요.
                    </p>
                  </>
                )}
              </PaperCard>
            </div>

            <aside className="join-aside reveal reveal--delay-1">
              <div className="join-aside__bubble">
                <HaniAvatar mood="curious" size="lg" float />
                <div className="bubble bubble--hani">
                  안녕! 나는 하니야. 오늘은 분모가 크면 분수가 크다고 생각해. 네가 왜 그런지 설명해 줄래?
                </div>
              </div>
              <PaperCard tint="sun">
                <div className="stack" style={{ gap: 10 }}>
                  <div className="row" style={{ gap: 10 }}>
                    <Icon name="message" width={19} height={19} />
                    <strong className="small">설명은 4번부터 마칠 수 있어요</strong>
                  </div>
                  <div className="row" style={{ gap: 10 }}>
                    <Icon name="book" width={19} height={19} />
                    <strong className="small">하니는 정답을 말하지 않아요</strong>
                  </div>
                  <div className="row" style={{ gap: 10 }}>
                    <Icon name="target" width={19} height={19} />
                    <strong className="small">쪽지시험은 내 설명과 배운 개념을 함께 봐요</strong>
                  </div>
                </div>
              </PaperCard>
              <p className="tiny muted">
                학생 계정에는 이메일·실명을 저장하지 않아요. 수업 기록은 기본 30일 뒤 지워져요.
              </p>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
