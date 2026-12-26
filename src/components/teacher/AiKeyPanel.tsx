import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '../ui/Alert';
import { Icon } from '../ui/Icon';
import { Badge, PaperCard } from '../ui/PaperCard';
import { StickerButton } from '../ui/StickerButton';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import type { AiHealthResponse, AiKeyStatusResponse } from '../../../shared/contracts/teacher';

const AI_STUDIO_URL = 'https://aistudio.google.com/apikey';

function dateText(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function AiKeyPanel() {
  const [status, setStatus] = useState<AiKeyStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiKey, setApiKey] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [health, setHealth] = useState<AiHealthResponse | null>(null);

  useEffect(() => {
    let active = true;
    api
      .aiKeyStatus()
      .then((result) => {
        if (active) setStatus(result);
      })
      .catch((caught) => {
        if (active) setError(toAppError(caught).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const configured = status?.configured === true;
  const trimmedKey = apiKey.trim();
  const keyReady = trimmedKey.length >= 20 && !/\s/.test(trimmedKey);
  const showForm = !configured || editing;

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!keyReady || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    setHealth(null);
    try {
      const result = await api.aiKeySave({ apiKey: trimmedKey });
      setStatus(result);
      setApiKey('');
      setEditing(false);
      setNotice('Gemini API 키를 연결했어요. 이제 이 학급의 AI 기능이 선생님 키로 동작해요.');
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (removing) return;
    const confirmed = window.confirm(
      'Gemini API 키 연결을 해제할까요?\n해제하면 이 학급의 AI 수업·문제 생성·쪽지시험 기능이 멈춥니다.',
    );
    if (!confirmed) return;
    setRemoving(true);
    setError('');
    setNotice('');
    setHealth(null);
    try {
      const result = await api.aiKeyRemove();
      setStatus(result);
      setApiKey('');
      setEditing(false);
      setNotice('Gemini API 키 연결을 해제했어요.');
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setRemoving(false);
    }
  }

  async function handleTest() {
    if (testing) return;
    setTesting(true);
    setError('');
    setHealth(null);
    try {
      const result = await api.aiHealthCheck();
      setHealth(result);
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setTesting(false);
    }
  }

  return (
    <PaperCard tint={configured ? 'teal' : 'sun'}>
      <div className="row row--between" style={{ marginBottom: 8, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <span className="eyebrow">BYOK · Gemini</span>
          <h2 className="display" style={{ fontSize: '1.25rem', marginTop: 4 }}>
            내 Gemini API 키 연결
          </h2>
        </div>
        <Badge tone={configured ? 'teal' : 'coral'}>{configured ? '연결됨' : '연결 필요'}</Badge>
      </div>
      <p className="small muted" style={{ marginBottom: 12 }}>
        선생님이 발급받은 Gemini API 키로 하니 AI를 사용해요. 이 학급 학생들이 수업할 때도 이 키가 쓰여요.
        키는 화면으로 다시 내려오지 않고, 언제든 연결을 해제할 수 있어요.
      </p>

      {error && (
        <div style={{ marginBottom: 12 }}>
          <Alert>{error}</Alert>
        </div>
      )}
      {notice && (
        <div style={{ marginBottom: 12 }}>
          <Alert variant="info">{notice}</Alert>
        </div>
      )}
      {health && (
        <div style={{ marginBottom: 12 }}>
          <Alert variant={health.ok ? 'info' : 'sun'}>
            {health.mode === 'mock' ? '목 AI' : 'Gemini 3.5 Flash-Lite'} · {health.message}
            {health.ok ? ` (${health.latencyMs}ms)` : ''}
          </Alert>
        </div>
      )}

      {loading ? (
        <p className="small muted">AI 키 연결 상태를 확인하고 있어요.</p>
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          {status && !configured && status.mockMode && (
            <Alert variant="info">
              지금은 로컬 목 AI 모드예요. 실제 Gemini AI로 수업하려면 선생님의 Gemini API 키를 연결해 주세요.
            </Alert>
          )}

          {configured && !editing && (
            <>
              <div className="settings-list">
                <div className="settings-row">
                  <span className="settings-row__label">상태</span>
                  <span className="settings-row__value">
                    <Badge tone="teal">연결됨</Badge>{' '}
                    <span className="mono">••••••••{status?.last4 ?? ''}</span>
                  </span>
                </div>
                <div className="settings-row">
                  <span className="settings-row__label">모델</span>
                  <span className="settings-row__value mono">{status?.model ?? 'gemini-3.5-flash-lite'}</span>
                </div>
                <div className="settings-row">
                  <span className="settings-row__label">마지막 변경</span>
                  <span className="settings-row__value">{dateText(status?.updatedAt)}</span>
                </div>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn--sm" onClick={handleTest} disabled={testing}>
                  <Icon name="check" width={16} height={16} />
                  {testing ? '확인 중' : '연결 테스트'}
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => {
                    setEditing(true);
                    setNotice('');
                    setHealth(null);
                  }}
                >
                  키 변경
                </button>
                <button type="button" className="btn btn--sm btn--danger" onClick={handleRemove} disabled={removing}>
                  {removing ? '해제 중' : '연결 해제'}
                </button>
              </div>
            </>
          )}

          {showForm && (
            <form onSubmit={handleSave} className="stack" style={{ gap: 10 }}>
              <div className="field">
                <label htmlFor="gemini-api-key">Gemini API 키</label>
                <input
                  id="gemini-api-key"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder="AIza..."
                  maxLength={300}
                  disabled={saving}
                />
                <p className="field__hint">
                  <a href={AI_STUDIO_URL} target="_blank" rel="noreferrer" className="link-button">
                    Google AI Studio에서 Gemini API 키 만들기
                  </a>
                  {' '}— 사용량은 선생님의 Google 계정에 청구돼요. (무료 등급 사용 가능)
                </p>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <StickerButton
                  type="submit"
                  variant="primary"
                  pulse={!configured && keyReady && !saving}
                  loading={saving}
                  disabled={!keyReady || saving}
                >
                  {configured ? '새 키로 변경' : '키 확인 후 연결'}
                </StickerButton>
                {configured && editing && (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      setEditing(false);
                      setApiKey('');
                      setError('');
                    }}
                    disabled={saving}
                  >
                    취소
                  </button>
                )}
              </div>
              <p className="tiny muted">
                키를 저장할 때 Gemini 모델({status?.model ?? 'gemini-3.5-flash-lite'})에 접근할 수 있는지 먼저 확인해요.
                잘못된 키는 저장되지 않아요.
              </p>
            </form>
          )}
        </div>
      )}
    </PaperCard>
  );
}
