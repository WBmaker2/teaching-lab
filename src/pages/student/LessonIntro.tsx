import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { HaniAvatar } from '../../components/ui/HaniAvatar';
import { Icon } from '../../components/ui/Icon';
import { Badge, ConceptChip, EmptyState, PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { StudentPreChallenge } from '../../components/student/StudentPreChallenge';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import type { TeachingScenario } from '../../../shared/contracts/teaching';

export function LessonIntro() {
  const { scenarioId } = useParams<{ scenarioId: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [scenario, setScenario] = useState<(TeachingScenario & { id: string }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [starting, setStarting] = useState(false);
  const [selfRating, setSelfRating] = useState<0 | 1 | 2 | 3>(0);
  const [preAnswers, setPreAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!scenarioId) return;
    let active = true;
    setLoading(true);
    getDoc(doc(db, 'teachingScenarios', scenarioId))
      .then((snap) => {
        if (!active) return;
        if (!snap.exists()) {
          setError(new AppError({ code: 'INVALID_INPUT', message: '수업을 찾을 수 없어요.' }));
          return;
        }
        const data = { ...(snap.data() as TeachingScenario), id: snap.id };
        if (data.status !== 'published' || data.classroomId !== profile?.classroomId) {
          setError(new AppError({ code: 'FORBIDDEN', message: '우리 학급에 공개된 수업이 아니에요.' }));
          return;
        }
        const now = Date.now();
        const from = data.availableFrom ? Date.parse(data.availableFrom) : NaN;
        const until = data.availableUntil ? Date.parse(data.availableUntil) : NaN;
        if ((Number.isFinite(from) && now < from) || (Number.isFinite(until) && now > until)) {
          setError(new AppError({ code: 'FORBIDDEN', message: '지금은 이 수업을 들을 수 있는 기간이 아니에요.' }));
          return;
        }
        setScenario(data);
      })
      .catch(() => {
        if (active) setError(new AppError({ code: 'INTERNAL', message: '수업을 불러오지 못했어요.' }));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scenarioId, profile?.classroomId]);

  async function handleStart() {
    if (!scenario) return;
    if (!selfRating) {
      setError(new AppError({ code: 'INVALID_INPUT', message: '먼저 내가 얼마나 알고 있는지 골라 주세요.' }));
      return;
    }
    setStarting(true);
    setError(null);
    try {
      const hasPreAnswers = Object.values(preAnswers).some((value) => value.trim().length > 0);
      const result = await api.teachingStart({
        scenarioId: scenario.id,
        selfRating,
        ...(hasPreAnswers && scenario.studentQuestions?.length
          ? {
              preAnswers: scenario.studentQuestions.map((question) => ({
                questionId: question.id,
                answer: (preAnswers[question.id] ?? '').trim(),
              })),
            }
          : {}),
      });
      navigate(`/student/session/${result.sessionId}`, { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setStarting(false);
    }
  }

  if (loading) {
    return (
      <div className="page">
        <SiteHeader mode="student" />
        <div className="center-screen">
          <p className="muted">수업을 펼치고 있어요.</p>
        </div>
      </div>
    );
  }

  if (!scenario) {
    return (
      <div className="page">
        <SiteHeader mode="student" />
        <main className="page__main">
          <div className="container container--student">
            <PaperCard>
              <EmptyState
                icon={<Icon name="book" width={26} height={26} />}
                title="수업을 열 수 없어요"
                action={<Link to="/student" className="btn btn--primary">내 수업으로</Link>}
              >
                {error?.message ?? '선생님께 학급 코드와 수업 공개 여부를 확인해 주세요.'}
              </EmptyState>
            </PaperCard>
          </div>
        </main>
      </div>
    );
  }

  const intro =
    scenario.introMessage ??
    `안녕! 나는 하니야. 나는 “${(scenario.misconceptions[0]?.statement ?? '아직 잘 모르는 것').replace(/[.!?。]+$/, '')}”라고 생각해. 왜 그런지 네가 설명해 줄래?`;

  return (
    <div className="page">
      <SiteHeader mode="student" />
      <main className="page__main">
        <div className="container container--student">
          <div className="row" style={{ marginBottom: 18 }}>
            <Link to="/student" className="link-button">
              <Icon name="arrow-left" width={15} height={15} style={{ display: 'inline', verticalAlign: -2 }} /> 내 수업
            </Link>
          </div>

          <div className="lesson-intro">
            <div className="lesson-intro__hani reveal">
              <HaniAvatar mood="confused" size="xl" float />
              <div className="lesson-intro__speech">
                <div className="bubble bubble--hani">{intro}</div>
              </div>
              <Badge tone="sun">하니 · {scenario.grade}학년</Badge>
            </div>

            <PaperCard className="reveal reveal--delay-1">
              <div className="row" style={{ gap: 6, marginBottom: 8 }}>
                <Badge tone="teal" noDot>
                  {scenario.subject}
                </Badge>
                <Badge tone="muted" noDot>
                  {scenario.grade}학년
                </Badge>
              </div>
              <h1 className="display" style={{ fontSize: 'clamp(1.8rem, 3.4vw, 2.5rem)' }}>
                {scenario.title}
              </h1>
              <p className="muted" style={{ marginTop: 4 }}>
                {scenario.topic}
              </p>

              <ol className="lesson-steps">
                <li>하니의 생각을 먼저 듣고, 어디가 틀렸는지 찾아봐요.</li>
                <li>내 말로 4~8번 설명해요. 하니가 이유와 예시를 물어봐요.</li>
                <li>하니가 네 설명과 배운 개념으로 쪽지시험을 봐요. 결과는 함께 확인해요.</li>
              </ol>

              <div className="chip-row" style={{ marginBottom: 18 }}>
                {scenario.keyConcepts.map((concept) => (
                  <ConceptChip key={concept.id} label={concept.label} />
                ))}
              </div>

              <div className="alert alert--info" style={{ marginBottom: 18 }}>
                <span className="alert__icon" aria-hidden="true">i</span>
                <div>
                  하니는 정답을 알려 주지 않아요. 네 설명을 듣고 <strong>스스로 이해한 만큼만</strong> 답해요.
                </div>
              </div>

              {scenario.studentQuestions?.length ? (
                <StudentPreChallenge
                  questions={scenario.studentQuestions}
                  answers={preAnswers}
                  onChange={(questionId, value) =>
                    setPreAnswers((previous) => ({ ...previous, [questionId]: value }))
                  }
                />
              ) : null}

              <div className="self-check">
                <div className="self-check__head">
                  <strong>설명하기 전, 내 이해도는?</strong>
                  <span className="tiny muted">수업 뒤 성장을 비교하는 데 써요.</span>
                </div>
                <div className="self-check__options" role="radiogroup" aria-label="수업 전 자기 이해도">
                  {[
                    { value: 1 as const, label: '처음 들어요', hint: '오늘 처음 배워요' },
                    { value: 2 as const, label: '조금 알아요', hint: '들어 본 적 있어요' },
                    { value: 3 as const, label: '설명할 수 있어요', hint: '친구에게 말할 수 있어요' },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`self-check__option${selfRating === option.value ? ' is-selected' : ''}`}
                      onClick={() => setSelfRating(option.value)}
                      role="radio"
                      aria-checked={selfRating === option.value}
                    >
                      <strong>{option.label}</strong>
                      <span className="tiny muted">{option.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div style={{ marginBottom: 14 }}>
                  <Alert requestId={error.requestId}>{error.message}</Alert>
                </div>
              )}

              <StickerButton
                type="button"
                variant="primary"
                size="lg"
                block
                pulse
                loading={starting}
                onClick={handleStart}
                disabled={!selfRating}
                iconAfter="arrow-right"
              >
                {starting ? '하니를 만나는 중' : '설명 시작하기'}
              </StickerButton>

              <div className="row" style={{ justifyContent: 'center', marginTop: 12, gap: 6 }}>
                <Icon name="clock" width={14} height={14} />
                <span className="tiny muted">약 {scenario.estimatedMinutes ?? 20}분 · 중간에 나가도 이어서 할 수 있어요</span>
              </div>
            </PaperCard>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
