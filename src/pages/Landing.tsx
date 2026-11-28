import { Link } from 'react-router-dom';
import { SiteFooter, SiteHeader } from '../components/layout/SiteShell';
import { HaniAvatar } from '../components/ui/HaniAvatar';
import { Icon } from '../components/ui/Icon';
import { PaperCard, Badge } from '../components/ui/PaperCard';
import { useAuth } from '../app/providers';

export function Landing() {
  const { profile } = useAuth();
  const primaryTo = profile?.role === 'teacher' || profile?.role === 'admin' ? '/teacher' : profile?.role === 'student' ? '/student' : '/join';
  const primaryLabel =
    profile?.role === 'teacher' || profile?.role === 'admin'
      ? '선생님 대시보드로'
      : profile?.role === 'student'
        ? '내 수업으로 가기'
        : '학급 코드로 입장';

  return (
    <div className="page">
      <SiteHeader mode="landing" />
      <main className="page__main" style={{ paddingTop: 0 }}>
        <section className="landing-hero">
          <div className="container">
            <div className="landing-hero__grid">
              <div className="reveal">
                <span className="eyebrow">초등 3~6학년 · 국어·수학·사회·과학·영어</span>
                <h1>
                  내가 하니의
                  <br />
                  <span className="marker">선생님</span>이 되어,
                  <br />
                  설명으로 배워요
                </h1>
                <p className="landing-hero__lead">
                  AI 친구 하니는 분모가 크면 분수가 크다고 믿어요. 학생이 직접 설명하고, 하니의 쪽지시험을
                  통과해야 이해도가 올라가요.
                </p>
                <div className="hero-actions">
                  <Link to={primaryTo} className={`btn btn--primary btn--lg${profile ? '' : ' btn-pulse'}`}>
                    {primaryLabel}
                    <Icon name="arrow-right" width={19} height={19} />
                  </Link>
                  <Link to="/login" className="btn btn--outline btn--lg">
                    교사로 시작하기
                  </Link>
                </div>
                <div className="hero-meta">
                  <span>
                    <Icon name="clock" />
                    한 차시 20분
                  </span>
                  <span>
                    <Icon name="users" />
                    학급 코드로 입장
                  </span>
                  <span>
                    <Icon name="shield" />
                    실명 없이 별명으로
                  </span>
                </div>
              </div>

              <div className="hero-demo reveal reveal--delay-1">
                <PaperCard>
                  <span className="tape" aria-hidden="true" />
                  <div className="hero-demo__head">
                    <HaniAvatar mood="confused" decorative />
                    <div>
                      <strong>하니</strong>
                      <div className="tiny muted">4학년 · 분수의 크기 비교</div>
                    </div>
                    <span style={{ marginLeft: 'auto' }}>
                      <Badge tone="sun">헷갈리는 중</Badge>
                    </span>
                  </div>
                  <div className="hero-demo__chat">
                    <div className="bubble-row">
                      <div className="bubble bubble--hani">나는 1/8이 1/4보다 크다고 생각해. 분모가 크니까!</div>
                    </div>
                    <div className="bubble-row bubble-row--student">
                      <div className="bubble bubble--student">
                        같은 피자를 8조각으로 나누면 한 조각이 더 작아져. 나눌수록 작아지니까.
                      </div>
                    </div>
                    <div className="bubble-row">
                      <HaniAvatar mood="aha" decorative />
                      <div className="bubble bubble--hani">아! 그럼 8조각 중 1조각이 더 작다는 거예요?</div>
                    </div>
                  </div>
                  <div className="hero-demo__foot">
                    <span>설명 → 질문 → 쪽지시험</span>
                    <Badge tone="teal" noDot>
                      예시 대화
                    </Badge>
                  </div>
                </PaperCard>
                <div className="hero-sticker" aria-hidden="true">
                  설명이
                  <br />
                  가르침이
                  <br />
                  돼요
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="how">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">수업 흐름</span>
                <h2 style={{ marginTop: 10 }}>하니는 이렇게 배워요</h2>
              </div>
              <p>
                정답을 알려 주는 AI가 아니라, 학생의 설명을 듣고 시험을 보는 AI예요. 하니가 “이해했어요”라고
                말해도 점수는 코드가 확인해요.
              </p>
            </div>
            <div className="steps-grid">
              <PaperCard className="step-card reveal">
                <span className="step-card__num">01</span>
                <h3>하니의 생각을 들어요</h3>
                <p>하니가 가진 오개념을 먼저 확인해요. 틀린 생각을 찾는 것부터 설명이 시작돼요.</p>
              </PaperCard>
              <PaperCard className="step-card reveal reveal--delay-1">
                <span className="step-card__num">02</span>
                <h3>내 말로 설명해요</h3>
                <p>예시, 이유, 반례를 골라 4~8번 설명해요. 하니가 되묻고, 학생은 다시 정리해요.</p>
              </PaperCard>
              <PaperCard className="step-card reveal reveal--delay-2">
                <span className="step-card__num">03</span>
                <h3>쪽지시험으로 확인해요</h3>
                <p>하니가 학생의 설명과 배운 개념으로 3문제를 풀어요. 직접 인용이 없어도 개념을 적용한 정답은 인정해요.</p>
              </PaperCard>
            </div>
          </div>
        </section>

        <section className="section" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="feature-grid">
              <PaperCard tint="plain">
                <div className="row row--between" style={{ marginBottom: 16 }}>
                  <h2 className="display" style={{ fontSize: 'clamp(1.5rem, 2.6vw, 2rem)' }}>
                    설명의 빈틈을 바로 보여 줘요
                  </h2>
                  <Badge tone="teal" noDot>
                    화면 예시
                  </Badge>
                </div>
                <div className="two-col">
                  <div>
                    <div className="meter-block__label">하니가 이해한 것</div>
                    <ul className="plain-list" style={{ marginTop: 10 }}>
                      <li>전체를 더 많이 나눌수록 한 조각이 작아진다는 것</li>
                      <li>같은 크기 피자로 비교해야 한다는 것</li>
                    </ul>
                  </div>
                  <div>
                    <div className="meter-block__label">아직 헷갈리는 것</div>
                    <ul className="plain-list plain-list--coral" style={{ marginTop: 10 }}>
                      <li>분자가 같을 때 크기를 비교하는 방법</li>
                      <li>분모와 분자를 함께 볼 때의 기준</li>
                    </ul>
                  </div>
                </div>
                <div style={{ marginTop: 20 }}>
                  <div className="meter" aria-hidden="true">
                    <div className="meter__fill" style={{ width: '62%' }} />
                  </div>
                  <div className="row row--between" style={{ marginTop: 8 }}>
                    <span className="tiny muted">수업 전</span>
                    <span className="tiny">이해도는 별 3단계로 보여 줘요</span>
                  </div>
                </div>
              </PaperCard>
              <div className="stack">
                <PaperCard tint="sun">
                  <h3 className="display" style={{ fontSize: '1.35rem', marginBottom: 10 }}>
                    코드가 확인하는 것
                  </h3>
                  <ul className="feature-list">
                    <li>
                      <Icon name="check" />
                      하니가 인용한 말이 내 설명에 실제로 있는지 대조해요.
                    </li>
                    <li>
                      <Icon name="check" />
                      점수는 개념·쪽지시험·명료성 공식으로 코드가 계산해요.
                    </li>
                    <li>
                      <Icon name="check" />
                      근거가 없는 답은 정답으로 세지 않아요.
                    </li>
                  </ul>
                </PaperCard>
                <PaperCard>
                  <div className="row" style={{ gap: 10 }}>
                    <HaniAvatar mood="curious" decorative />
                    <p className="small">
                      “정답을 알려 줘”라고 해도 하니는 <strong>네 설명을 듣고 싶어</strong>라고 답해요.
                    </p>
                  </div>
                </PaperCard>
              </div>
            </div>
          </div>
        </section>

        <section className="container" id="teacher">
          <div className="teacher-band">
            <span className="eyebrow" style={{ color: 'var(--sun)' }}>
              선생님께
            </span>
            <h2>설명하는 수업을, 기록이 남는 수업으로</h2>
            <p>
              학생이 어디서 막혔는지 대화 기록과 루브릭 근거로 확인해요. 점수와 승인은 AI가 아니라
              선생님이 마지막에 결정해요.
            </p>
            <div className="teacher-band__grid">
              <div className="teacher-band__item">
                <strong>대화 전문과 루브릭</strong>
                <span>학생이 놓친 개념과 하니의 질문 흐름을 확인해요.</span>
              </div>
              <div className="teacher-band__item">
                <strong>세션 리포트</strong>
                <span>쪽지시험의 근거 검증 결과를 문항별로 봐요.</span>
              </div>
              <div className="teacher-band__item">
                <strong>문제 제작소</strong>
                <span>교과서 지문에서 문제 초안을 만들어 검수해요.</span>
              </div>
            </div>
            <div className="teacher-band__cta">
              <Link to="/login" className="btn btn--sun btn--lg">
                교사 계정으로 로그인
                <Icon name="arrow-right" width={18} height={18} />
              </Link>
              <span className="small" style={{ color: 'rgba(251,247,236,.86)', alignSelf: 'center' }}>
                지금은 학생 수업부터 교사 도구·문제 제작소까지 열려 있어요.
              </span>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
