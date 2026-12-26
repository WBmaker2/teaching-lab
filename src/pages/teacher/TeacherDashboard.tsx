import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { HaniAvatar } from '../../components/ui/HaniAvatar';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, PaperCard } from '../../components/ui/PaperCard';
import { ClassInsights } from '../../components/teacher/ClassInsights';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import { dateLabel, scoreBand, sessionStatusLabel } from '../../lib/profile';
import type { AiKeyStatusResponse } from '../../../shared/contracts/teacher';
import type { TeachingScenario, TeachingSession } from '../../../shared/contracts/teaching';

interface ClassroomData {
  name: string;
  code: string;
  grade: number;
  memberCount?: number;
  memberLimit?: number;
}

export function TeacherDashboard() {
  const { profile } = useAuth();
  const [classroom, setClassroom] = useState<ClassroomData | null>(null);
  const [scenarios, setScenarios] = useState<(TeachingScenario & { id: string })[]>([]);
  const [sessions, setSessions] = useState<(TeachingSession & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const [live, setLive] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');
  const [paused, setPaused] = useState(false);
  const [pauseSaving, setPauseSaving] = useState(false);
  const [pauseError, setPauseError] = useState('');
  const [aiKeyStatus, setAiKeyStatus] = useState<AiKeyStatusResponse | null>(null);

  useEffect(() => {
    if (!profile || profile.role !== 'teacher') return undefined;
    let active = true;
    api
      .aiKeyStatus()
      .then((result) => {
        if (active) setAiKeyStatus(result);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [profile]);

  useEffect(() => {
    if (!profile?.classroomId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');

    async function load() {
      try {
        const [classroomSnap, scenarioSnap] = await Promise.all([
          getDoc(doc(db, 'classrooms', profile!.classroomId!)),
          getDocs(query(collection(db, 'teachingScenarios'), where('classroomId', '==', profile!.classroomId))),
        ]);
        if (!active) return;
        if (classroomSnap.exists()) setClassroom(classroomSnap.data() as ClassroomData);
        const scenarioList = scenarioSnap.docs
          .map((item) => ({ ...(item.data() as TeachingScenario), id: item.id }))
          .sort((a, b) => a.title.localeCompare(b.title));
        setScenarios(scenarioList);
      } catch {
        if (active) setError('학급 정보를 불러오지 못했어요.');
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
    if (!profile?.classroomId) return undefined;
    setLive(false);
    const q = query(
      collection(db, 'teachingSessions'),
      where('classroomId', '==', profile.classroomId),
      orderBy('startedAt', 'desc'),
      limit(100),
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setSessions(
          snap.docs
            .map((item) => ({ ...(item.data() as TeachingSession), id: item.id }))
            .filter((session) => !session.preview && !session.projector),
        );
        setLive(true);
      },
      () => {
        setLive(false);
      },
    );
    return unsubscribe;
  }, [profile?.classroomId, reloadKey]);

  useEffect(() => {
    if (!profile?.classroomId) return undefined;
    return onSnapshot(
      doc(db, 'classroomLive', profile.classroomId),
      (snap) => setPaused(snap.data()?.paused === true),
      () => setPaused(false),
    );
  }, [profile?.classroomId]);

  async function handlePauseToggle() {
    setPauseSaving(true);
    setPauseError('');
    try {
      const result = await api.setClassPause({ paused: !paused });
      setPaused(result.paused);
    } catch (caught) {
      setPauseError(toAppError(caught).message);
    } finally {
      setPauseSaving(false);
    }
  }

  const completed = sessions.filter((session) => session.status === 'report').length;
  const active = sessions.filter((session) => session.status !== 'report').length;
  const completionRate = sessions.length ? Math.round((completed / sessions.length) * 100) : 0;
  const averageAfter = (() => {
    const values = sessions
      .filter((session) => session.status === 'report' && typeof session.understanding?.after === 'number')
      .map((session) => Number(session.understanding?.after));
    return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
  })();
  const fallbackCount = sessions.filter(
    (session) =>
      (session.flags?.includes('ai_fallback') || session.provisional) &&
      !session.teacherReview?.approved,
  ).length;
  const titleById = new Map(scenarios.map((scenario) => [scenario.id, scenario.title]));
  const visibleSessions = sessions.filter((session) => {
    if (filter === 'active') return session.status !== 'report';
    if (filter === 'done') return session.status === 'report';
    return true;
  });

  async function copyCode() {
    if (!classroom) return;
    try {
      await navigator.clipboard.writeText(classroom.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="page">
      <SiteHeader mode="teacher" />
      <main className="page__main">
        <div className="container container--teacher">
          <div className="teacher-head reveal">
            <div>
              <span className="eyebrow">교사 대시보드</span>
              <h1 style={{ marginTop: 8 }}>{classroom?.name ?? '우리 학급'}</h1>
              <p>
                {profile?.displayName ?? '선생님'} · 학생이 설명한 수업 기록을 확인합니다.
              </p>
            </div>
            <div className="row">
              <Link to="/teacher/scenarios/new" className="btn btn--primary btn-pulse btn--sm">
                <Icon name="pencil" width={16} height={16} />
                시나리오 만들기
              </Link>
              <Link to="/teacher/settings" className="btn btn--sm">
                <Icon name="settings" width={16} height={16} />
                설정
              </Link>
              <button
                type="button"
                className={`btn btn--sm${paused ? ' btn--coral' : ''}`}
                onClick={handlePauseToggle}
                disabled={pauseSaving}
              >
                <Icon name={paused ? 'check' : 'clock'} width={16} height={16} />
                {pauseSaving ? '처리 중' : paused ? '전체 재개' : '전체 일시정지'}
              </button>
              <button type="button" className="btn btn--sm" onClick={() => setReloadKey((key) => key + 1)}>
                <Icon name="refresh" width={16} height={16} />
                새로고침
              </button>
            </div>
          </div>

          {error && (
            <div style={{ marginBottom: 18 }}>
              <Alert>{error}</Alert>
            </div>
          )}
          {pauseError && (
            <div style={{ marginBottom: 18 }}>
              <Alert>{pauseError}</Alert>
            </div>
          )}
          {aiKeyStatus && !aiKeyStatus.configured && !aiKeyStatus.mockMode && (
            <div style={{ marginBottom: 18 }}>
              <Alert variant="sun">
                Gemini API 키가 연결되지 않았어요. AI 수업과 문제 생성을 쓰려면 먼저 키를 연결해 주세요.{' '}
                <Link to="/teacher/settings" className="btn btn--primary btn--sm btn-pulse">
                  Gemini 키 연결하기
                </Link>
              </Alert>
            </div>
          )}

          {!profile?.classroomId ? (
            <PaperCard>
              <EmptyState
                icon={<HaniAvatar decorative />}
                title="아직 연결된 학급이 없어요"
                action={
                  <Link to="/teacher/settings" className="btn btn--sm">
                    설정 보기
                  </Link>
                }
              >
                학급 연결과 시나리오 배포는 다음 단계에서 열려요. 학생은 학급 코드로 입장할 수 있어요.
              </EmptyState>
            </PaperCard>
          ) : loading ? (
            <PaperCard>
              <p className="muted">학급 기록을 모으고 있어요.</p>
            </PaperCard>
          ) : (
            <>
              <div className="stat-grid">
                <div className="stat-card">
                  <div className="stat-card__label">학생 수</div>
                  <div className="stat-card__value">{classroom?.memberCount ?? 0}</div>
                  <div className="stat-card__sub">정원 {classroom?.memberLimit ?? 40}명</div>
                </div>
                <div className="stat-card">
                  <div className="stat-card__label">공개한 수업</div>
                  <div className="stat-card__value">{scenarios.filter((item) => item.status === 'published').length}</div>
                  <div className="stat-card__sub">전체 {scenarios.length}개</div>
                </div>
                <div className="stat-card">
                  <div className="stat-card__label">진행 중</div>
                  <div className="stat-card__value">{active}</div>
                  <div className="stat-card__sub">최근 100개 세션 · {live ? '실시간' : '연결 중'}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-card__label">완료율</div>
                  <div className="stat-card__value">{completionRate}%</div>
                  <div className="stat-card__sub">평균 이해도 {averageAfter}점</div>
                </div>
                <div className="stat-card">
                  <div className="stat-card__label">교사 확인 필요</div>
                  <div className="stat-card__value">{fallbackCount}</div>
                  <div className="stat-card__sub">AI 폴백·잠정 결과</div>
                </div>
              </div>

              <div className="teacher-grid">
                <PaperCard>
                  <div className="row row--between" style={{ marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
                    <h2 className="display" style={{ fontSize: '1.3rem' }}>
                      수업 라이브 보드
                    </h2>
                    <div className="row" style={{ gap: 6 }}>
                      <Badge tone={live ? 'teal' : 'muted'}>{live ? '실시간 연결' : '연결 중'}</Badge>
                      {(['all', 'active', 'done'] as const).map((value) => (
                        <button
                          key={value}
                          type="button"
                          className={`btn btn--sm${filter === value ? ' btn--primary' : ''}`}
                          onClick={() => setFilter(value)}
                        >
                          {value === 'all' ? '전체' : value === 'active' ? '진행 중' : '완료'}
                        </button>
                      ))}
                    </div>
                  </div>
                  {visibleSessions.length === 0 ? (
                    <EmptyState
                      icon={<Icon name="chart" width={26} height={26} />}
                      title={filter === 'active' ? '지금 진행 중인 수업이 없어요' : '아직 학생 세션이 없어요'}
                    >
                      학생이 학급 코드로 입장해 첫 수업을 시작하면 이곳에 기록이 쌓여요.
                    </EmptyState>
                  ) : (
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>학생</th>
                            <th>수업</th>
                            <th>상태</th>
                            <th>설명</th>
                            <th>마지막 활동</th>
                            <th>이해도</th>
                            <th>확인</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleSessions.map((session) => {
                            const after = session.understanding?.after;
                            const needsReview =
                              (session.flags?.includes('ai_fallback') || session.provisional) &&
                              !session.teacherReview?.approved;
                            return (
                              <tr key={session.id}>
                                <td>{session.studentLabel}</td>
                                <td>{titleById.get(session.scenarioId) ?? '수업'}</td>
                                <td>
                                  <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                                    <Badge tone={session.status === 'report' ? 'teal' : 'sun'}>
                                      {sessionStatusLabel(session.status)}
                                    </Badge>
                                    {needsReview && <Badge tone="coral">잠정</Badge>}
                                  </div>
                                </td>
                                <td className="num">{session.turnCount ?? 0}/8</td>
                                <td className="tiny muted">{dateLabel(session.updatedAt ?? session.startedAt)}</td>
                                <td className="num">
                                  {typeof after === 'number' ? `${after} · ${scoreBand(after).stars}단계` : '—'}
                                </td>
                                <td>
                                  <Link to={`/teacher/sessions/${session.id}`} className="link-button">
                                    보기
                                  </Link>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="tiny muted" style={{ marginTop: 12 }}>
                    각 세션의 ‘보기’에서 대화 전문·루브릭 근거·교사 메모를 확인할 수 있어요.
                  </p>
                </PaperCard>

                <div className="stack">
                  <PaperCard tint="teal">
                    <div className="row row--between" style={{ marginBottom: 8 }}>
                      <h2 className="display" style={{ fontSize: '1.2rem' }}>
                        학급 초대 코드
                      </h2>
                      <Badge tone="teal" noDot>
                        사용 중
                      </Badge>
                    </div>
                    <div className="row" style={{ gap: 10 }}>
                      <span className="mono" style={{ fontSize: '1.8rem', fontWeight: 700, letterSpacing: '0.14em' }}>
                        {classroom?.code ?? '—'}
                      </span>
                      <button type="button" className="btn btn--sm" onClick={copyCode}>
                        {copied ? '복사됨' : '복사'}
                      </button>
                    </div>
                    <p className="small muted" style={{ marginTop: 8 }}>
                      학생에게 이 코드를 알려 주세요. 학생은 별명으로 입장해요.
                    </p>
                  </PaperCard>

                  <PaperCard>
                    <h2 className="display" style={{ fontSize: '1.2rem', marginBottom: 10 }}>
                      다음 단계
                    </h2>
                    <div className="stack" style={{ gap: 10 }}>
                      <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                        <Icon name="check" width={17} height={17} style={{ color: 'var(--success)', marginTop: 3 }} />
                        <span className="small">학생 입장 · 설명 세션 · 쪽지시험 · 결과 리포트</span>
                      </div>
                      <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                        <Icon name="check" width={17} height={17} style={{ color: 'var(--success)', marginTop: 3 }} />
                        <span className="small">세션 상세 리포트 · 시나리오 빌더</span>
                      </div>
                      <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                        <Icon name="check" width={17} height={17} style={{ color: 'var(--success)', marginTop: 3 }} />
                        <span className="small">문제 제작소 · JSON/CSV 내보내기</span>
                      </div>
                      <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                        <Icon name="target" width={17} height={17} style={{ color: 'var(--ink-soft)', marginTop: 3 }} />
                        <span className="small muted">30명 파일럿 · App Check · 접근성 점검</span>
                      </div>
                    </div>
                    <Link to="/teacher/factory" className="btn btn--sm btn--block" style={{ marginTop: 12 }}>
                      문제 제작소 열기
                    </Link>
                  </PaperCard>

                  <PaperCard tint="sun">
                    <div className="row row--between" style={{ marginBottom: 6 }}>
                      <h2 className="display" style={{ fontSize: '1.15rem' }}>
                        공개한 수업
                      </h2>
                      <Link to="/teacher/scenarios" className="link-button tiny">
                        전체 보기
                      </Link>
                    </div>
                    {scenarios.length === 0 ? (
                      <p className="small muted">아직 공개한 수업이 없어요.</p>
                    ) : (
                      <div className="stack" style={{ gap: 8 }}>
                        {scenarios.map((scenario) => (
                          <div key={scenario.id} className="row row--between" style={{ gap: 8 }}>
                            <span className="small">{scenario.title}</span>
                            <Badge tone={scenario.status === 'published' ? 'teal' : 'muted'}>
                              {scenario.status === 'published' ? '공개' : '초안'}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </PaperCard>
                </div>
              </div>

              <div style={{ marginTop: 18 }}>
                <ClassInsights sessions={sessions} titleById={titleById} />
              </div>
            </>
          )}
        </div>
      </main>
      <SiteFooter teacher />
    </div>
  );
}
