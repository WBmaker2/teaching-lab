import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../ui/Alert';
import { Icon } from '../ui/Icon';
import { PaperCard } from '../ui/PaperCard';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import type { UsageSummaryResponse } from '../../../shared/contracts/teacher';

function money(value: number): string {
  return `$${value.toFixed(4)}`;
}

const FEATURE_LABELS: Record<string, string> = {
  teaching_reply: '하니 답변',
  teaching_evaluate: '설명 평가',
  teaching_quiz: '쪽지시험',
  teaching_quiz_grade: '단답형 채점',
  scenario_draft: 'AI 개념·오개념',
  scenario_quiz: 'AI 쪽지시험 초안',
  factory_generate: '문제 생성',
  factory_quality: '문제 품질 검수',
  factory_extract: '교과서 이미지 읽기',
  ai_health: 'AI 상태 확인',
};

export function UsagePanel() {
  const [summary, setSummary] = useState<UsageSummaryResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .teacherUsageSummary({ days: 30 })
      .then((result) => {
        if (active) setSummary(result);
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

  const budgetPercent = summary && summary.monthBudgetUsd > 0
    ? Math.min(100, Math.round((summary.monthCostUsd / summary.monthBudgetUsd) * 100))
    : 0;

  return (
    <PaperCard>
      <div className="row row--between" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="display" style={{ fontSize: '1.25rem' }}>
            AI 사용량·비용
          </h2>
          <p className="tiny muted">최근 30일, 우리 학급 기준이에요.</p>
        </div>
        <Icon name="chart" width={20} height={20} />
      </div>
      {error && <Alert>{error}</Alert>}
      {loading ? (
        <p className="small muted">사용량을 모으고 있어요.</p>
      ) : summary ? (
        <div className="stack" style={{ gap: 12 }}>
          <div className="stat-grid">
            <div className="stat-card">
              <div className="stat-card__label">AI 호출</div>
              <div className="stat-card__value">{summary.calls}</div>
              <div className="stat-card__sub">{summary.days}일 누적</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">예상 원가</div>
              <div className="stat-card__value">{money(summary.costUsd)}</div>
              <div className="stat-card__sub">호출당 약 {summary.calls ? money(summary.costUsd / summary.calls) : '$0.0000'}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">이번 달</div>
              <div className="stat-card__value">{money(summary.monthCostUsd)}</div>
              <div className="stat-card__sub">예산 {money(summary.monthBudgetUsd)} · {budgetPercent}%</div>
            </div>
          </div>
          <div className="meter" aria-label={`월 예산 사용률 ${budgetPercent}%`}>
            <div className="meter__fill" style={{ width: `${budgetPercent}%` }} />
          </div>
          <div className="two-col">
            <div>
              <div className="tiny muted">기능별</div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>기능</th><th>호출</th><th>원가</th></tr>
                  </thead>
                  <tbody>
                    {summary.byFeature.slice(0, 8).map((row) => (
                      <tr key={row.feature}>
                        <td className="small">{FEATURE_LABELS[row.feature] ?? row.feature}</td>
                        <td className="num">{row.calls}</td>
                        <td className="num">{money(row.costUsd)}</td>
                      </tr>
                    ))}
                    {summary.byFeature.length === 0 && (
                      <tr><td colSpan={3} className="tiny muted">아직 기록이 없어요.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <div className="tiny muted">세션별 원가 상위</div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>세션</th><th>호출</th><th>원가</th></tr>
                  </thead>
                  <tbody>
                    {summary.bySession.slice(0, 8).map((row) => (
                      <tr key={row.sessionId}>
                        <td className="tiny mono">
                          <Link to={`/teacher/sessions/${row.sessionId}`} className="link-button">
                            {row.sessionId.slice(0, 10)}…
                          </Link>
                        </td>
                        <td className="num">{row.calls}</td>
                        <td className="num">{money(row.costUsd)}</td>
                      </tr>
                    ))}
                    {summary.bySession.length === 0 && (
                      <tr><td colSpan={3} className="tiny muted">아직 기록이 없어요.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </PaperCard>
  );
}
