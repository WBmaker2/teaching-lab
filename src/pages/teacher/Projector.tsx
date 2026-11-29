import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { ChatBubble, TypingDots } from '../../components/ui/ChatBubble';
import { HaniAvatar } from '../../components/ui/HaniAvatar';
import { Icon } from '../../components/ui/Icon';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import type { AppError } from '../../lib/errors';
import type { TeachingStartResponse } from '../../../shared/contracts/classroom';

interface ProjectorTurn {
  id: string;
  role: 'hani' | 'student';
  text: string;
}

export function Projector() {
  const { scenarioId } = useParams<{ scenarioId: string }>();
  const navigate = useNavigate();
  const [sessionId, setSessionId] = useState('');
  const [scenario, setScenario] = useState<TeachingStartResponse['scenario'] | null>(null);
  const [turns, setTurns] = useState<ProjectorTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [turnCount, setTurnCount] = useState(0);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const endingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const startedForRef = useRef<string | null>(null);
  const startPromiseRef = useRef<Promise<TeachingStartResponse> | null>(null);

  useEffect(() => {
    if (!scenarioId) return undefined;
    if (startedForRef.current !== scenarioId) {
      startedForRef.current = scenarioId;
      startPromiseRef.current = api.projectorStart({ scenarioId });
    }
    let active = true;
    startPromiseRef.current
      ?.then((result) => {
        if (!active) return;
        setSessionId(result.sessionId);
        setScenario(result.scenario);
        setTurns([{ id: 't000-hani', role: 'hani', text: result.hani.message }]);
      })
      .catch((caught) => {
        if (active) setError(toAppError(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scenarioId]);

  useEffect(() => {
    if (!sessionId) return undefined;
    const mountedAt = Date.now();
    return () => {
      // 끝내기 버튼을 누르지 않고 화면을 나가도 2초 이상 사용한 세션은 정리한다.
      if (!endingRef.current && Date.now() - mountedAt > 2_000) {
        void api.projectorEnd({ sessionId }).catch(() => undefined);
      }
    };
  }, [sessionId]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [turns, sending]);

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !sessionId || sending) return;
    setSending(true);
    setError(null);
    setDraft('');
    const nextIndex = turnCount + 1;
    try {
      const result = await api.teachingReply({ sessionId, turnIndex: nextIndex, message: text });
      setTurns((previous) => [
        ...previous,
        { id: `t${String(nextIndex).padStart(3, '0')}-student`, role: 'student', text },
        { id: `t${String(nextIndex).padStart(3, '0')}-hani`, role: 'hani', text: result.hani.message },
      ]);
      setTurnCount(result.turnCount);
    } catch (caught) {
      setError(toAppError(caught));
      setDraft(text);
    } finally {
      setSending(false);
    }
  }

  async function handleEnd() {
    if (endingRef.current) return;
    endingRef.current = true;
    setEnding(true);
    try {
      if (sessionId) await api.projectorEnd({ sessionId });
    } catch {
      // 세션이 이미 정리되었거나 네트워크가 끊겨도 화면은 닫는다.
    } finally {
      navigate('/teacher/scenarios', { replace: true });
    }
  }

  if (loading) {
    return (
      <div className="projector-page projector-page--loading">
        <HaniAvatar mood="thinking" size="xl" float />
        <h1 className="display">프로젝터를 준비하고 있어요</h1>
      </div>
    );
  }

  if (!scenario || !sessionId) {
    return (
      <div className="projector-page projector-page--loading">
        <Alert requestId={error?.requestId}>{error?.message ?? '프로젝터를 열 수 없어요.'}</Alert>
        <button type="button" className="btn btn--primary" onClick={() => navigate('/teacher/scenarios')}>
          시나리오 목록으로
        </button>
      </div>
    );
  }

  return (
    <div className="projector-page">
      <header className="projector-header">
        <div>
          <span className="eyebrow">프로젝터 모드 · 교사 시범</span>
          <h1 className="display">{scenario.title}</h1>
          <p>{scenario.topic}</p>
        </div>
        <div className="projector-header__actions">
          <span className="tiny muted">설명 {turnCount}번</span>
          <button type="button" className="btn btn--sm" onClick={handleEnd} disabled={ending}>
            <Icon name="close" width={16} height={16} />
            {ending ? '정리 중' : '끝내기'}
          </button>
        </div>
      </header>

      <main className="projector-chat" ref={scrollRef}>
        <div className="projector-chat__inner">
          {turns.map((turn) => (
            <ChatBubble key={turn.id} role={turn.role} text={turn.text} name={turn.role === 'hani' ? '하니' : '선생님'} />
          ))}
          {sending && <TypingDots label="하니가 생각하고 있어요" />}
        </div>
      </main>

      <footer className="projector-footer">
        <div className="projector-footer__inner">
          {error && <Alert requestId={error.requestId}>{error.message}</Alert>}
          <form className="composer" onSubmit={handleSend}>
            <div className="composer__inner">
              <label className="sr-only" htmlFor="projector-message">
                하니에게 시범 설명 쓰기
              </label>
              <textarea
                id="projector-message"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="학생들에게 보여 줄 시범 설명을 입력하세요."
                maxLength={1000}
                rows={1}
                disabled={sending}
              />
              <button type="submit" className="btn btn--primary composer__send" disabled={!draft.trim() || sending}>
                <Icon name="send" width={19} height={19} />
              </button>
            </div>
          </form>
          <p className="tiny muted">이 화면은 교사 시범용이에요. 학생 기록·이해도에는 포함되지 않습니다.</p>
        </div>
      </footer>
    </div>
  );
}
