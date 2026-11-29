import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Icon } from '../../components/ui/Icon';
import { Badge, PaperCard } from '../../components/ui/PaperCard';
import { UpdateLogModal } from '../../components/ui/UpdateLogModal';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import type { AiHealthResponse } from '../../../shared/contracts/teacher';
import { ClassroomPanel } from '../../components/teacher/ClassroomPanel';
import { UsagePanel } from '../../components/teacher/UsagePanel';

export function TeacherSettings() {
  const { profile, user, signOutUser } = useAuth();
  const navigate = useNavigate();
  const [logOpen, setLogOpen] = useState(false);
  const [classCode, setClassCode] = useState('');
  const [memberCount, setMemberCount] = useState<number | null>(null);
  const [aiHealth, setAiHealth] = useState<AiHealthResponse | null>(null);
  const [checkingAi, setCheckingAi] = useState(false);
  const [aiHealthError, setAiHealthError] = useState('');

  useEffect(() => {
    if (!profile?.classroomId) return;
    let active = true;
    getDoc(doc(db, 'classrooms', profile.classroomId)).then((snap) => {
      if (!active || !snap.exists()) return;
      const data = snap.data();
      setClassCode(typeof data.code === 'string' ? data.code : '');
      setMemberCount(typeof data.memberCount === 'number' ? data.memberCount : null);
    });
    return () => {
      active = false;
    };
  }, [profile?.classroomId]);

  async function handleAiHealth() {
    setCheckingAi(true);
    setAiHealthError('');
    try {
      const result = await api.aiHealthCheck();
      setAiHealth(result);
    } catch (caught) {
      setAiHealthError(toAppError(caught).message);
    } finally {
      setCheckingAi(false);
    }
  }

  async function handleSignOut() {
    await signOutUser();
    navigate('/');
  }

  return (
    <div className="page">
      <SiteHeader mode="teacher" />
      <main className="page__main">
        <div className="container container--teacher" style={{ maxWidth: 820 }}>
          <div className="row row--between" style={{ marginBottom: 18 }}>
            <Link to="/teacher" className="link-button">
              <Icon name="arrow-left" width={15} height={15} style={{ display: 'inline', verticalAlign: -2 }} /> 대시보드
            </Link>
            <Badge tone="muted" noDot>
              Phase 4 · v0.15.0
            </Badge>
          </div>

          <div className="teacher-head" style={{ marginBottom: 18 }}>
            <div>
              <span className="eyebrow">설정</span>
              <h1 style={{ marginTop: 8 }}>계정과 학급</h1>
              <p>교사 계정, 학급 코드, 데이터 보관 원칙을 확인합니다.</p>
            </div>
          </div>

          <div className="stack stack--lg">
            <ClassroomPanel />

            <UsagePanel />

            <PaperCard>
              <h2 className="display" style={{ fontSize: '1.25rem', marginBottom: 8 }}>
                교사 계정
              </h2>
              <div className="settings-list">
                <div className="settings-row">
                  <span className="settings-row__label">이름</span>
                  <span className="settings-row__value">{profile?.displayName ?? '—'}</span>
                </div>
                <div className="settings-row">
                  <span className="settings-row__label">이메일</span>
                  <span className="settings-row__value">{profile?.email ?? user?.email ?? '—'}</span>
                </div>
                <div className="settings-row">
                  <span className="settings-row__label">역할</span>
                  <span className="settings-row__value">
                    <Badge tone={profile?.role === 'admin' ? 'coral' : 'teal'}>
                      {profile?.role === 'admin' ? '관리자' : '교사'}
                    </Badge>
                  </span>
                </div>
                <div className="settings-row">
                  <span className="settings-row__label">학급</span>
                  <span className="settings-row__value">
                    {profile?.classroomName ?? '연결된 학급 없음'}
                    {classCode && <span className="mono tiny muted"> · {classCode}</span>}
                  </span>
                </div>
                <div className="settings-row">
                  <span className="settings-row__label">학생 수</span>
                  <span className="settings-row__value">{memberCount ?? '—'}</span>
                </div>
                {profile?.role === 'admin' && (
                  <div className="settings-row">
                    <span className="settings-row__label">마스터 관리</span>
                    <span className="settings-row__value">
                      <Link to="/teacher/admin" className="link-button">
                        선생님 계정 관리
                      </Link>
                    </span>
                  </div>
                )}
              </div>
            </PaperCard>

            <PaperCard tint="teal">
              <h2 className="display" style={{ fontSize: '1.25rem', marginBottom: 8 }}>
                개인정보와 AI 사용
              </h2>
              <ul className="plain-list">
                <li>학생은 별명과 익명 계정만 사용하고, 실명·이메일을 저장하지 않아요.</li>
                <li>AI 키는 Firebase Secret Manager에만 있고 브라우저로 내려오지 않아요.</li>
                <li>대화 기록은 기본 30일 보관하며, 교사가 삭제를 요청할 수 있어요.</li>
                <li>AI는 점수를 확정하지 않아요. 근거와 초안만 만들고 교사가 확인해요.</li>
              </ul>
            </PaperCard>

            <PaperCard>
              <h2 className="display" style={{ fontSize: '1.25rem', marginBottom: 8 }}>
                앱 정보
              </h2>
              <div className="settings-list">
                <div className="settings-row">
                  <span className="settings-row__label">버전</span>
                  <span className="settings-row__value mono">0.15.0 (Phase 4)</span>
                </div>
                <div className="settings-row">
                  <span className="settings-row__label">AI 연결</span>
                  <span className="settings-row__value">
                    <button type="button" className="btn btn--sm" onClick={handleAiHealth} disabled={checkingAi}>
                      {checkingAi ? '확인 중' : 'AI 상태 확인·웜업'}
                    </button>
                    {aiHealth && (
                      <span className="tiny" style={{ marginLeft: 8, color: aiHealth.ok ? 'var(--success)' : 'var(--coral-deep)' }}>
                        {aiHealth.mode} · {aiHealth.message}{aiHealth.ok ? ` (${aiHealth.latencyMs}ms)` : ''}
                      </span>
                    )}
                    {aiHealthError && <span className="tiny" style={{ marginLeft: 8, color: 'var(--danger)' }}>{aiHealthError}</span>}
                  </span>
                </div>
                <div className="settings-row">
                  <span className="settings-row__label">리전</span>
                  <span className="settings-row__value mono">asia-northeast3</span>
                </div>
                <div className="settings-row">
                  <span className="settings-row__label">업데이트 내역</span>
                  <span className="settings-row__value">
                    <button type="button" className="btn btn--sm" onClick={() => setLogOpen(true)}>
                      <Icon name="note" width={16} height={16} />
                      업데이트 내역 보기
                    </button>
                  </span>
                </div>
              </div>
            </PaperCard>

            <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
              <Link to="/teacher" className="btn btn--ghost">
                <Icon name="arrow-left" width={17} height={17} />
                대시보드로
              </Link>
              <button type="button" className="btn btn--danger" onClick={handleSignOut}>
                <Icon name="logout" width={17} height={17} />
                로그아웃
              </button>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter teacher />
      <UpdateLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </div>
  );
}
