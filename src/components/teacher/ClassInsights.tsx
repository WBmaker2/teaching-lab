import { Icon } from '../ui/Icon';
import { Badge, EmptyState, PaperCard } from '../ui/PaperCard';
import { toDate } from '../../lib/profile';
import type { TeachingSession } from '../../../shared/contracts/teaching';

type SessionWithId = TeachingSession & { id: string };

interface ConceptStat {
  label: string;
  level0: number;
  level1: number;
  level2: number;
  total: number;
}

interface StudentNeed {
  label: string;
  after: number;
  gaps: number;
  title: string;
}

function timeOf(session: SessionWithId): number {
  return toDate(session.startedAt)?.getTime() ?? 0;
}

function conceptStats(sessions: SessionWithId[]): ConceptStat[] {
  const map = new Map<string, ConceptStat>();
  for (const session of sessions) {
    if (session.status !== 'report' || !session.evaluation) continue;
    for (const concept of session.evaluation.concepts) {
      const current = map.get(concept.label) ?? {
        label: concept.label,
        level0: 0,
        level1: 0,
        level2: 0,
        total: 0,
      };
      const level = session.teacherReview?.conceptLevels?.[concept.id] ?? concept.level;
      if (level === 0) current.level0 += 1;
      if (level === 1) current.level1 += 1;
      if (level === 2) current.level2 += 1;
      current.total += 1;
      map.set(concept.label, current);
    }
  }
  return [...map.values()].sort((a, b) => b.level0 + b.level1 - (a.level0 + a.level1)).slice(0, 8);
}

function studentsNeedingHelp(sessions: SessionWithId[], titleById: Map<string, string>): StudentNeed[] {
  const latest = new Map<string, SessionWithId>();
  for (const session of sessions) {
    if (session.status !== 'report' || !session.report || session.preview) continue;
    const current = latest.get(session.studentUid);
    if (!current || timeOf(session) > timeOf(current)) latest.set(session.studentUid, session);
  }
  return [...latest.values()]
    .filter((session) => (session.report?.understandingAfter ?? 0) < 50 || (session.report?.gaps.length ?? 0) >= 2)
    .sort((a, b) => (a.report?.understandingAfter ?? 0) - (b.report?.understandingAfter ?? 0))
    .slice(0, 5)
    .map((session) => ({
      label: session.studentLabel,
      after: session.report?.understandingAfter ?? 0,
      gaps: session.report?.gaps.length ?? 0,
      title: titleById.get(session.scenarioId) ?? '수업',
    }));
}

function evidenceStats(sessions: SessionWithId[]): {
  total: number;
  preRate: number;
  postRate: number;
  gain: number;
  retentionCount: number;
  retentionRate: number;
} {
  let total = 0;
  let preCorrect = 0;
  let postCorrect = 0;
  for (const session of sessions) {
    const pre = session.studentPreAnswers ?? [];
    const post = session.studentAnswers ?? [];
    if (pre.length === 0 || post.length === 0) continue;
    const postById = new Map(post.map((answer) => [answer.questionId, answer]));
    for (const answer of pre) {
      const after = postById.get(answer.questionId);
      if (!after) continue;
      total += 1;
      if (answer.correct) preCorrect += 1;
      if (after.correct) postCorrect += 1;
    }
  }
  const retentionSessions = sessions.filter((session) => session.retentionCorrect !== undefined);
  const retentionCorrect = retentionSessions.filter((session) => session.retentionCorrect === true).length;
  return {
    total,
    preRate: total > 0 ? Math.round((preCorrect / total) * 100) : 0,
    postRate: total > 0 ? Math.round((postCorrect / total) * 100) : 0,
    gain: total > 0 ? Math.round(((postCorrect - preCorrect) / total) * 100) : 0,
    retentionCount: retentionSessions.length,
    retentionRate: retentionSessions.length > 0 ? Math.round((retentionCorrect / retentionSessions.length) * 100) : 0,
  };
}

function retryGrowth(sessions: SessionWithId[]): { count: number; average: number } {
  const byId = new Map(sessions.map((session) => [session.id, session]));
  const deltas: number[] = [];
  for (const session of sessions) {
    if (session.attempt !== 2 || !session.retryOf) continue;
    const original = byId.get(session.retryOf);
    if (!original?.report || !session.report) continue;
    deltas.push(session.report.understandingAfter - original.report.understandingAfter);
  }
  if (deltas.length === 0) return { count: 0, average: 0 };
  return {
    count: deltas.length,
    average: Math.round(deltas.reduce((sum, value) => sum + value, 0) / deltas.length),
  };
}

export function ClassInsights({
  sessions,
  titleById,
}: {
  sessions: SessionWithId[];
  titleById: Map<string, string>;
}) {
  const completed = sessions.filter(
    (session) => session.status === 'report' && !session.preview && !session.projector,
  );
  const stats = conceptStats(completed);
  const gapStats = stats.filter((stat) => stat.level0 + stat.level1 > 0);
  const needs = studentsNeedingHelp(completed, titleById);
  const growth = retryGrowth(completed);
  const evidence = evidenceStats(completed);
  const fallbackCount = completed.filter(
    (session) =>
      (session.flags?.includes('ai_fallback') || session.provisional) &&
      !session.teacherReview?.approved,
  ).length;

  if (completed.length === 0) {
    return (
      <PaperCard>
        <EmptyState icon={<Icon name="chart" width={26} height={26} />} title="학급 분석을 준비 중이에요">
          학생이 수업을 마치면 개념별 이해도와 도움이 필요한 학생이 여기에 나타나요.
        </EmptyState>
      </PaperCard>
    );
  }

  return (
    <div className="insight-grid">
      <PaperCard>
        <div className="row row--between" style={{ marginBottom: 12 }}>
          <h2 className="display" style={{ fontSize: '1.25rem' }}>
            개념 히트맵
          </h2>
          <span className="tiny muted">완료 {completed.length}개 세션</span>
        </div>
        <div className="heatmap">
          {stats.length === 0 ? (
            <p className="small muted">아직 개념 평가가 없어요.</p>
          ) : (
            stats.map((stat) => {
              const total = Math.max(1, stat.total);
              return (
                <div className="heatmap__row" key={stat.label}>
                  <div className="heatmap__label" title={stat.label}>{stat.label}</div>
                  <div className="heatmap__bar" aria-label={`${stat.label}: 근거 있음 ${stat.level2}, 언급 ${stat.level1}, 없음 ${stat.level0}`}>
                    <span className="heatmap__seg heatmap__seg--strong" style={{ width: `${(stat.level2 / total) * 100}%` }} />
                    <span className="heatmap__seg heatmap__seg--mid" style={{ width: `${(stat.level1 / total) * 100}%` }} />
                    <span className="heatmap__seg heatmap__seg--weak" style={{ width: `${(stat.level0 / total) * 100}%` }} />
                  </div>
                  <span className="tiny muted">{stat.level2}/{stat.total}</span>
                </div>
              );
            })
          )}
        </div>
        <div className="row" style={{ gap: 12, marginTop: 10, flexWrap: 'wrap' }}>
          <span className="legend"><i className="legend__dot legend__dot--strong" />근거와 함께</span>
          <span className="legend"><i className="legend__dot legend__dot--mid" />언급</span>
          <span className="legend"><i className="legend__dot legend__dot--weak" />놓침</span>
        </div>
      </PaperCard>

      <PaperCard tint="sun">
        <h2 className="display" style={{ fontSize: '1.25rem', marginBottom: 10 }}>
          자주 놓친 개념 Top 3
        </h2>
        {stats.length === 0 ? (
          <p className="small muted">아직 쌓인 개념 데이터가 없어요.</p>
        ) : gapStats.length === 0 ? (
          <p className="small" style={{ color: 'var(--teal-deep)' }}>
            이번 수업에서는 모든 개념을 근거와 함께 설명했어요.
          </p>
        ) : (
          <ol className="insight-list">
            {gapStats.slice(0, 3).map((stat) => (
              <li key={stat.label}>
                <strong>{stat.label}</strong>
                <span className="tiny muted">놓침 {stat.level0} · 언급 {stat.level1}</span>
              </li>
            ))}
          </ol>
        )}
      </PaperCard>

      <PaperCard>
        <div className="row row--between" style={{ marginBottom: 10 }}>
          <h2 className="display" style={{ fontSize: '1.25rem' }}>
            도움이 필요한 학생
          </h2>
          <Badge tone={needs.length > 0 ? 'coral' : 'teal'}>{needs.length}명</Badge>
        </div>
        {needs.length === 0 ? (
          <p className="small muted">지금은 모두 결과를 잘 만들고 있어요.</p>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            {needs.map((student) => (
              <div className="need-row" key={student.label}>
                <div>
                  <strong className="small">{student.label}</strong>
                  <div className="tiny muted">{student.title} · 빈틈 {student.gaps}개</div>
                </div>
                <span className="num small">{student.after}점</span>
              </div>
            ))}
          </div>
        )}
      </PaperCard>

      <PaperCard tint="teal">
        <h2 className="display" style={{ fontSize: '1.25rem', marginBottom: 10 }}>
          1차 vs 2차 성장
        </h2>
        {growth.count === 0 ? (
          <p className="small muted">다시 설명한 기록이 아직 없어요.</p>
        ) : (
          <>
            <div className="stat-card__value" style={{ fontSize: '2.4rem' }}>
              +{growth.average}
            </div>
            <p className="small muted">다시 설명한 {growth.count}개 세션의 평균 이해도 변화</p>
          </>
        )}
        {fallbackCount > 0 && (
          <p className="tiny" style={{ marginTop: 12, color: 'var(--coral-deep)' }}>
            AI 폴백·잠정 결과 {fallbackCount}건은 교사 확인이 필요해요.
          </p>
        )}
      </PaperCard>

      <PaperCard>
        <div className="row row--between" style={{ marginBottom: 10 }}>
          <h2 className="display" style={{ fontSize: '1.25rem' }}>
            증거 팩
          </h2>
          <Badge tone={evidence.total > 0 ? 'teal' : 'muted'}>{evidence.total}개 응답</Badge>
        </div>
        {evidence.total === 0 ? (
          <p className="small muted">수업 전·후 같은 확인 문항에 답하면 성장이 집계돼요.</p>
        ) : (
          <div className="stack" style={{ gap: 10 }}>
            <div className="two-col">
              <div>
                <div className="tiny muted">수업 전 정답률</div>
                <strong className="display" style={{ fontSize: '1.8rem' }}>{evidence.preRate}%</strong>
              </div>
              <div>
                <div className="tiny muted">수업 후 정답률</div>
                <strong className="display" style={{ fontSize: '1.8rem', color: 'var(--teal-deep)' }}>
                  {evidence.postRate}%
                </strong>
              </div>
            </div>
            <div className="row row--between">
              <span className="small">변화</span>
              <Badge tone={evidence.gain > 0 ? 'teal' : evidence.gain < 0 ? 'coral' : 'muted'}>
                {evidence.gain > 0 ? '+' : ''}{evidence.gain}%p
              </Badge>
            </div>
            <div className="row row--between">
              <span className="small">다음 날 복습 정답률</span>
              <span className="small">
                {evidence.retentionCount > 0 ? `${evidence.retentionRate}% (${evidence.retentionCount}명)` : '아직 없음'}
              </span>
            </div>
          </div>
        )}
      </PaperCard>
    </div>
  );
}
