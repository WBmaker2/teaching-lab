import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { HaniAvatar } from '../../components/ui/HaniAvatar';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { LoadingScreen } from '../../components/routing/Guards';
import { db } from '../../lib/firebase';
import { normalizeText } from '../../../shared/scoring';
import type { TeachingSession } from '../../../shared/contracts/teaching';

type SessionWithId = TeachingSession & { id: string };

const KIND_LABEL: Record<string, string> = {
  choice: '4지선다',
  ox: 'O/X',
  short: '단답형',
};

function findSelectedOption(options: string[], answer: string): number {
  const normalizedAnswer = normalizeText(answer);
  if (!normalizedAnswer) return -1;
  const exact = options.findIndex((option) => normalizeText(option) === normalizedAnswer);
  if (exact >= 0) return exact;
  return options.findIndex((option) => {
    const normalizedOption = normalizeText(option);
    return normalizedOption.length > 0 && normalizedAnswer.includes(normalizedOption);
  });
}

export function Quiz() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionWithId | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    setLoading(true);
    getDoc(doc(db, 'teachingSessions', sessionId))
      .then((snap) => {
        if (!active) return;
        if (!snap.exists()) {
          setLoadError('수업을 찾을 수 없어요.');
          return;
        }
        setSession({ ...(snap.data() as TeachingSession), id: snap.id });
      })
      .catch(() => {
        if (active) setLoadError('쪽지시험을 불러오지 못했어요.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  if (loading) return <LoadingScreen label="하니의 쪽지시험을 펼치고 있어요" />;

  if (loadError || !session) {
    return (
      <div className="page">
        <SiteHeader mode="student" />
        <div className="center-screen">
          <Alert>{loadError || '수업을 열 수 없어요.'}</Alert>
        </div>
      </div>
    );
  }

  if (session.status !== 'report' || session.quiz.length === 0) {
    return <Navigate to={`/student/session/${session.id}`} replace />;
  }

  const quiz = session.quiz;
  const current = quiz[Math.min(step, quiz.length - 1)];
  const isLast = step === quiz.length - 1;
  const selectedOptionIndex = current.options.length > 0 ? findSelectedOption(current.options, current.answer) : -1;

  return (
    <div className="page">
      <SiteHeader mode="student" />
      <main className="page__main">
        <div className="container container--student">
          <div className="quiz-shell">
            <div className="quiz-top">
              <div>
                <span className="eyebrow">하니의 쪽지시험</span>
                <h1 className="display" style={{ fontSize: 'clamp(1.6rem, 3vw, 2.1rem)', marginTop: 6 }}>
                  하니가 네 설명과 개념으로 답했어요
                </h1>
              </div>
              <div className="quiz-dots" aria-label={`${quiz.length}문제 중 ${step + 1}번째`}>
                {quiz.map((item, index) => (
                  <span
                    key={item.questionId}
                    className={`quiz-dots__dot${index < step ? ' is-done' : index === step ? ' is-current' : ''}`}
                  />
                ))}
              </div>
            </div>

            <PaperCard className="quiz-card reveal" key={current.questionId}>
              <div className="quiz-card__kind">
                <Badge tone="muted">{KIND_LABEL[current.kind] ?? '문제'}</Badge>
                <span className="tiny muted">
                  {step + 1} / {quiz.length}
                </span>
              </div>
              <h2 className="quiz-question">{current.questionText}</h2>

              {current.options.length > 0 && (
                <ul className="quiz-options" aria-label="선택지">
                  {current.options.map((option, index) => {
                    const selected = index === selectedOptionIndex;
                    return (
                      <li
                        key={`${option}-${index}`}
                        className={`quiz-option${selected ? ' is-selected' : ''}`}
                        aria-current={selected ? 'true' : undefined}
                      >
                        <span className="quiz-option__letter" aria-hidden="true">
                          {String.fromCharCode(65 + index)}
                        </span>
                        <span>{option}</span>
                        {selected && <span className="quiz-option__badge">하니 선택</span>}
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="quiz-answer">
                <div className="quiz-answer__head">
                  <HaniAvatar mood={current.correct ? 'aha' : current.grounded ? 'thinking' : 'stuck'} />
                  <div>
                    <strong className="small">하니의 답</strong>
                    <div>
                      <Badge tone={current.correct ? 'teal' : 'sun'}>
                        {current.grounded
                          ? '설명에서 근거를 찾음'
                          : current.correct
                            ? '개념을 적용해 답함'
                            : '근거를 찾지 못함'}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="quiz-answer__text">{current.answer}</div>
                {current.usedQuote && current.grounded ? (
                  <div className="quote">
                    “{current.usedQuote}”
                    <div className="tiny" style={{ marginTop: 4, opacity: 0.8 }}>
                      학생 설명에서 가져온 근거
                    </div>
                  </div>
                ) : current.usedQuote ? (
                  <div className="quote quote--none">
                    하니가 “{current.usedQuote}”라고 인용했지만, 네 설명에서 정확히 찾지 못했어요.
                  </div>
                ) : current.correct ? (
                  <div className="quote">
                    학생 설명에서 직접 인용한 문장은 없지만, 수업에서 배운 개념을 적용해 답했어요.
                  </div>
                ) : (
                  <div className="quote quote--none">
                    하니가 개념을 적용해 보았지만, 네 설명에서 직접 근거는 찾지 못했어요.
                  </div>
                )}
              </div>
            </PaperCard>

            <div className="alert alert--info" style={{ marginTop: 16 }}>
              <span className="alert__icon" aria-hidden="true">i</span>
              <div>정답 여부는 다음 화면에서 확인해요. 먼저 하니가 어떤 근거를 골랐는지 살펴봐요.</div>
            </div>

            <div className="quiz-nav">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setStep((value) => Math.max(0, value - 1))}
                disabled={step === 0}
              >
                <Icon name="arrow-left" width={17} height={17} />
                이전 문제
              </button>
              {isLast ? (
                <StickerButton
                  type="button"
                  variant="primary"
                  size="lg"
                  pulse
                  onClick={() => navigate(`/student/session/${session.id}/report`)}
                  iconAfter="arrow-right"
                >
                  결과 보기
                </StickerButton>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => setStep((value) => Math.min(quiz.length - 1, value + 1))}
                >
                  다음 문제
                  <Icon name="arrow-right" width={17} height={17} />
                </button>
              )}
            </div>

            {quiz.length === 0 && (
              <PaperCard>
                <EmptyState title="쪽지시험이 아직 없어요">설명을 마치면 하니가 시험을 봐요.</EmptyState>
              </PaperCard>
            )}

            <p className="tiny muted" style={{ textAlign: 'center', marginTop: 18 }}>
              {session.studentLabel} · {session.turnCount}번 설명 · 하니의 쪽지시험 {quiz.length}문항
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
