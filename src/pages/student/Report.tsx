import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { HaniAvatar } from '../../components/ui/HaniAvatar';
import { Icon } from '../../components/ui/Icon';
import { Badge, PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { UnderstandingMeter } from '../../components/ui/UnderstandingMeter';
import { StudentChallenge } from '../../components/student/StudentChallenge';
import { LoadingScreen } from '../../components/routing/Guards';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import type { TeachingScenario, TeachingSession } from '../../../shared/contracts/teaching';

type SessionWithId = TeachingSession & { id: string };

export function Report() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionWithId | null>(null);
  const [scenarioTitle, setScenarioTitle] = useState('오늘의 수업');
  const [transferQuestion, setTransferQuestion] = useState<TeachingScenario['transferQuestion']>(null);
  const [studentQuestions, setStudentQuestions] = useState<TeachingScenario['studentQuestions']>([]);
  const [retryOriginal, setRetryOriginal] = useState<SessionWithId | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<AppError | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState('');
  const [reflectionSaving, setReflectionSaving] = useState(false);
  const [reflectionMessage, setReflectionMessage] = useState('');
  const [reflectionError, setReflectionError] = useState('');
  const [transferDraft, setTransferDraft] = useState('');
  const [transferSaving, setTransferSaving] = useState(false);
  const [transferMessage, setTransferMessage] = useState('');
  const [transferError, setTransferError] = useState('');

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    setLoading(true);

    async function load() {
      try {
        const snap = await getDoc(doc(db, 'teachingSessions', sessionId!));
        if (!active) return;
        if (!snap.exists()) {
          setLoadError('수업을 찾을 수 없어요.');
          return;
        }
        const data = { ...(snap.data() as TeachingSession), id: snap.id };
        setSession(data);
        setReflectionDraft(data.reflection?.text ?? '');
        setTransferDraft(data.transferAnswer ?? '');
        if (data.scenarioSnapshot) {
          setScenarioTitle(data.scenarioSnapshot.title);
          setTransferQuestion(data.scenarioSnapshot.transferQuestion ?? null);
          setStudentQuestions(data.scenarioSnapshot.studentQuestions ?? []);
        } else {
          const scenarioSnap = await getDoc(doc(db, 'teachingScenarios', data.scenarioId));
          if (active && scenarioSnap.exists()) {
            const scenario = scenarioSnap.data() as TeachingScenario;
            setScenarioTitle(scenario.title);
            setTransferQuestion(scenario.transferQuestion ?? null);
            setStudentQuestions(scenario.studentQuestions ?? []);
          }
        }
        if (data.retryOf) {
          try {
            const originalSnap = await getDoc(doc(db, 'teachingSessions', data.retryOf));
            if (active && originalSnap.exists()) {
              setRetryOriginal({ ...(originalSnap.data() as TeachingSession), id: originalSnap.id });
            }
          } catch {
            // 원본 기록이 삭제되어도 현재 리포트는 볼 수 있어야 한다.
          }
        }
      } catch {
        if (active) setLoadError('결과를 불러오지 못했어요.');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [sessionId]);

  if (loading) return <LoadingScreen label="하니의 이해도를 정리하고 있어요" />;

  if (loadError || !session) {
    return (
      <div className="page">
        <SiteHeader mode="student" />
        <div className="center-screen">
          <Alert>{loadError || '결과를 열 수 없어요.'}</Alert>
        </div>
      </div>
    );
  }

  if (session.status !== 'report' || !session.report) {
    return <Navigate to={`/student/session/${session.id}`} replace />;
  }

  const report = session.report;
  const delta = report.understandingAfter - report.understandingBefore;
  const quiz = session.quiz ?? [];
  const groundedCount = quiz.filter((item) => item.gradingBasis === 'grounded' || (item.grounded && item.correct)).length;
  const conceptCount = quiz.filter((item) => item.gradingBasis === 'concept' || (item.correct && !item.grounded)).length;
  const provisional = report.provisional || session.provisional;
  const attempt = session.attempt ?? 1;
  const canRetry = attempt < 2 && !session.retryOf && !session.retrySessionId;
  const retryBlockedNote = session.retrySessionId
    ? '이미 다시 설명했어요. 내 기록에서 2차 설명 결과를 볼 수 있어요.'
    : attempt >= 2
      ? '다시 설명은 1회만 할 수 있어요.'
      : '';

  async function handleRetry() {
    if (!session) return;
    setRetrying(true);
    setRetryError(null);
    try {
      const result = await api.teachingRetry({ sessionId: session.id });
      navigate(`/student/session/${result.sessionId}`);
    } catch (caught) {
      setRetryError(toAppError(caught));
    } finally {
      setRetrying(false);
    }
  }

  async function handleReflection() {
    if (!session || !reflectionDraft.trim()) return;
    setReflectionSaving(true);
    setReflectionError('');
    setReflectionMessage('');
    try {
      await api.saveStudentReflection({ sessionId: session.id, text: reflectionDraft.trim() });
      setReflectionMessage('다음 설명 계획을 저장했어요.');
    } catch (caught) {
      setReflectionError(toAppError(caught).message);
    } finally {
      setReflectionSaving(false);
    }
  }

  async function handleTransfer() {
    if (!session || !transferDraft.trim()) return;
    setTransferSaving(true);
    setTransferError('');
    setTransferMessage('');
    try {
      await api.saveTransferAnswer({ sessionId: session.id, text: transferDraft.trim() });
      setTransferMessage('전이 문항 답변을 저장했어요. 선생님도 볼 수 있어요.');
    } catch (caught) {
      setTransferError(toAppError(caught).message);
    } finally {
      setTransferSaving(false);
    }
  }

  return (
    <div className="page">
      <SiteHeader mode="student" />
      <main className="page__main">
        <div className="container container--student">
          <div className="row row--between" style={{ marginBottom: 16 }}>
            <Link to="/student" className="link-button">
              <Icon name="arrow-left" width={15} height={15} style={{ display: 'inline', verticalAlign: -2 }} /> 내 수업
            </Link>
            <div className="row" style={{ gap: 8 }}>
              {attempt === 2 && <Badge tone="sun">2차 설명</Badge>}
              <Badge tone="teal" noDot>
                수업 결과
              </Badge>
            </div>
          </div>

          {!session.teacherReview?.approved &&
            (session.flags?.includes('ai_fallback') || session.flags?.includes('mock_ai') || provisional) && (
            <div style={{ marginBottom: 16 }}>
              <Alert variant="sun">
                {provisional
                  ? '이번 결과는 AI가 잠시 응답하지 못해 만든 잠정 결과예요. 선생님이 확인한 뒤 최종 안내를 받을 수 있어요.'
                  : '이번 수업은 AI가 잠시 응답하지 못해 저장된 질문으로 진행됐어요. 선생님께 알려 주세요.'}
              </Alert>
            </div>
          )}
          {session.teacherReview?.approved && (
            <div style={{ marginBottom: 16 }}>
              <Alert variant="info">
                선생님이 이 결과를 확인했어요.
                {session.teacherReview.comment ? ` ${session.teacherReview.comment}` : ''}
              </Alert>
            </div>
          )}

          <div className="report-hero reveal">
            <PaperCard className="report-hero__main">
              <span className="eyebrow">하니의 쪽지</span>
              <h1 style={{ marginTop: 8 }}>
                {delta > 0 ? '하니의 이해도가 올랐어요' : '하니의 생각을 정리했어요'}
              </h1>
              <p className="muted small">
                {scenarioTitle} · {session.studentLabel} · 설명 {session.turnCount}번
              </p>
              <UnderstandingMeter before={report.understandingBefore} after={report.understandingAfter} />
              <p className="tiny muted" style={{ marginTop: 10 }}>
                이해도는 하니가 시험에서 고른 근거와 개념 이해를 함께 계산한 결과예요.
                {report.baselineSource === 'self' ? ' 수업 전 내 자기진단을 시작점으로 삼았어요.' : ''}
              </p>
              {studentQuestions && studentQuestions.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <a href="#challenge" className="btn btn--sm">
                    {session.studentAnswers?.length
                      ? '도전 문제 결과 보기'
                      : `도전 문제 ${studentQuestions.length}문항 풀기`}
                  </a>
                </div>
              )}
            </PaperCard>

            <div className="hani-note">
              <span className="tape" aria-hidden="true" />
              <div className="row" style={{ gap: 12, marginBottom: 12 }}>
                <HaniAvatar mood={report.understandingAfter >= 70 ? 'aha' : 'confused'} size="lg" float />
                <div>
                  <strong className="display" style={{ fontSize: '1.2rem' }}>
                    하니의 한마디
                  </strong>
                  <div className="tiny muted">내 설명을 듣고 난 뒤</div>
                </div>
              </div>
              <p className="hani-note__text">{report.haniNote}</p>
              <div className="hani-note__sign">
                <Icon name="pencil" width={15} height={15} />
                하니가
              </div>
            </div>
          </div>

          <div className="two-col" style={{ marginTop: 18 }}>
            <PaperCard className="report-section">
              <h2>
                <Icon name="check" />
                네 설명의 좋은 점
              </h2>
              <ul className="plain-list">
                {report.strengths.map((strength) => (
                  <li key={strength}>{strength}</li>
                ))}
              </ul>
            </PaperCard>

            <PaperCard className="report-section">
              <h2>
                <Icon name="target" />
                아직 헷갈리는 것
              </h2>
              {report.gaps.length === 0 ? (
                <div className="row" style={{ gap: 8 }}>
                  <Icon name="sparkle" width={18} height={18} />
                  <span className="small">이번 설명에서 다룬 개념은 모두 근거와 함께 설명했어요.</span>
                </div>
              ) : (
                <ul className="plain-list plain-list--coral">
                  {report.gaps.map((gap) => (
                    <li key={gap.conceptId}>
                      <span>
                        <strong>{gap.label}</strong>
                        <span className="tiny muted" style={{ display: 'block' }}>
                          {gap.why}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </PaperCard>
          </div>

          <PaperCard tint="sun" className="report-section" style={{ marginTop: 18 }}>
            <h2>
              <Icon name="pencil" />
              다음에 설명한다면
            </h2>
            <ul className="plain-list plain-list--sun">
              {report.nextSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </PaperCard>

          <section style={{ marginTop: 30 }}>
            <div className="row row--between" style={{ marginBottom: 12 }}>
              <h2 className="display" style={{ fontSize: '1.35rem' }}>
                하니의 쪽지시험 결과
              </h2>
              <span className="tiny muted">
                정답 {quiz.filter((item) => item.correct).length} / {quiz.length} · 근거 {groundedCount} · 개념 적용 {conceptCount}
              </span>
            </div>
            <div className="result-list">
              {quiz.map((item, index) => {
                const verdict = item.correct
                  ? {
                      tone: 'ok',
                      label: item.grounded ? '정답' : '개념으로 정답',
                      icon: 'check' as const,
                    }
                  : item.grounded
                    ? { tone: 'no', label: '다시 생각', icon: 'close' as const }
                    : { tone: 'ungrounded', label: '근거 없음', icon: 'alert' as const };
                return (
                  <PaperCard key={item.questionId} className="result-card">
                    <div className="result-card__head">
                      <div>
                        <div className="result-card__question">
                          {index + 1}. {item.questionText}
                        </div>
                        <div className="tiny muted">
                          {item.kind === 'choice' ? '4지선다' : item.kind === 'ox' ? 'O/X' : '단답형'}
                        </div>
                      </div>
                      <span className={`result-verdict result-verdict--${verdict.tone}`}>
                        <Icon name={verdict.icon} width={13} height={13} />
                        {verdict.label}
                      </span>
                    </div>
                    <div className="result-card__answer">
                      <strong>하니의 답</strong>
                      {item.answer}
                    </div>
                    {item.usedQuote && item.grounded ? (
                      <div className="quote">“{item.usedQuote}”</div>
                    ) : item.correct ? (
                      <div className="quote">
                        직접 인용한 문장은 확인되지 않았지만, 수업 개념을 적용해 정답을 골랐어요.
                      </div>
                    ) : (
                      <div className="quote quote--none">학생 설명에서 근거를 찾지 못했어요.</div>
                    )}
                    <div className="result-card__explain">
                      <strong>정답:</strong> {item.correctAnswer} · {item.explanation}
                    </div>
                  </PaperCard>
                );
              })}
            </div>
          </section>

          {studentQuestions && studentQuestions.length > 0 && session.studentPreAnswers?.length ? (
            <PaperCard tint="sun" className="report-section" style={{ marginTop: 18 }}>
              <div className="row row--between" style={{ marginBottom: 8 }}>
                <h2>
                  <Icon name="clock" />
                  수업 전 내 답
                </h2>
                <Badge tone="sun">사전 확인</Badge>
              </div>
              <div className="stack" style={{ gap: 8 }}>
                {session.studentPreAnswers.map((answer) => {
                  const question = studentQuestions.find((item) => item.id === answer.questionId);
                  return (
                    <div key={answer.questionId} className="small">
                      <strong>{question?.text ?? '확인 문항'}</strong>
                      <div className="muted">{answer.answer || '답하지 않았어요.'}</div>
                    </div>
                  );
                })}
              </div>
              <p className="tiny muted" style={{ marginTop: 8 }}>
                수업 후 같은 문제에 다시 답하면 성장을 비교할 수 있어요.
              </p>
            </PaperCard>
          ) : null}

          {studentQuestions && studentQuestions.length > 0 && (
            <StudentChallenge
              sessionId={session.id}
              questions={studentQuestions}
              initialAnswers={session.studentAnswers}
            />
          )}

          {retryOriginal?.report && (
            <PaperCard tint="teal" className="report-section" style={{ marginTop: 18 }}>
              <h2>
                <Icon name="chart" />
                1차 설명과 비교
              </h2>
              <div className="two-col">
                <div>
                  <div className="tiny muted">1차 이해도</div>
                  <strong className="display" style={{ fontSize: '1.6rem' }}>
                    {retryOriginal.report.understandingAfter}
                  </strong>
                </div>
                <div>
                  <div className="tiny muted">2차 이해도</div>
                  <strong className="display" style={{ fontSize: '1.6rem', color: 'var(--teal-deep)' }}>
                    {report.understandingAfter}
                  </strong>
                </div>
              </div>
              <p className="small muted" style={{ marginTop: 8 }}>
                두 번째 설명에서 {Math.max(0, report.understandingAfter - retryOriginal.report.understandingAfter)}점 더
                올라갔어요. 달라진 점을 다음 설명에 이어 가 보세요.
              </p>
            </PaperCard>
          )}

          {transferQuestion && (
            <PaperCard tint="sun" className="report-section" style={{ marginTop: 18 }}>
              <div className="row row--between" style={{ gap: 10, alignItems: 'flex-start' }}>
                <div>
                  <div className="eyebrow">전이 문항</div>
                  <h2 style={{ marginTop: 6 }}>
                    <Icon name="target" />
                    새로운 상황에 내 말로 답하기
                  </h2>
                </div>
                <Badge tone="sun">서술형</Badge>
              </div>
              <p className="small" style={{ marginTop: 8 }}>{transferQuestion.text}</p>
              <div className="field" style={{ marginTop: 12 }}>
                <label htmlFor="transfer-answer">내 답</label>
                <textarea
                  id="transfer-answer"
                  className="textarea"
                  rows={3}
                  value={transferDraft}
                  onChange={(event) => setTransferDraft(event.target.value)}
                  maxLength={1000}
                  placeholder="내 말로 답을 써 보세요."
                />
              </div>
              {transferError && <Alert>{transferError}</Alert>}
              {transferMessage && <Alert variant="info">{transferMessage}</Alert>}
              <div className="row row--between" style={{ marginTop: 10 }}>
                <span className="tiny muted">{transferDraft.length}/1000</span>
                <StickerButton
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={transferSaving}
                  disabled={!transferDraft.trim()}
                  onClick={handleTransfer}
                >
                  전이 문항 저장
                </StickerButton>
              </div>
            </PaperCard>
          )}

          <PaperCard className="report-section" style={{ marginTop: 18 }}>
            <h2>
              <Icon name="pencil" />
              다음에 설명한다면
            </h2>
            <p className="small muted" style={{ marginTop: 4 }}>
              오늘 설명에서 무엇을 바꾸면 더 좋을지 내 말로 적어 보세요.
            </p>
            <div className="field" style={{ marginTop: 10 }}>
              <label className="sr-only" htmlFor="reflection-text">자기 성찰</label>
              <textarea
                id="reflection-text"
                className="textarea"
                rows={3}
                value={reflectionDraft}
                onChange={(event) => setReflectionDraft(event.target.value)}
                maxLength={500}
                placeholder="예: 다음에는 실제 예를 하나 더 넣어서 설명해 볼래요."
              />
            </div>
            {reflectionError && <Alert>{reflectionError}</Alert>}
            {reflectionMessage && <Alert variant="info">{reflectionMessage}</Alert>}
            <div className="row row--between" style={{ marginTop: 10 }}>
              <span className="tiny muted">{reflectionDraft.length}/500</span>
              <StickerButton
                type="button"
                variant="primary"
                size="sm"
                loading={reflectionSaving}
                disabled={!reflectionDraft.trim()}
                onClick={handleReflection}
              >
                성찰 저장
              </StickerButton>
            </div>
          </PaperCard>

          <div className="row" style={{ marginTop: 26, justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            {retryError && (
              <div style={{ width: '100%' }}>
                <Alert requestId={retryError.requestId}>{retryError.message}</Alert>
              </div>
            )}
            {canRetry ? (
              <StickerButton
                type="button"
                variant="primary"
                size="lg"
                pulse
                loading={retrying}
                onClick={handleRetry}
              >
                다시 설명하기
              </StickerButton>
            ) : (
              <button type="button" className="btn" disabled title={retryBlockedNote || '다시 설명할 수 없어요.'}>
                다시 설명하기
              </button>
            )}
            <StickerButton
              type="button"
              variant={canRetry ? 'secondary' : 'primary'}
              size="lg"
              pulse={!canRetry}
              iconAfter="arrow-right"
              onClick={() => navigate('/student#records')}
            >
              내 기록 보기
            </StickerButton>
          </div>
          <p className="tiny muted" style={{ textAlign: 'center', marginTop: 10 }}>
            {canRetry
              ? '다시 설명은 1회만 할 수 있어요. 기존 결과는 그대로 보관돼요.'
              : `${retryBlockedNote} 기존 결과는 내 기록에 남아 있어요.`}
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
