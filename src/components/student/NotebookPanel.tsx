import { useState } from 'react';
import { Icon } from '../ui/Icon';
import { Badge, EmptyState, PaperCard } from '../ui/PaperCard';
import { dateLabel } from '../../lib/profile';
import type { ConceptMastery, StudentNotebook } from '../../../shared/contracts/teaching';

function masteryRows(mastery: Record<string, ConceptMastery> | undefined): (ConceptMastery & { percent: number })[] {
  return Object.values(mastery ?? {})
    .map((item) => ({
      ...item,
      percent: item.count > 0 ? Math.round((item.levelSum / (item.count * 2)) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 8);
}

export function NotebookPanel({
  notebook,
  rejoinCode,
}: {
  notebook: StudentNotebook | null;
  rejoinCode?: string;
}) {
  const [copied, setCopied] = useState(false);
  const entries = [...(notebook?.entries ?? [])].slice(-2).reverse();
  const concepts = masteryRows(notebook?.conceptMastery);

  async function copyCode() {
    if (!rejoinCode) return;
    try {
      await navigator.clipboard.writeText(rejoinCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="notebook-grid">
      <PaperCard tint="sun" className="notebook-card">
        <div className="row row--between" style={{ marginBottom: 10 }}>
          <div>
            <div className="eyebrow">하니의 노트북</div>
            <h2 className="display" style={{ fontSize: '1.25rem', marginTop: 4 }}>
              네가 가르쳐 준 걸 기억해요
            </h2>
          </div>
          <Badge tone="sun">{notebook?.entries?.length ?? 0}개 기록</Badge>
        </div>
        {entries.length === 0 ? (
          <EmptyState icon={<Icon name="note" width={24} height={24} />} title="아직 노트북이 비어 있어요">
            첫 수업을 마치면 하니가 배운 것을 여기에 적어 둬요.
          </EmptyState>
        ) : (
          <div className="stack" style={{ gap: 12 }}>
            {entries.map((entry) => (
              <div className="notebook-entry" key={entry.sessionId}>
                <div className="row row--between" style={{ gap: 8 }}>
                  <strong className="small">{entry.title}</strong>
                  <span className="tiny muted">{dateLabel(entry.createdAt)}</span>
                </div>
                {entry.understood && (
                  <p className="small" style={{ marginTop: 5 }}>
                    <span className="notebook-label">이해했어요</span> {entry.understood}
                  </p>
                )}
                {entry.stillLearning && (
                  <p className="small muted" style={{ marginTop: 3 }}>
                    <span className="notebook-label notebook-label--coral">아직 헷갈려요</span> {entry.stillLearning}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </PaperCard>

      <PaperCard>
        <div className="row row--between" style={{ marginBottom: 10 }}>
          <div>
            <div className="eyebrow">내 개념 지도</div>
            <h2 className="display" style={{ fontSize: '1.25rem', marginTop: 4 }}>
              설명으로 쌓은 개념
            </h2>
          </div>
          <Icon name="target" width={20} height={20} />
        </div>
        {concepts.length === 0 ? (
          <p className="small muted">수업을 마치면 개념별 성장이 여기에 나타나요.</p>
        ) : (
          <div className="concept-map">
            {concepts.map((concept) => (
              <div className="concept-map__row" key={concept.label}>
                <div className="concept-map__label" title={concept.label}>{concept.label}</div>
                <div className="concept-map__bar" aria-label={`${concept.label} ${concept.percent}%`}>
                  <span style={{ width: `${concept.percent}%` }} />
                </div>
                <span className="tiny muted">{concept.percent}%</span>
              </div>
            ))}
          </div>
        )}
        {rejoinCode && (
          <div className="rejoin-code">
            <div>
              <div className="tiny muted">기기를 바꿀 때 쓰는 이어하기 코드</div>
              <strong className="mono" style={{ fontSize: '1.1rem', letterSpacing: '0.12em' }}>{rejoinCode}</strong>
            </div>
            <button type="button" className="btn btn--sm" onClick={copyCode}>
              {copied ? '복사됨' : '코드 복사'}
            </button>
          </div>
        )}
      </PaperCard>
    </div>
  );
}
