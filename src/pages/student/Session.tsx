import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { Alert } from '../../components/ui/Alert';
import { ChatBubble, TypingDots } from '../../components/ui/ChatBubble';
import { HaniAvatar } from '../../components/ui/HaniAvatar';
import { Icon } from '../../components/ui/Icon';
import { ConceptChip } from '../../components/ui/PaperCard';
import { Modal } from '../../components/ui/Modal';
import { StickerButton } from '../../components/ui/StickerButton';
import { LoadingScreen } from '../../components/routing/Guards';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { compareTurnIds } from '../../../shared/turnOrder';
import type {
  HaniMood,
  HaniMove,
  TeachingScenario,
  TeachingSession,
  TeachingTurn,
} from '../../../shared/contracts/teaching';

type SessionWithId = TeachingSession & { id: string };
type ScenarioWithId = TeachingScenario & { id: string };
type ConceptState = 'idle' | 'mentioned' | 'strong';

function pad(index: number): string {
  return String(index).padStart(3, '0');
}

function conceptState(keywords: string[], texts: string[]): ConceptState {
  const joined = texts.join(' ');
  const matched = keywords.filter((keyword) => joined.includes(keyword));
  if (matched.length >= 2 && joined.length > 40) return 'strong';
  if (matched.length >= 1) return 'mentioned';
  return 'idle';
}

export function Session() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [session, setSession] = useState<SessionWithId | null>(null);
  const [scenario, setScenario] = useState<ScenarioWithId | null>(null);
  const [turns, setTurns] = useState<TeachingTurn[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingText, setPendingText] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const sendingRef = useRef(false);
  const autoOpenedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!sessionId || !user) return;
    let active = true;
    setLoading(true);
    setLoadError('');

    async function load() {
      try {
        const sessionSnap = await getDoc(doc(db, 'teachingSessions', sessionId!));
        if (!active) return;
        if (!sessionSnap.exists()) {
          setLoadError('수업을 찾을 수 없어요.');
          return;
        }
        const data = { ...(sessionSnap.data() as TeachingSession), id: sessionSnap.id };
        if (data.studentUid !== user!.uid) {
          setLoadError('이 수업에 접근할 수 없어요.');
          return;
        }
        if (data.status === 'report') {
          navigate(`/student/session/${data.id}/report`, { replace: true });
          return;
        }
        setSession(data);

        const [scenarioSnap, turnsSnap] = await Promise.all([
          getDoc(doc(db, 'teachingScenarios', data.scenarioId)),
          getDocs(collection(db, 'teachingSessions', data.id, 'turns')),
        ]);
        if (!active) return;
        if (scenarioSnap.exists()) {
          setScenario({ ...(scenarioSnap.data() as TeachingScenario), id: scenarioSnap.id });
        }
        const loadedTurns = turnsSnap.docs
          .map((item) => ({ ...(item.data() as TeachingTurn), id: item.id }))
          .sort((a, b) => compareTurnIds(a.id, b.id));
        setTurns(loadedTurns);
      } catch {
        if (active) setLoadError('수업을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [sessionId, user, navigate]);

  const turnCount = session?.turnCount ?? 0;
  const canFinish = turnCount >= 4;
  const atLimit = turnCount >= 8;
  const studentTexts = turns.filter((turn) => turn.role === 'student').map((turn) => turn.text);
  const latestHani = [...turns].reverse().find((turn) => turn.role === 'hani');

  useEffect(() => {
    if (turnCount === 8 && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setConfirmOpen(true);
    }
  }, [turnCount]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollTo({ top: element.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
  }, [turns.length, sending, pendingText, loading]);

  function resizeTextarea() {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 140)}px`;
  }

  async function handleSend(event?: FormEvent) {
    event?.preventDefault();
    const text = draft.trim();
    if (!text || !session || sendingRef.current || finishing || atLimit) return;

    const nextIndex = turnCount + 1;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    setPendingText(text);
    setDraft('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    try {
      const result = await api.teachingReply({
        sessionId: session.id,
        turnIndex: nextIndex,
        message: text,
      });
      setTurns((previous) => {
        const next: TeachingTurn[] = [
          ...previous,
          { id: `t${pad(nextIndex)}-student`, role: 'student', text },
          {
            id: `t${pad(nextIndex)}-hani`,
            role: 'hani',
            text: result.hani.message,
            mood: result.hani.mood as HaniMood,
            move: result.hani.move as HaniMove,
          },
        ];
        return next.sort((a, b) => compareTurnIds(a.id, b.id));
      });
      setSession((previous) =>
        previous
          ? {
              ...previous,
              turnCount: result.turnCount,
              status: result.canFinish ? 'teaching' : previous.status,
            }
          : previous,
      );
    } catch (caught) {
      setError(toAppError(caught));
      setDraft(text);
    } finally {
      sendingRef.current = false;
      setSending(false);
      setPendingText('');
      window.requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }

  async function handleFinish() {
    if (!session) return;
    setFinishing(true);
    setError(null);
    try {
      await api.teachingFinish({ sessionId: session.id });
      setConfirmOpen(false);
      navigate(`/student/session/${session.id}/quiz`);
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setFinishing(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSend();
    }
  }

  if (loading) return <LoadingScreen label="하니가 들어오고 있어요" />;

  if (loadError || !session) {
    return (
      <div className="session-page">
        <main className="session-scroll">
          <div className="container container--student" style={{ paddingTop: 60 }}>
            <Alert>{loadError || '수업을 열 수 없어요.'}</Alert>
            <div className="row" style={{ marginTop: 18 }}>
              <Link to="/student" className="btn btn--primary">
                내 수업으로
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="session-page">
      <header className="session-header">
        <div className="container container--student">
          <div className="session-header__inner">
            <Link to="/student" className="btn btn--ghost btn--sm" aria-label="수업에서 나가기">
              <Icon name="arrow-left" width={16} height={16} />
              나가기
            </Link>
            <div className="session-header__title">
              <h1 className="session-header__title-text">{scenario?.title ?? '분수의 크기 비교'}</h1>
              <span>{scenario?.topic ?? '하니에게 내 말로 설명해요'}</span>
            </div>
            <div className="turn-progress" aria-label={`설명 ${turnCount}번, 최대 8번`}>
              {Array.from({ length: 8 }, (_, index) => {
                const number = index + 1;
                return (
                  <span
                    key={number}
                    className={`turn-progress__dot${number <= turnCount ? ' is-done' : number === turnCount + 1 ? ' is-current' : ''}`}
                  />
                );
              })}
              <span className="tiny mono" style={{ marginLeft: 4 }}>
                {turnCount}/8
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="session-scroll" ref={scrollRef}>
        <div className="container container--student session-content">
          <div className="chat-list">
            <div className="chat-date-divider">오늘의 수업</div>
            {turns.map((turn) => (
              <ChatBubble
                key={turn.id}
                role={turn.role}
                text={turn.text}
                mood={turn.mood}
                move={turn.move}
                name={turn.role === 'student' ? profile?.label : '하니'}
              />
            ))}
            {pendingText && (
              <ChatBubble role="student" text={pendingText} name={profile?.label} />
            )}
            {sending && <TypingDots label="하니가 네 설명을 듣고 있어요" />}
          </div>

          <div className="sr-only" aria-live="polite">
            {latestHani ? `하니: ${latestHani.text}` : ''}
          </div>

          {scenario && studentTexts.length > 0 && (
            <div className="concept-strip" aria-label="내 설명에 나온 개념">
              <span className="concept-strip__label">내 설명에 나온 개념</span>
              {scenario.keyConcepts.map((concept) => (
                <ConceptChip
                  key={concept.id}
                  label={concept.label}
                  state={conceptState(concept.keywords?.length ? concept.keywords : [concept.label], studentTexts)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      <footer className="session-footer">
        <div className="container container--student">
          {error && !confirmOpen && (
            <div className="session-error">
              <Alert requestId={error.requestId}>{error.message}</Alert>
            </div>
          )}
          <form className="composer" onSubmit={handleSend}>
            <div className="composer__inner">
              <label className="sr-only" htmlFor="student-message">
                하니에게 내 설명 쓰기
              </label>
              <textarea
                id="student-message"
                ref={textareaRef}
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  resizeTextarea();
                }}
                onKeyDown={handleKeyDown}
                placeholder={atLimit ? '설명을 8번 채웠어요. 하니의 시험을 볼까요?' : '하니에게 내 말로 설명해 보세요.'}
                maxLength={1000}
                rows={1}
                disabled={sending || finishing || atLimit}
                aria-describedby="composer-help"
              />
              <button
                type="submit"
                className="btn btn--primary composer__send"
                disabled={!draft.trim() || sending || finishing || atLimit}
                aria-label="설명 보내기"
              >
                <Icon name="send" width={19} height={19} />
              </button>
            </div>
            <div className="composer__meta" id="composer-help">
              <span>
                {draft.length}/1000 · Enter 전송, Shift+Enter 줄바꿈
              </span>
              <div className="composer__actions">
                {!canFinish && <span>4번 설명하면 마칠 수 있어요</span>}
                {(canFinish || atLimit) && (
                  <button
                    type="button"
                    className={`btn btn--coral btn--sm composer__finish${atLimit ? '' : ' btn-pulse'}`}
                    onClick={() => setConfirmOpen(true)}
                    disabled={sending || finishing}
                  >
                    {atLimit ? '설명을 다 했어요 · 시험 보기' : '설명 마치기'}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </footer>

      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!finishing) setConfirmOpen(false);
        }}
        title="하니의 쪽지시험을 볼까요?"
        footer={
          <>
            <StickerButton
              type="button"
              variant="ghost"
              onClick={() => setConfirmOpen(false)}
              disabled={finishing}
            >
              조금 더 설명하기
            </StickerButton>
            <StickerButton
              type="button"
              variant="primary"
              pulse={!finishing}
              loading={finishing}
              onClick={handleFinish}
            >
              {finishing ? '하니가 시험 보는 중' : '하니 시험 보기'}
            </StickerButton>
          </>
        }
      >
        <div className="stack">
          <div className="row" style={{ gap: 12 }}>
            <HaniAvatar mood="thinking" size="lg" float />
            <div>
              <p>
                지금까지 <strong>{turnCount}번</strong> 설명했어요.
                {atLimit ? ' 8번을 모두 채웠어요.' : ' 지금 마치면 하니는 이 설명만 보고 시험을 봐요.'}
              </p>
              <p className="small muted" style={{ marginTop: 4 }}>
                하니의 답에 근거가 없으면 정답으로 인정하지 않아요.
              </p>
            </div>
          </div>
          {scenario && (
            <div className="chip-row">
              {scenario.keyConcepts.map((concept) => (
                <ConceptChip
                  key={concept.id}
                  label={concept.label}
                  state={conceptState(concept.keywords?.length ? concept.keywords : [concept.label], studentTexts)}
                />
              ))}
            </div>
          )}
          <div className="alert alert--sun">
            <span className="alert__icon" aria-hidden="true">i</span>
            <div>시험을 보면 이번 설명은 마무리돼요. 결과를 본 뒤 내 기록에서 확인할 수 있어요.</div>
          </div>
          {error && <Alert requestId={error.requestId}>{error.message}</Alert>}
          {finishing && (
            <p className="small muted" aria-live="polite">
              하니가 내 설명을 읽고 3문제를 푸는 중이에요. 잠시만 기다려 주세요.
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
