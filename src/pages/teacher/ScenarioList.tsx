import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { Modal } from '../../components/ui/Modal';
import { Badge, EmptyState, PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import { dateLabel, toDate } from '../../lib/profile';
import { LESSON_TEMPLATES } from '../../../shared/templates/lessonTemplates';
import type { TeachingScenario } from '../../../shared/contracts/teaching';

type ScenarioWithId = TeachingScenario & { id: string };

function scheduleLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function ScenarioList() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [scenarios, setScenarios] = useState<ScenarioWithId[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [shareCode, setShareCode] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [importing, setImporting] = useState(false);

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

  async function handleTemplate(templateId: string) {
    setBusyId(templateId);
    setError('');
    setNotice('');
    try {
      const result = await api.lessonTemplateCopy({ templateId });
      navigate(`/teacher/scenarios/${result.scenarioId}`);
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setBusyId('');
    }
  }

  async function handleDuplicate(scenarioId: string) {
    setBusyId(scenarioId);
    setError('');
    try {
      const result = await api.scenarioDuplicate({ scenarioId });
      navigate(`/teacher/scenarios/${result.scenarioId}`);
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setBusyId('');
    }
  }

  async function handleArchive(scenario: ScenarioWithId) {
    setBusyId(scenario.id);
    setError('');
    try {
      await api.scenarioArchive({ scenarioId: scenario.id, archived: scenario.status !== 'archived' });
      setReloadKey((key) => key + 1);
      setNotice(scenario.status === 'archived' ? '보관을 해제했어요.' : '수업을 보관했어요.');
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setBusyId('');
    }
  }

  async function handleShare(scenarioId: string) {
    setBusyId(scenarioId);
    setError('');
    try {
      const result = await api.scenarioShareCreate({ scenarioId });
      setShareCode(result.code);
      setShareOpen(true);
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setBusyId('');
    }
  }

  async function handleImport() {
    if (!importCode.trim()) return;
    setImporting(true);
    setError('');
    try {
      const result = await api.scenarioShareImport({ code: importCode.trim().toUpperCase() });
      navigate(`/teacher/scenarios/${result.scenarioId}`);
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setImporting(false);
    }
  }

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
          {notice && (
            <div style={{ marginBottom: 18 }}>
              <Alert variant="info">{notice}</Alert>
            </div>
          )}

          <PaperCard tint="teal" style={{ marginBottom: 18 }}>
            <div className="row row--between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
              <div>
                <div className="eyebrow">수업 라이브러리</div>
                <h2 className="display" style={{ fontSize: '1.35rem', marginTop: 4 }}>
                  성취기준 기반 템플릿에서 시작해요
                </h2>
                <p className="small muted" style={{ marginTop: 4 }}>
                  검토된 개념·오개념·문항을 내 학급 초안으로 복사한 뒤 자유롭게 수정하세요.
                </p>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <input
                  className="input"
                  style={{ width: 140 }}
                  value={importCode}
                  onChange={(event) => setImportCode(event.target.value.toUpperCase())}
                  placeholder="공유 코드"
                  maxLength={12}
                  aria-label="시나리오 공유 코드"
                />
                <button type="button" className="btn btn--sm" onClick={handleImport} disabled={importing || !importCode.trim()}>
                  {importing ? '가져오는 중' : '코드로 가져오기'}
                </button>
              </div>
            </div>
            <div className="template-grid">
              {LESSON_TEMPLATES.map((template) => (
                <div className="template-card" key={template.id}>
                  <div className="row" style={{ gap: 6, marginBottom: 6 }}>
                    <Badge tone="sun" noDot>
                      {template.subject} · {template.grade}학년
                    </Badge>
                    <Badge tone="muted" noDot>
                      {template.estimatedMinutes}분
                    </Badge>
                  </div>
                  <strong>{template.title}</strong>
                  <div className="tiny mono muted" style={{ marginTop: 2 }}>{template.standards.join(', ')}</div>
                  <p className="tiny muted" style={{ marginTop: 4 }}>{template.description}</p>
                  <button
                    type="button"
                    className="btn btn--sm btn--block"
                    style={{ marginTop: 10 }}
                    onClick={() => handleTemplate(template.id)}
                    disabled={busyId === template.id}
                  >
                    {busyId === template.id ? '복사 중' : '내 학급으로 복사'}
                  </button>
                </div>
              ))}
            </div>
          </PaperCard>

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
                        <Badge tone={scenario.status === 'published' ? 'teal' : scenario.status === 'archived' ? 'coral' : 'muted'}>
                          {scenario.status === 'published' ? '공개 중' : scenario.status === 'archived' ? '보관됨' : '초안'}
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
                      {(scenario.availableFrom || scenario.availableUntil) && (
                        <p className="tiny muted" style={{ marginTop: 6 }}>
                          공개 {scenario.availableFrom ? scheduleLabel(scenario.availableFrom) : '즉시'} ~{' '}
                          {scenario.availableUntil ? scheduleLabel(scenario.availableUntil) : '마감 없음'}
                        </p>
                      )}
                    </div>
                    <div className="row" style={{ flex: '0 0 auto', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <Link to={`/teacher/scenarios/${scenario.id}`} className="btn btn--sm">
                        <Icon name="pencil" width={15} height={15} />
                        편집
                      </Link>
                      {scenario.status === 'published' && (
                        <Link
                          to={`/teacher/projector/${scenario.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn--sm"
                        >
                          프로젝터
                        </Link>
                      )}
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => handleDuplicate(scenario.id)}
                        disabled={busyId === scenario.id}
                      >
                        복제
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => handleShare(scenario.id)}
                        disabled={busyId === scenario.id}
                      >
                        공유
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => handleArchive(scenario)}
                        disabled={busyId === scenario.id}
                      >
                        {scenario.status === 'archived' ? '보관 해제' : '보관'}
                      </button>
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
      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="수업 공유 코드"
        footer={<button type="button" className="btn btn--sm" onClick={() => setShareOpen(false)}>닫기</button>}
      >
        <div className="stack">
          <p className="small">다른 교사가 이 코드를 입력하면 우리 학급 초안으로 복사할 수 있어요. 30일 동안 유효합니다.</p>
          <div className="class-code-display" style={{ fontSize: '2rem' }}>{shareCode}</div>
          <StickerButton
            type="button"
            variant="primary"
            onClick={() => {
              void navigator.clipboard.writeText(shareCode);
            }}
          >
            코드 복사
          </StickerButton>
        </div>
      </Modal>
    </div>
  );
}
