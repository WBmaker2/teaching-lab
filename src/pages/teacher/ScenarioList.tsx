import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, PaperCard } from '../../components/ui/PaperCard';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { dateLabel, toDate } from '../../lib/profile';
import type { TeachingScenario } from '../../../shared/contracts/teaching';

type ScenarioWithId = TeachingScenario & { id: string };

export function ScenarioList() {
  const { profile } = useAuth();
  const [scenarios, setScenarios] = useState<ScenarioWithId[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!profile?.classroomId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');

    getDocs(query(collection(db, 'teachingScenarios'), where('classroomId', '==', profile.classroomId)))
      .then((snap) => {
        if (!active) return;
        const list = snap.docs
          .map((doc) => ({ ...(doc.data() as TeachingScenario), id: doc.id }))
          .sort((a, b) => (toDate(b.updatedAt)?.getTime() ?? 0) - (toDate(a.updatedAt)?.getTime() ?? 0));
        setScenarios(list);
      })
      .catch(() => {
        if (active) setError('시나리오 목록을 불러오지 못했어요.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [profile?.classroomId, reloadKey]);

  return (
    <div className="page">
      <SiteHeader mode="teacher" />
      <main className="page__main">
        <div className="container container--teacher">
          <div className="teacher-head">
            <div>
              <span className="eyebrow">시나리오</span>
              <h1 style={{ marginTop: 8 }}>수업 시나리오</h1>
              <p>하니에게 가르칠 개념과 오개념, 쪽지시험을 만듭니다.</p>
            </div>
            <div className="row">
              <button type="button" className="btn btn--sm" onClick={() => setReloadKey((key) => key + 1)}>
                <Icon name="refresh" width={16} height={16} />
                새로고침
              </button>
              <Link to="/teacher/scenarios/new" className="btn btn--primary btn-pulse">
                <Icon name="pencil" width={17} height={17} />새 시나리오
              </Link>
            </div>
          </div>

          {error && (
            <div style={{ marginBottom: 18 }}>
              <Alert>{error}</Alert>
            </div>
          )}

          {!profile?.classroomId ? (
            <PaperCard>
              <EmptyState
                icon={<Icon name="book" width={26} height={26} />}
                title="학급이 아직 없어요"
                action={
                  <Link to="/teacher/settings" className="btn btn--primary btn-pulse">
                    학급 만들기
                  </Link>
                }
              >
                학급을 만들면 시나리오를 저장하고 학생에게 공개할 수 있어요.
              </EmptyState>
            </PaperCard>
          ) : loading ? (
            <PaperCard>
              <p className="muted">시나리오를 불러오고 있어요.</p>
            </PaperCard>
          ) : scenarios.length === 0 ? (
            <PaperCard>
              <EmptyState
                icon={<Icon name="note" width={26} height={26} />}
                title="첫 시나리오를 만들어 볼까요?"
                action={
                  <Link to="/teacher/scenarios/new" className="btn btn--primary btn-pulse">
                    새 시나리오 만들기
                  </Link>
                }
              >
                학년·과목, 핵심 개념, 오개념, 쪽지시험 3문항을 순서대로 입력하면 학생 홈에 공개할 수 있어요.
              </EmptyState>
            </PaperCard>
          ) : (
            <div className="scenario-list">
              {scenarios.map((scenario) => (
                <PaperCard key={scenario.id} className="scenario-card">
                  <div className="row row--between" style={{ alignItems: 'flex-start', gap: 14 }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="row" style={{ gap: 6, marginBottom: 6 }}>
                        <Badge tone={scenario.status === 'published' ? 'teal' : 'muted'}>
                          {scenario.status === 'published' ? '공개 중' : '초안'}
                        </Badge>
                        <Badge tone="sun" noDot>
                          {scenario.subject} · {scenario.grade}학년
                        </Badge>
                      </div>
                      <h2 className="display" style={{ fontSize: '1.35rem' }}>
                        {scenario.title}
                      </h2>
                      <p className="small muted" style={{ marginTop: 2 }}>
                        {scenario.topic}
                      </p>
                      <div className="row" style={{ gap: 14, marginTop: 10 }}>
                        <span className="tiny muted">개념 {scenario.keyConcepts.length}개</span>
                        <span className="tiny muted">오개념 {scenario.misconceptions.length}개</span>
                        <span className="tiny muted">쪽지시험 {scenario.checkQuestions.length}문항</span>
                        <span className="tiny muted">{dateLabel(scenario.updatedAt)} 수정</span>
                      </div>
                    </div>
                    <div className="row" style={{ flex: '0 0 auto' }}>
                      <Link to={`/teacher/scenarios/${scenario.id}`} className="btn btn--sm">
                        <Icon name="pencil" width={15} height={15} />
                        편집
                      </Link>
                    </div>
                  </div>
                  {scenario.status !== 'published' && (
                    <p className="tiny muted" style={{ marginTop: 12 }}>
                      아직 학생에게 공개되지 않았어요. 편집 화면의 ‘공개하기’를 눌러 주세요.
                    </p>
                  )}
                </PaperCard>
              ))}
            </div>
          )}
        </div>
      </main>
      <SiteFooter teacher />
    </div>
  );
}
