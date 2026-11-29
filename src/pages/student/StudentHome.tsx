import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { HaniAvatar } from '../../components/ui/HaniAvatar';
import { Icon } from '../../components/ui/Icon';
import { Badge, ConceptChip, EmptyState, PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { NotebookPanel } from '../../components/student/NotebookPanel';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import { dateLabel, scoreBand, sessionStatusLabel } from '../../lib/profile';
import type { StudentNotebook, TeachingScenario, TeachingSession } from '../../../shared/contracts/teaching';

type ScenarioWithId = TeachingScenario & { id: string };
type SessionWithId = TeachingSession & { id: string };

function isScenarioOpen(scenario: ScenarioWithId): boolean {
  const now = Date.now();
  const from = scenario.availableFrom ? Date.parse(scenario.availableFrom) : NaN;
  const until = scenario.availableUntil ? Date.parse(scenario.availableUntil) : NaN;
  if (Number.isFinite(from) && now < from) return false;
  if (Number.isFinite(until) && now > until) return false;
  return true;
}

export function StudentHome() {
  const { profile } = useAuth();
  const location = useLocation();
  const [scenarios, setScenarios] = useState<ScenarioWithId[]>([]);
  const [sessions, setSessions] = useState<SessionWithId[]>([]);
  const [notebook, setNotebook] = useState<StudentNotebook | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [retentionDraft, setRetentionDraft] = useState('');
  const [retentionSaving, setRetentionSaving] = useState(false);
  const [retentionMessage, setRetentionMessage] = useState('');
  const [retentionError, setRetentionError] = useState('');

  useEffect(() => {
    if (!profile?.uid || !profile.classroomId) return;
    let active = true;
    setLoading(true);
    setError('');

    async function load() {
      try {
        const [scenarioSnap, sessionSnap, notebookSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'teachingScenarios'),
              where('classroomId', '==', profile!.classroomId),
              where('status', '==', 'published'),
              orderBy('updatedAt', 'desc'),
            ),
          ),
          getDocs(
            query(
              collection(db, 'teachingSessions'),
              where('studentUid', '==', profile!.uid),
              orderBy('startedAt', 'desc'),
              limit(12),
            ),
          ),
          getDoc(doc(db, 'studentNotebooks', profile!.uid)).catch(() => null),
        ]);
        if (!active) return;
        setScenarios(scenarioSnap.docs.map((doc) => ({ ...(doc.data() as TeachingScenario), id: doc.id })));
        setSessions(sessionSnap.docs.map((doc) => ({ ...(doc.data() as TeachingSession), id: doc.id })));
        setNotebook(notebookSnap?.exists() ? (notebookSnap.data() as StudentNotebook) : null);
      } catch {
        if (active) setError('수업 목록을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [profile, reloadKey]);

  useEffect(() => {
    if (location.hash === '#records' && !loading) {
      const id = window.requestAnimationFrame(() => {
        document.getElementById('records')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return () => window.cancelAnimationFrame(id);
    }
    return undefined;
  }, [location.hash, loading]);

  const openScenarios = scenarios.filter(isScenarioOpen);
  const featured = openScenarios[0];
  const activeSession = sessions.find((session) => session.status === 'teaching');
  const reviewSession = sessions.find(
    (session) =>
      session.status === 'report' &&
      Boolean(session.reviewAt) &&
      new Date(session.reviewAt!).getTime() <= Date.now() &&
      !session.retentionCompletedAt,
  );
  const misconception = featured?.misconceptions[0]?.statement.replace(/[.!?。]+$/, '') ?? '';
  const scenarioTitle = new Map(scenarios.map((scenario) => [scenario.id, scenario.title]));
  const rejoinCode = profile?.uid
    ? window.localStorage.getItem(`teaching-lab-rejoin-${profile.uid}`) ?? undefined
    : undefined;

  async function handleRetention() {
    if (!reviewSession || !retentionDraft.trim()) return;
    setRetentionSaving(true);
    setRetentionError('');
    setRetentionMessage('');
    try {
      await api.saveRetentionAnswer({ sessionId: reviewSession.id, text: retentionDraft.trim() });
      setSessions((previous) =>
        previous.map((session) =>
          session.id === reviewSession.id
            ? { ...session, retentionAnswer: retentionDraft.trim(), retentionCompletedAt: new Date().toISOString() }
            : session,
        ),
      );
      setRetentionMessage('복습 답변을 저장했어요. 선생님도 볼 수 있어요.');
      setRetentionDraft('');
    } catch (caught) {
      setRetentionError(toAppError(caught).message);
    } finally {
      setRetentionSaving(false);
    }
  }

  return (
    <div className="page">
      <SiteHeader mode="student" />
      <main className="page__main">
        <div className="container container--student">
          <div className="student-hero reveal">
            <HaniAvatar mood="curious" size="lg" float />
            <div>
              <h1>안녕, {profile?.label ?? '친구'}!</h1>
              <p>하니가 네 설명을 기다리고 있어요. 오늘은 무엇을 가르쳐 볼까요?</p>
            </div>
          </div>

          {!reviewSession && retentionMessage && (
            <div style={{ marginBottom: 18 }}>
              <Alert variant="info">{retentionMessage}</Alert>
            </div>
          )}

          {reviewSession && (
            <PaperCard tint="teal" className="retention-card reveal reveal--delay-1">
              <div className="row row--between" style={{ gap: 12, alignItems: 'flex-start' }}>
                <div>
                  <div className="eyebrow">다음 날 복습</div>
                  <h2 className="display" style={{ fontSize: '1.35rem', marginTop: 6 }}>
                    어제 배운 걸 다시 꺼내 볼까요?
                  </h2>
                  <p className="small muted" style={{ marginTop: 6 }}>
                    {scenarioTitle.get(reviewSession.scenarioId) ?? '지난 수업'}에서 배운 내용을 내 말로 다시 설명해 보세요.
                  </p>
                </div>
                <HaniAvatar mood="curious" decorative />
              </div>
              <div className="field" style={{ marginTop: 14 }}>
                <label htmlFor="retention-answer">기억나는 대로 설명하기</label>
                <textarea
                  id="retention-answer"
                  className="textarea"
                  rows={3}
                  value={retentionDraft}
                  onChange={(event) => setRetentionDraft(event.target.value)}
                  maxLength={1000}
                  placeholder="예: 전체를 더 많이 나눌수록 한 조각은 작아져요."
                />
              </div>
              {retentionError && <Alert>{retentionError}</Alert>}
              {retentionMessage && <Alert variant="info">{retentionMessage}</Alert>}
              <div className="row row--between" style={{ marginTop: 10 }}>
                <span className="tiny muted">{retentionDraft.length}/1000</span>
                <StickerButton
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={retentionSaving}
                  disabled={!retentionDraft.trim()}
                  onClick={handleRetention}
                >
                  복습 답변 저장
                </StickerButton>
              </div>
            </PaperCard>
          )}

          <div style={{ marginBottom: 22 }}>
            <NotebookPanel notebook={notebook} rejoinCode={rejoinCode} />
          </div>

          {error && (
            <div style={{ marginBottom: 18 }}>
              <Alert>{error}</Alert>
              <button type="button" className="btn btn--sm" style={{ marginTop: 10 }} onClick={() => setReloadKey((key) => key + 1)}>
                다시 불러오기
              </button>
            </div>
          )}

          {loading ? (
            <PaperCard>
              <p className="muted">오늘의 수업을 불러오고 있어요.</p>
            </PaperCard>
          ) : featured ? (
            <PaperCard className="lesson-card reveal reveal--delay-1">
              <span className="tape" aria-hidden="true" />
              <div className="lesson-card__top">
                <div>
                  <div className="row" style={{ gap: 6, marginBottom: 6 }}>
                    <Badge tone="teal" noDot>
                      {featured.subject} · {featured.grade}학년
                    </Badge>
                    <Badge tone="sun" noDot>
                      오늘의 수업
                    </Badge>
                  </div>
                  <h2>{featured.title}</h2>
                  <div className="lesson-card__meta chip-row">
                    {featured.keyConcepts.slice(0, 3).map((concept) => (
                      <ConceptChip key={concept.id} label={concept.label} />
                    ))}
                  </div>
                </div>
                <div className="lesson-card__stamp">하니가 기다려요</div>
              </div>

              <div className="bubble-row" style={{ margin: '6px 0 4px' }}>
                <HaniAvatar mood="confused" decorative />
                <div className="bubble bubble--hani">
                  {misconception
                    ? `나는 “${misconception}”라고 생각해. 네가 왜 그런지 설명해 줄래?`
                    : '오늘 배운 걸 내가 이해할 수 있게 설명해 줄래?'}
                </div>
              </div>

              <p className="lesson-card__desc" style={{ marginTop: 14 }}>
                {featured.topic} · 약 {featured.estimatedMinutes ?? 20}분 · 설명 4~8번
              </p>

              <div className="lesson-card__foot">
                <div className="row" style={{ gap: 6 }}>
                  <Icon name="clock" width={16} height={16} />
                  <span className="small muted">중간에 나가도 내 기록에서 이어서 할 수 있어요.</span>
                </div>
                {activeSession ? (
                  <Link
                    to={`/student/session/${activeSession.id}`}
                    className="btn btn--primary btn--lg btn-pulse"
                  >
                    하던 설명 이어서 하기
                    <Icon name="arrow-right" width={19} height={19} />
                  </Link>
                ) : (
                  <Link
                    to={`/student/lesson/${featured.id}`}
                    className="btn btn--primary btn--lg btn-pulse"
                  >
                    수업 시작하기
                    <Icon name="arrow-right" width={19} height={19} />
                  </Link>
                )}
              </div>
            </PaperCard>
          ) : (
            <PaperCard>
              <EmptyState
                icon={<HaniAvatar decorative />}
                title="오늘의 수업이 아직 없어요"
                action={<Link to="/join" className="btn btn--sm">학급 코드 다시 확인</Link>}
              >
                선생님이 수업을 공개하면 이곳에 나타나요. 잠시 기다려 주세요.
              </EmptyState>
            </PaperCard>
          )}

          {openScenarios.length > 1 && (
            <section style={{ marginTop: 30 }}>
              <h2 className="display" style={{ fontSize: '1.35rem', marginBottom: 12 }}>
                우리 반 다른 수업
              </h2>
              <div className="record-list">
                {openScenarios.slice(1).map((scenario) => (
                  <div key={scenario.id} className="record-item">
                    <div className="record-item__main">
                      <div className="record-item__title">{scenario.title}</div>
                      <div className="record-item__meta">
                        {scenario.subject} · {scenario.topic}
                      </div>
                    </div>
                    <Link to={`/student/lesson/${scenario.id}`} className="btn btn--sm">
                      시작
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section id="records" style={{ marginTop: 34, scrollMarginTop: 90 }}>
            <div className="row row--between" style={{ marginBottom: 12 }}>
              <h2 className="display" style={{ fontSize: '1.35rem' }}>
                내 기록
              </h2>
              <span className="tiny muted">최근 12개</span>
            </div>
            {sessions.length === 0 ? (
              <PaperCard>
                <EmptyState
                  icon={<Icon name="note" width={26} height={26} />}
                  title="아직 수업 기록이 없어요"
                >
                  첫 수업을 마치면 하니의 이해도와 내 설명의 좋은 점이 여기에 쌓여요.
                </EmptyState>
              </PaperCard>
            ) : (
              <div className="record-list">
                {sessions.map((session) => {
                  const after = session.understanding?.after;
                  const band = typeof after === 'number' ? scoreBand(after) : null;
                  return (
                    <Link
                      key={session.id}
                      to={
                        session.status === 'report'
                          ? `/student/session/${session.id}/report`
                          : `/student/session/${session.id}`
                      }
                      className="record-item"
                    >
                      <div className="record-item__main">
                        <div className="record-item__title">
                          {scenarioTitle.get(session.scenarioId) ?? '오늘의 수업'}
                        </div>
                        <div className="record-item__meta">
                          {dateLabel(session.startedAt)} · 설명 {session.turnCount ?? 0}번
                        </div>
                      </div>
                      <div className="row" style={{ gap: 8 }}>
                        {band && <span className="tiny muted">{band.label}</span>}
                        <Badge tone={session.status === 'report' ? 'teal' : 'sun'}>
                          {sessionStatusLabel(session.status)}
                        </Badge>
                        <Icon name="chevron-right" width={16} height={16} />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <div className="row" style={{ gap: 8, marginTop: 28, justifyContent: 'center' }}>
            <Icon name="shield" width={15} height={15} />
            <span className="tiny muted">친구의 기록은 볼 수 없어요. 내 성장만 볼 수 있어요.</span>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
