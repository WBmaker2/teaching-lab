import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { useAuth } from '../../app/providers';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { dateLabel } from '../../lib/profile';
import type { AdminTeacherEntry } from '../../../shared/contracts/admin';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function Admin() {
  const { profile } = useAuth();
  const [entries, setEntries] = useState<AdminTeacherEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<AppError | null>(null);
  const [notice, setNotice] = useState('');

  const isMaster = profile?.role === 'admin';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.adminListTeachers();
      setEntries(result.entries);
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isMaster) {
      setLoading(false);
      return;
    }
    void load();
  }, [isMaster, load]);

  const validEmail = EMAIL_PATTERN.test(email.trim());

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim().toLowerCase();
    setNotice('');
    setError(null);
    if (!EMAIL_PATTERN.test(trimmed)) {
      setError(new AppError({ code: 'INVALID_INPUT', message: '올바른 Google 이메일을 입력해 주세요.' }));
      return;
    }
    setAdding(true);
    try {
      const result = await api.adminAddTeacher({ email: trimmed });
      setNotice(
        result.created
          ? `${trimmed} 님을 추가했어요. 이제 Google 계정으로 선생님 로그인을 할 수 있어요.`
          : `${trimmed} 님은 이미 등록된 계정이에요.`,
      );
      setEmail('');
      await load();
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setAdding(false);
    }
  }

  async function handleToggle(entry: AdminTeacherEntry) {
    setBusyEmail(entry.email);
    setNotice('');
    setError(null);
    try {
      const result = await api.adminSetTeacherActive({ email: entry.email, active: !entry.active });
      setNotice(
        result.active
          ? `${entry.email} 님의 선생님 이용을 다시 허용했어요.`
          : `${entry.email} 님의 선생님 이용을 중지했어요.`,
      );
      await load();
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setBusyEmail(null);
    }
  }

  async function handleRemove(entry: AdminTeacherEntry) {
    const confirmed = window.confirm(
      `${entry.email} 계정을 삭제할까요?\n\n삭제하면 이 계정은 더 이상 선생님으로 로그인할 수 없어요. 기존 학급과 수업 기록은 남습니다.`,
    );
    if (!confirmed) return;

    setBusyEmail(entry.email);
    setNotice('');
    setError(null);
    try {
      const result = await api.adminRemoveTeacher({ email: entry.email });
      setNotice(
        result.removed
          ? `${entry.email} 님을 삭제했어요. 다시 등록하면 선생님 기능을 쓸 수 있어요.`
          : `${entry.email} 님은 이미 목록에 없어요.`,
      );
      await load();
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setBusyEmail(null);
    }
  }

  return (
    <div className="page">
      <SiteHeader mode="teacher" />
      <main className="page__main">
        <div className="container container--teacher" style={{ maxWidth: 900 }}>
          <div className="row row--between" style={{ marginBottom: 16 }}>
            <Link to="/teacher" className="link-button">
              <Icon name="arrow-left" width={15} height={15} style={{ display: 'inline', verticalAlign: -2 }} /> 대시보드
            </Link>
            <Badge tone="sun" noDot>
              <Icon name="shield" width={13} height={13} style={{ display: 'inline', verticalAlign: -2 }} /> MASTER
            </Badge>
          </div>

          <div className="teacher-head" style={{ marginBottom: 18 }}>
            <div>
              <span className="eyebrow">마스터 관리</span>
              <h1 style={{ marginTop: 8 }}>선생님 계정 관리</h1>
              <p>
                Google 계정을 등록하면 그 이메일로 선생님 로그인을 할 수 있어요. 삭제하면 다음 요청부터 선생님 기능이
                바로 중지됩니다.
              </p>
            </div>
          </div>

          {!isMaster ? (
            <PaperCard>
              <EmptyState
                icon={<Icon name="lock" width={26} height={26} />}
                title="마스터만 볼 수 있어요"
                action={
                  <Link to="/teacher" className="btn btn--primary">
                    대시보드로
                  </Link>
                }
              >
                선생님 계정 관리는 마스터 계정에서만 할 수 있어요.
              </EmptyState>
            </PaperCard>
          ) : (
            <div className="stack stack--lg">
              {error && <Alert requestId={error.requestId}>{error.message}</Alert>}
              {notice && <Alert variant="info">{notice}</Alert>}

              <PaperCard tint="sun">
                <div className="row row--between" style={{ marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <h2 className="display" style={{ fontSize: '1.25rem' }}>
                      선생님 추가
                    </h2>
                    <p className="tiny muted" style={{ marginTop: 4 }}>
                      Google 로그인에 사용하는 이메일을 정확히 입력해 주세요.
                    </p>
                  </div>
                  <Badge tone="sun">등록 {entries.length}명</Badge>
                </div>
                <form className="admin-add-form" onSubmit={handleAdd}>
                  <div className="field">
                    <label htmlFor="admin-teacher-email">선생님 Google 계정 이메일</label>
                    <input
                      id="admin-teacher-email"
                      className="input"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="teacher@school.kr"
                      maxLength={120}
                    />
                  </div>
                  <StickerButton
                    type="submit"
                    variant="primary"
                    pulse={validEmail}
                    loading={adding}
                    disabled={!validEmail || adding}
                  >
                    선생님 추가
                  </StickerButton>
                </form>
                <p className="tiny muted" style={{ marginTop: 8 }}>
                  추가한 선생님은 Google 계정으로 로그인한 뒤 학급을 직접 만들 수 있어요.
                </p>
              </PaperCard>

              <PaperCard>
                <div className="row row--between" style={{ marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
                  <h2 className="display" style={{ fontSize: '1.25rem' }}>
                    등록된 선생님
                  </h2>
                  <span className="tiny muted">사용 중지해도 기록은 남아요.</span>
                </div>

                {loading ? (
                  <p className="small muted">선생님 목록을 불러오는 중…</p>
                ) : entries.length === 0 ? (
                  <EmptyState icon={<Icon name="users" width={26} height={26} />} title="아직 등록된 선생님이 없어요">
                    위에서 선생님의 Google 이메일을 추가해 주세요.
                  </EmptyState>
                ) : (
                  <div className="admin-teacher-list">
                    {entries.map((entry) => {
                      const isProtected = entry.role === 'admin' || entry.isSelf;
                      const busy = busyEmail === entry.email;
                      return (
                        <div
                          key={entry.email}
                          className={`admin-teacher${entry.role === 'admin' ? ' admin-teacher--master' : ''}`}
                        >
                          <div className="admin-teacher__main">
                            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                              <strong className="admin-teacher__email">{entry.email}</strong>
                              {entry.isSelf && <Badge tone="sun">나</Badge>}
                              {entry.role === 'admin' && <Badge tone="sun">마스터</Badge>}
                              <Badge tone={entry.active ? 'teal' : 'coral'}>
                                {entry.active ? '사용 중' : '사용 중지'}
                              </Badge>
                              {entry.role === 'none' && <Badge tone="muted">로그인 전</Badge>}
                            </div>
                            <div className="admin-teacher__meta">
                              {entry.displayName ? `${entry.displayName} · ` : ''}
                              {entry.classroomName ?? '아직 학급 없음'}
                              {entry.updatedAt ? ` · ${dateLabel(entry.updatedAt)}` : ''}
                            </div>
                          </div>
                          <div className="admin-teacher__actions">
                            {isProtected ? (
                              <span className="tiny muted">관리자 계정은 여기서 바꿀 수 없어요.</span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="btn btn--sm"
                                  disabled={busy}
                                  onClick={() => void handleToggle(entry)}
                                >
                                  {entry.active ? '사용 중지' : '다시 허용'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--sm btn--danger"
                                  disabled={busy}
                                  onClick={() => void handleRemove(entry)}
                                >
                                  삭제
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </PaperCard>

              <PaperCard>
                <h2 className="display" style={{ fontSize: '1.2rem', marginBottom: 8 }}>
                  안내
                </h2>
                <ul className="plain-list">
                  <li>선생님을 추가하면 그 이메일로 Google 로그인을 할 수 있어요.</li>
                  <li>삭제하면 다음 요청부터 선생님 기능이 중지되고, 기존 학급·수업 기록은 남아요.</li>
                  <li>다시 등록하면 같은 기록으로 이어서 사용할 수 있어요.</li>
                  <li>마스터 계정은 이 화면에서 삭제하거나 중지할 수 없어요.</li>
                </ul>
              </PaperCard>
            </div>
          )}
        </div>
      </main>
      <SiteFooter teacher />
    </div>
  );
}
