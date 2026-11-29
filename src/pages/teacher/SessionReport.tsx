import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { Badge, PaperCard } from '../../components/ui/PaperCard';
import { Modal } from '../../components/ui/Modal';
import { StickerButton } from '../../components/ui/StickerButton';
import { LoadingScreen } from '../../components/routing/Guards';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import { csvTimestamp, downloadCsv, type CsvCell } from '../../lib/csv';
import { dateLabel } from '../../lib/profile';
import { compareTurnIds } from '../../../shared/turnOrder';
import { correctAnswerLabel } from '../../../shared/scoring';
import type {
  ConceptMastery,
  StudentNotebook,
  TeachingScenario,
  TeachingSession,
  TeachingTurn,
} from '../../../shared/contracts/teaching';

type SessionWithId = TeachingSession & { id: string };
type ScenarioWithId = TeachingScenario & { id: string };

const FLAG_LABELS: Record<string, string> = {
  ai_fallback: 'AI 폴백',
  personal_data: '개인정보 가림',
  unsafe_topic: '민감 주제',
  injection_suspected: '지시문 의심',
  profanity: '부적절 표현',
};

const LEVEL_LABELS = ['설명 없음', '언급함', '근거와 함께 설명'];

export function SessionReport() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionWithId | null>(null);
  const [scenario, setScenario] = useState<ScenarioWithId | null>(null);
  const [turns, setTurns] = useState<TeachingTurn[]>([]);
  const [note, setNote] = useState('');
  const [savedNote, setSavedNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteMessage, setNoteMessage] = useState('');
  const [noteError, setNoteError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [reviewLevels, setReviewLevels] = useState<Record<string, 0 | 1 | 2>>({});
  const [reviewClarity, setReviewClarity] = useState(80);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewMessage, setReviewMessage] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [hintText, setHintText] = useState('');
  const [hintSaving, setHintSaving] = useState(false);
  const [hintMessage, setHintMessage] = useState('');
  const [hintError, setHintError] = useState('');
  const [notebook, setNotebook] = useState<StudentNotebook | null>(null);

  useEffect(() => {
    if (!sessionId || !profile?.uid) return;
    let active = true;
    setLoading(true);
    setLoadError('');

    async function load() {
      try {
        const sessionSnap = await getDoc(doc(db, 'teachingSessions', sessionId!));
        if (!active) return;
        if (!sessionSnap.exists()) {
          setLoadError('수업을 찾을 수 없어요.');
          return;
        }
        const data = { ...(sessionSnap.data() as TeachingSession), id: sessionSnap.id };
        if (data.classroomId !== profile!.classroomId) {
          setLoadError('우리 학급의 수업이 아니에요.');
          return;
        }
        setSession(data);
        const levels = data.teacherReview?.conceptLevels
          ? { ...data.teacherReview.conceptLevels }
          : Object.fromEntries((data.evaluation?.concepts ?? []).map((concept) => [concept.id, concept.level]));
        setReviewLevels(levels);
        setReviewClarity(data.teacherReview?.clarityScore ?? data.report?.clarityScore ?? 80);
        setReviewComment(data.teacherReview?.comment ?? '');

        const [scenarioSnap, turnsSnap, noteSnap, notebookSnap] = await Promise.all([
          getDoc(doc(db, 'teachingScenarios', data.scenarioId)),
          getDocs(collection(db, 'teachingSessions', data.id, 'turns')),
          getDoc(doc(db, 'teachingSessions', data.id, 'teacherNotes', profile!.uid)),
          getDoc(doc(db, 'studentNotebooks', data.studentUid)).catch(() => null),
        ]);
        if (!active) return;
        if (scenarioSnap.exists()) {
          setScenario({ ...(scenarioSnap.data() as TeachingScenario), id: scenarioSnap.id });
        }
        setNotebook(notebookSnap?.exists() ? (notebookSnap.data() as StudentNotebook) : null);
        setTurns(
          turnsSnap.docs
            .map((item) => ({ ...(item.data() as TeachingTurn), id: item.id }))
            .sort((a, b) => compareTurnIds(a.id, b.id)),
        );
        if (noteSnap.exists()) {
          const text = String(noteSnap.data().text ?? '');
          setNote(text);
          setSavedNote(text);
        }
      } catch {
        if (active) setLoadError('세션 리포트를 불러오지 못했어요.');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [sessionId, profile?.uid, profile?.classroomId]);

  async function handleSaveNote() {
    if (!session) return;
    setSavingNote(true);
    setNoteMessage('');
    setNoteError('');
    try {
      await api.saveTeacherNote({ sessionId: session.id, text: note.trim() });
      setSavedNote(note.trim());
      setNoteMessage('교사 메모를 저장했어요.');
    } catch (caught) {
      setNoteError(toAppError(caught).message);
    } finally {
      setSavingNote(false);
    }
  }

  function handleCsv() {
    if (!session) return;
    const report = session.report;
    const rows: CsvCell[][] = [
      ['구분', '값'],
      ['학생', session.studentLabel],
      ['수업', scenario?.title ?? session.scenarioId],
      ['상태', session.status],
      ['차시', session.attempt === 2 ? '2차 설명' : '1차 설명'],
      ['설명 턴', session.turnCount],
      ['이해도 전', report?.understandingBefore ?? session.understanding?.before ?? ''],
      ['이해도 후', report?.understandingAfter ?? session.understanding?.after ?? ''],
      ['개념 점수', report?.conceptScore ?? ''],
      ['쪽지시험 점수', report?.quizScore ?? ''],
      ['명료성 점수', report?.clarityScore ?? ''],
      ['플래그', (session.flags ?? []).join(' / ')],
      [],
      ['턴', '역할', '내용', '무브/무드'],
      ...turns.map((turn, index) => [
        index,
        turn.role === 'hani' ? '하니' : turn.role === 'student' ? '학생' : '시스템',
        turn.text,
        [turn.move, turn.mood].filter(Boolean).join(' / '),
      ]),
      [],
      ['문항', '하니 답', '근거', '근거 검증', '정답 여부', '정답'],
      ...(session.quiz ?? []).map((item) => [
        item.questionText,
        item.answer,
        item.usedQuote ?? '',
        item.grounded ? '검증됨' : '근거 없음',
        item.correct ? '정답' : '오답',
        item.correctAnswer,
      ]),
      [],
      ['도전 문제', '학생 답', '정답 여부', '정답'],
      ...challengeQuestions.map((question) => {
        const answer = challengeAnswerById.get(question.id);
        return [
          question.text,
          answer?.answer ?? '',
          answer ? (answer.correct ? '정답' : '오답') : '미응답',
          correctAnswerLabel(question),
        ];
      }),
    ];
    downloadCsv(`session-${session.studentLabel}-${csvTimestamp()}.csv`, rows);
  }

  async function handleReview(approve: boolean) {
    if (!session) return;
    setReviewSaving(true);
    setReviewError('');
    setReviewMessage('');
    try {
      const result = await api.teacherReviewSave({
        sessionId: session.id,
        conceptLevels: reviewLevels,
        clarityScore: reviewClarity,
        comment: reviewComment.trim() || undefined,
        approve,
      });
      setSession((previous) => {
        if (!previous) return previous;
        const after = result.understandingAfter ?? previous.report?.understandingAfter ?? previous.understanding?.after ?? 0;
        const before = previous.report?.understandingBefore ?? previous.understanding?.before ?? 0;
        return {
          ...previous,
          provisional: approve ? false : previous.provisional,
          report: previous.report
            ? {
                ...previous.report,
                conceptScore: result.conceptScore ?? previous.report.conceptScore,
                clarityScore: result.clarityScore ?? previous.report.clarityScore,
                understandingAfter: after,
                ...(approve ? { provisional: false } : {}),
              }
            : previous.report,
          understanding: {
            ...previous.understanding,
            after,
            delta: after - before,
            conceptScore: result.conceptScore ?? previous.understanding?.conceptScore,
            clarityScore: result.clarityScore ?? previous.understanding?.clarityScore,
          },
          teacherReview: {
            approved: result.approved,
            reviewedAt: new Date().toISOString(),
            reviewerUid: profile?.uid,
            comment: reviewComment.trim() || undefined,
            conceptLevels: reviewLevels,
            clarityScore: reviewClarity,
            aiAgreement: result.aiAgreement,
          },
        };
      });
      setReviewMessage(approve ? '교사 확인을 저장했어요. 학생 리포트에 표시됩니다.' : '수정 내용을 저장했어요.');
    } catch (caught) {
      setReviewError(toAppError(caught).message);
    } finally {
      setReviewSaving(false);
    }
  }

  async function handleSendHint() {
    if (!session || !hintText.trim()) return;
    setHintSaving(true);
    setHintError('');
    setHintMessage('');
    try {
      await api.sendStudentHint({ sessionId: session.id, text: hintText.trim() });
      setHintMessage('힌트를 보냈어요. 학생 화면에 표시됩니다.');
      setHintText('');
    } catch (caught) {
      setHintError(toAppError(caught).message);
    } finally {
      setHintSaving(false);
    }
  }

  async function handleDelete() {
    if (!session) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.deleteSession({ sessionId: session.id });
      navigate('/teacher');
    } catch (caught) {
      setDeleteError(toAppError(caught).message);
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <LoadingScreen label="세션 리포트를 준비하고 있어요" />;

  if (loadError || !session) {
    return (
      <div className="page">
        <SiteHeader mode="teacher" />
        <div className="center-screen">
          <Alert>{loadError || '세션을 열 수 없어요.'}</Alert>
          <Link to="/teacher" className="btn btn--primary" style={{ marginTop: 16 }}>
            대시보드로
          </Link>
        </div>
      </div>
    );
  }

  const report = session.report;
  const evaluation = session.evaluation;
  const flags = session.flags ?? [];
  const mastery = Object.values(notebook?.conceptMastery ?? {})
    .map((item: ConceptMastery) => ({
      ...item,
      percent: item.count > 0 ? Math.round((item.levelSum / (item.count * 2)) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  const challengeQuestions =
    session.scenarioSnapshot?.studentQuestions ?? scenario?.studentQuestions ?? [];
  const challengeAnswerById = new Map(
    (session.studentAnswers ?? []).map((answer) => [answer.questionId, answer]),
  );
  const preAnswerById = new Map(
    (session.studentPreAnswers ?? []).map((answer) => [answer.questionId, answer]),
  );

  return (
    <div className="page">
      <SiteHeader mode="teacher" />
      <main className="page__main">
        <div className="container container--teacher">
          <div className="row row--between" style={{ marginBottom: 16 }}>
            <Link to="/teacher" className="link-button">
              <Icon name="arrow-left" width={15} height={15} style={{ display: 'inline', verticalAlign: -2 }} /> 대시보드
            </Link>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn btn--sm" onClick={handleCsv}>
                <Icon name="chart" width={16} height={16} />
                CSV 내보내기
              </button>
              <button type="button" className="btn btn--sm btn--danger" onClick={() => setDeleteOpen(true)}>
                <Icon name="close" width={15} height={15} />
                세션 삭제
              </button>
            </div>
          </div>

          <div className="teacher-head" style={{ marginBottom: 18 }}>
            <div>
              <span className="eyebrow">세션 리포트</span>
              <h1 style={{ marginTop: 8 }}>{session.studentLabel} 학생</h1>
              <p>
                {scenario?.title ?? '수업'} · {dateLabel(session.startedAt)} · 설명 {session.turnCount}번
                {session.attempt === 2 ? ' · 2차 설명' : ''}
              </p>
            </div>
            <div className="row">
              <Badge tone={session.status === 'report' ? 'teal' : 'sun'}>
                {session.status === 'report' ? '결과 완료' : '진행 중'}
              </Badge>
              {flags.map((flag) => (
                <Badge key={flag} tone="coral">
                  {FLAG_LABELS[flag] ?? flag}
                </Badge>
              ))}
            </div>
          </div>

          {!session.teacherReview?.approved &&
            (flags.includes('ai_fallback') || flags.includes('mock_ai') || session.provisional) && (
            <div style={{ marginBottom: 14 }}>
              <Alert variant="sun">
                {session.provisional
                  ? 'AI가 일부 응답을 만들지 못한 잠정 결과예요. 아래에서 루브릭을 확인·수정하고 승인해 주세요.'
                  : 'AI 폴백이 발생한 세션이에요. 결과 해석에 참고해 주세요.'}
              </Alert>
            </div>
          )}

          {report ? (
            <div className="stat-grid">
              <div className="stat-card">
                <div className="stat-card__label">이해도</div>
                <div className="stat-card__value">
                  {report.understandingBefore} → {report.understandingAfter}
                </div>
                <div className="stat-card__sub">상승 {report.understandingAfter - report.understandingBefore}</div>
              </div>
              <div className="stat-card">
                <div className="stat-card__label">개념 점수</div>
                <div className="stat-card__value">{report.conceptScore}</div>
                <div className="stat-card__sub">루브릭 기반</div>
              </div>
              <div className="stat-card">
                <div className="stat-card__label">쪽지시험</div>
                <div className="stat-card__value">{report.quizScore}</div>
                <div className="stat-card__sub">
                  근거 {report.groundedQuizScore ?? 0} · 개념 적용 {report.conceptAppliedQuizScore ?? 0}
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-card__label">명료성</div>
                <div className="stat-card__value">{report.clarityScore}</div>
                <div className="stat-card__sub">설명 구성</div>
              </div>
            </div>
          ) : (
            <div style={{ marginBottom: 18 }}>
              <Alert variant="info">아직 결과가 없어요. 학생이 설명을 마치면 점수와 루브릭이 계산됩니다.</Alert>
            </div>
          )}

          <div className="row" style={{ gap: 12, marginTop: 10, marginBottom: 16, flexWrap: 'wrap' }}>
            <span className="tiny muted">AI 모드: {session.aiMode === 'mock' ? 'mock' : '실제 AI'}</span>
            <span className="tiny muted">AI 호출: {session.aiCalls ?? 0}회</span>
            <span className="tiny muted">AI 원가: ${(session.aiCostUsd ?? 0).toFixed(4)}</span>
            {session.teacherReview?.aiAgreement !== undefined && (
              <span className="tiny muted">AI-교사 일치도: {session.teacherReview.aiAgreement}%</span>
            )}
          </div>

          <div className="session-report-grid">
            <div className="stack">
              <PaperCard>
                <div className="row row--between" style={{ marginBottom: 12 }}>
                  <h2 className="display" style={{ fontSize: '1.25rem' }}>
                    루브릭 근거
                  </h2>
                  {evaluation && <span className="tiny muted">AI 평가 · 교사 확인 필요</span>}
                </div>
                {evaluation ? (
                  <div className="stack">
                    {evaluation.concepts.map((concept) => (
                      <div key={concept.id} className="rubric-row">
                        <div className="row row--between" style={{ gap: 10 }}>
                          <strong className="small">{concept.label}</strong>
                          <Badge tone={concept.level === 2 ? 'teal' : concept.level === 1 ? 'sun' : 'muted'}>
                            {LEVEL_LABELS[concept.level]}
                          </Badge>
                        </div>
                        {concept.evidence && <div className="quote">“{concept.evidence}”</div>}
                        <p className="tiny muted">{concept.comment}</p>
                      </div>
                    ))}
                    <div className="rubric-row">
                      <div className="row" style={{ gap: 10 }}>
                        <Badge tone={evaluation.misconceptionAddressed ? 'teal' : 'muted'}>
                          오개념 교정 {evaluation.misconceptionAddressed ? '확인' : '미확인'}
                        </Badge>
                        <Badge tone={evaluation.exampleUsed ? 'teal' : 'muted'}>
                          예시 사용 {evaluation.exampleUsed ? '확인' : '미확인'}
                        </Badge>
                      </div>
                      {evaluation.clarity.reasons.length > 0 && (
                        <ul className="plain-list" style={{ marginTop: 8 }}>
                          {evaluation.clarity.reasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                ) : report ? (
                  <div className="two-col">
                    <ul className="plain-list">
                      {report.strengths.map((strength) => (
                        <li key={strength}>{strength}</li>
                      ))}
                    </ul>
                    <ul className="plain-list plain-list--coral">
                      {report.gaps.map((gap) => (
                        <li key={gap.conceptId}>
                          {gap.label} — {gap.why}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="small muted">평가 근거가 아직 없어요.</p>
                )}
              </PaperCard>

              <PaperCard>
                <h2 className="display" style={{ fontSize: '1.25rem', marginBottom: 12 }}>
                  대화 전문
                </h2>
                {turns.length === 0 ? (
                  <p className="small muted">아직 대화가 없어요.</p>
                ) : (
                  <div className="transcript">
                    {turns.map((turn, index) => (
                      <div key={turn.id} className={`transcript-row transcript-row--${turn.role}`}>
                        <div className="transcript-row__meta">
                          <span className="mono tiny">{index}</span>
                          <strong className="tiny">
                            {turn.role === 'hani' ? '하니' : turn.role === 'student' ? '학생' : '시스템'}
                          </strong>
                          {turn.move && <span className="transcript-tag">{turn.move}</span>}
                          {turn.mood && <span className="transcript-tag">{turn.mood}</span>}
                        </div>
                        <p>{turn.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </PaperCard>

              <PaperCard>
                <h2 className="display" style={{ fontSize: '1.25rem', marginBottom: 12 }}>
                  쪽지시험 결과
                </h2>
                {(session.quiz ?? []).length === 0 ? (
                  <p className="small muted">쪽지시험이 아직 없어요.</p>
                ) : (
                  <div className="stack">
                    {session.quiz.map((item, index) => (
                      <div key={item.questionId} className="result-card">
                        <div className="result-card__head">
                          <div>
                            <div className="result-card__question">
                              {index + 1}. {item.questionText}
                            </div>
                            <div className="tiny muted">
                              {item.kind === 'choice' ? '4지선다' : item.kind === 'ox' ? 'O/X' : '단답형'}
                            </div>
                          </div>
                          <span
                            className={`result-verdict result-verdict--${
                              item.correct ? 'ok' : item.grounded ? 'no' : 'ungrounded'
                            }`}
                          >
                            {item.correct ? (item.grounded ? '정답' : '개념으로 정답') : item.grounded ? '오답' : '근거 없음'}
                          </span>
                        </div>
                        <div className="result-card__answer">
                          <strong>하니의 답</strong>
                          {item.answer}
                        </div>
                        {item.usedQuote && <div className={`quote${item.grounded ? '' : ' quote--none'}`}>“{item.usedQuote}”</div>}
                        <div className="result-card__explain">
                          정답: {item.correctAnswer} · {item.explanation}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </PaperCard>

              {challengeQuestions.length > 0 && (
                <PaperCard>
                  <div className="row row--between" style={{ marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
                    <h2 className="display" style={{ fontSize: '1.25rem' }}>
                      학생 도전 문제 결과
                    </h2>
                    <Badge tone="sun">
                      맞힌 문제 {challengeQuestions.filter((question) => challengeAnswerById.get(question.id)?.correct).length}/
                      {challengeQuestions.length}
                    </Badge>
                  </div>
                  <p className="tiny muted" style={{ marginBottom: 12 }}>
                    학생이 직접 푼 문제예요. 하니 쪽지시험과 별개로 기록됩니다.
                    {preAnswerById.size > 0 && (
                      <>
                        {' '}수업 전{' '}
                        {challengeQuestions.filter((question) => preAnswerById.get(question.id)?.correct).length}/
                        {challengeQuestions.length} → 수업 후{' '}
                        {challengeQuestions.filter((question) => challengeAnswerById.get(question.id)?.correct).length}/
                        {challengeQuestions.length}
                      </>
                    )}
                  </p>
                  <div className="stack">
                    {challengeQuestions.map((question, index) => {
                      const answer = challengeAnswerById.get(question.id);
                      return (
                        <div key={question.id} className="result-card">
                          <div className="result-card__head">
                            <div>
                              <div className="result-card__question">
                                {index + 1}. {question.text}
                              </div>
                              <div className="tiny muted">
                                {question.kind === 'choice' ? '4지선다' : question.kind === 'ox' ? 'O/X' : '단답형'}
                              </div>
                            </div>
                            <span
                              className={`result-verdict result-verdict--${
                                answer ? (answer.correct ? 'ok' : 'no') : 'ungrounded'
                              }`}
                            >
                              {answer ? (answer.correct ? '정답' : '오답') : '미응답'}
                            </span>
                          </div>
                          {preAnswerById.get(question.id) && (
                            <div className="result-card__answer" style={{ opacity: 0.75 }}>
                              <strong>수업 전 답</strong>
                              {preAnswerById.get(question.id)?.answer || '미응답'}
                            </div>
                          )}
                          <div className="result-card__answer">
                            <strong>학생의 답</strong>
                            {answer?.answer || '아직 답하지 않았어요.'}
                          </div>
                          <div className="result-card__explain">
                            정답: {correctAnswerLabel(question)} · {question.explanation}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </PaperCard>
              )}
            </div>

            <div className="stack">
              <PaperCard>
                <div className="row row--between" style={{ marginBottom: 8 }}>
                  <h2 className="display" style={{ fontSize: '1.2rem' }}>
                    학생 개념 지도
                  </h2>
                  <Badge tone="muted">{notebook?.entries?.length ?? 0}개 기록</Badge>
                </div>
                {mastery.length === 0 ? (
                  <p className="small muted">이 학생의 누적 개념 기록이 아직 없어요.</p>
                ) : (
                  <div className="concept-map">
                    {mastery.map((concept) => (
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
                {notebook?.entries?.at(-1) && (
                  <p className="tiny muted" style={{ marginTop: 10 }}>
                    최근 기록: {notebook.entries.at(-1)?.title} · {notebook.entries.at(-1)?.understood}
                  </p>
                )}
              </PaperCard>

              {session.status === 'teaching' && (
                <PaperCard tint="sun">
                  <h2 className="display" style={{ fontSize: '1.2rem', marginBottom: 8 }}>
                    수업 중 힌트 보내기
                  </h2>
                  <p className="tiny muted" style={{ marginBottom: 8 }}>
                    정답 대신 설명 방향을 알려 주세요. 학생 화면에 바로 표시됩니다.
                  </p>
                  <div className="field">
                    <label className="sr-only" htmlFor="student-hint">힌트 내용</label>
                    <textarea
                      id="student-hint"
                      className="textarea"
                      rows={3}
                      maxLength={300}
                      value={hintText}
                      onChange={(event) => setHintText(event.target.value)}
                      placeholder="예: 같은 크기의 피자를 떠올리며 한 조각이 얼마나 큰지 비교해 보라고 해 주세요."
                    />
                  </div>
                  {hintError && <Alert>{hintError}</Alert>}
                  {hintMessage && <Alert variant="info">{hintMessage}</Alert>}
                  <div className="row row--between" style={{ marginTop: 8 }}>
                    <span className="tiny muted">{hintText.length}/300</span>
                    <StickerButton
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={hintSaving}
                      disabled={!hintText.trim()}
                      onClick={handleSendHint}
                    >
                      힌트 보내기
                    </StickerButton>
                  </div>
                </PaperCard>
              )}

              <PaperCard>
                <div className="row row--between" style={{ marginBottom: 10 }}>
                  <h2 className="display" style={{ fontSize: '1.2rem' }}>
                    루브릭 확인·승인
                  </h2>
                  {session.teacherReview?.approved ? (
                    <Badge tone="teal">확인 완료</Badge>
                  ) : (
                    <Badge tone="coral">확인 필요</Badge>
                  )}
                </div>
                {evaluation ? (
                  <div className="stack" style={{ gap: 10 }}>
                    {evaluation.concepts.map((concept) => (
                      <div key={concept.id} className="review-row">
                        <span className="small">{concept.label}</span>
                        <div className="row" style={{ gap: 4 }}>
                          {([0, 1, 2] as const).map((level) => (
                            <button
                              key={level}
                              type="button"
                              className={`btn btn--sm${(reviewLevels[concept.id] ?? concept.level) === level ? ' btn--primary' : ''}`}
                              onClick={() => setReviewLevels((previous) => ({ ...previous, [concept.id]: level }))}
                            >
                              {level === 0 ? '놓침' : level === 1 ? '언급' : '근거'}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <div className="field">
                      <label htmlFor="review-clarity">명료성 점수</label>
                      <input
                        id="review-clarity"
                        className="input"
                        type="number"
                        min={0}
                        max={100}
                        value={reviewClarity}
                        onChange={(event) => setReviewClarity(Number(event.target.value))}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="review-comment">학생에게 남길 확인 한마디 (선택)</label>
                      <textarea
                        id="review-comment"
                        className="textarea"
                        rows={3}
                        maxLength={1000}
                        value={reviewComment}
                        onChange={(event) => setReviewComment(event.target.value)}
                        placeholder="예: 분모와 분자를 함께 본 점이 좋아요. 다음에는 다른 예로도 설명해 봐요."
                      />
                    </div>
                    {reviewError && <Alert>{reviewError}</Alert>}
                    {reviewMessage && <Alert variant="info">{reviewMessage}</Alert>}
                    <div className="row row--between" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => handleReview(false)}
                        disabled={reviewSaving}
                      >
                        수정만 저장
                      </button>
                      <StickerButton
                        type="button"
                        variant="primary"
                        size="sm"
                        pulse={Boolean(session.provisional || !session.teacherReview?.approved)}
                        loading={reviewSaving}
                        onClick={() => handleReview(true)}
                      >
                        교사 확인 완료
                      </StickerButton>
                    </div>
                    {session.teacherReview?.aiAgreement !== undefined && (
                      <p className="tiny muted">AI-교사 일치도 {session.teacherReview.aiAgreement}%</p>
                    )}
                  </div>
                ) : (
                  <p className="small muted">AI 평가가 없어 수정할 루브릭이 없어요.</p>
                )}
              </PaperCard>

              <PaperCard tint="sun">
                <h2 className="display" style={{ fontSize: '1.2rem', marginBottom: 8 }}>
                  교사 메모
                </h2>
                <div className="field">
                  <label className="sr-only" htmlFor="teacher-note">
                    교사 메모
                  </label>
                  <textarea
                    id="teacher-note"
                    className="textarea"
                    rows={8}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="이 학생이 어디서 막혔는지, 다음 수업에서 무엇을 볼지 적어 두세요."
                    maxLength={2000}
                  />
                </div>
                {noteMessage && <p className="tiny" style={{ color: 'var(--teal-deep)', marginTop: 6 }}>{noteMessage}</p>}
                {noteError && <p className="tiny" style={{ color: 'var(--danger)', marginTop: 6 }}>{noteError}</p>}
                <div className="row row--between" style={{ marginTop: 10 }}>
                  <span className="tiny muted">{note.length}/2000</span>
                  <StickerButton
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={savingNote}
                    onClick={handleSaveNote}
                    disabled={note === savedNote}
                  >
                    메모 저장
                  </StickerButton>
                </div>
              </PaperCard>

              {report && (
                <PaperCard>
                  <h2 className="display" style={{ fontSize: '1.2rem', marginBottom: 8 }}>
                    다음에 설명한다면
                  </h2>
                  <ul className="plain-list plain-list--sun">
                    {report.nextSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                </PaperCard>
              )}

              <PaperCard>
                <h2 className="display" style={{ fontSize: '1.2rem', marginBottom: 8 }}>
                  학생의 자기 성찰·도전·복습
                </h2>
                <div className="stack" style={{ gap: 10 }}>
                  <div>
                    <div className="tiny muted">다음에 설명한다면</div>
                    <p className="small">{session.reflection?.text || '아직 작성하지 않았어요.'}</p>
                  </div>
                  <div>
                    <div className="tiny muted">전이 문항 답변</div>
                    <p className="small">{session.transferAnswer || '아직 답하지 않았어요.'}</p>
                  </div>
                  <div>
                    <div className="tiny muted">다음 날 복습 답변</div>
                    <p className="small">{session.retentionAnswer || '아직 복습하지 않았어요.'}</p>
                    {session.retentionCorrect !== undefined && (
                      <Badge tone={session.retentionCorrect ? 'teal' : 'sun'}>
                        자동 확인: {session.retentionCorrect ? '정답' : '다시 생각'}
                      </Badge>
                    )}
                  </div>
                </div>
              </PaperCard>

              <PaperCard tint="teal">
                <h2 className="display" style={{ fontSize: '1.2rem', marginBottom: 8 }}>
                  선생님 확인
                </h2>
                <p className="small muted">
                  이 리포트는 AI 초안이에요. 점수와 메모를 확인한 뒤 학생에게 돌려주세요. AI는 최종 승인을 하지 않습니다.
                </p>
              </PaperCard>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter teacher />

      <Modal
        open={deleteOpen}
        onClose={() => {
          if (!deleting) setDeleteOpen(false);
        }}
        title="이 세션을 삭제할까요?"
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setDeleteOpen(false)}
              disabled={deleting}
            >
              취소
            </button>
            <StickerButton type="button" variant="danger" loading={deleting} onClick={handleDelete}>
              영구 삭제
            </StickerButton>
          </>
        }
      >
        <div className="stack">
          {deleteError && <Alert>{deleteError}</Alert>}
          <p>
            <strong>{session.studentLabel}</strong> 학생의 이 수업 기록을 삭제합니다.
          </p>
          <p className="small muted">대화 전문, 쪽지시험 결과, 교사 메모가 함께 삭제되며 되돌릴 수 없어요.</p>
        </div>
      </Modal>
    </div>
  );
}
