import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SiteFooter, SiteHeader } from '../components/layout/SiteShell';
import { Alert } from '../components/ui/Alert';
import { Icon } from '../components/ui/Icon';
import { PaperCard } from '../components/ui/PaperCard';
import { StickerButton } from '../components/ui/StickerButton';
import { useAuth } from '../app/providers';
import { api } from '../lib/functions';
import { toAppError } from '../lib/errors';

export function Privacy() {
  const { profile, user, signOutUser } = useAuth();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleDelete() {
    setDeleting(true);
    setError('');
    setMessage('');
    try {
      const result = await api.requestDataDeletion({});
      if (result.deleted) {
        await signOutUser().catch(() => undefined);
        navigate('/', { replace: true });
        return;
      }
      setMessage('삭제 요청을 접수했어요. 담당자가 확인한 뒤 처리합니다.');
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setDeleting(false);
      setConfirming(false);
    }
  }

  return (
    <div className="page">
      <SiteHeader mode="landing" />
      <main className="page__main">
        <div className="container" style={{ maxWidth: 820 }}>
          <div className="row" style={{ marginBottom: 16 }}>
            <Link to="/" className="link-button">
              <Icon name="arrow-left" width={15} height={15} style={{ display: 'inline', verticalAlign: -2 }} /> 홈
            </Link>
          </div>
          <PaperCard>
            <span className="eyebrow">개인정보</span>
            <h1 style={{ marginTop: 8 }}>개인정보 수집·이용 안내</h1>
            <p className="muted" style={{ marginTop: 8 }}>
              티칭 랩은 학생 계정에 실명·이메일을 요구하지 않습니다. 다만 학생이 설명에 직접 적은 내용은
              수업 기록으로 저장될 수 있으니, 실명·연락처는 입력하지 않도록 안내해 주세요.
            </p>
            <div className="stack" style={{ gap: 14, marginTop: 20 }}>
              <section>
                <h2 className="display" style={{ fontSize: '1.2rem' }}>무엇을 모으나요?</h2>
                <ul className="plain-list">
                  <li>학생: 별명, 학급, 설명 대화, 쪽지시험 결과, 자기 성찰·도전·복습 답변</li>
                  <li>교사: 선생님 표시 이름, 학급 정보, 수업 시나리오와 메모, 선생님이 연결한 Gemini API 키 (기존 Google 계정 프로필은 이메일·이름 포함)</li>
                  <li>자동 수집: 오류 요청 번호, AI 사용량·예상 원가, 접속 오류 기록</li>
                </ul>
              </section>
              <section>
                <h2 className="display" style={{ fontSize: '1.2rem' }}>왜 모으나요?</h2>
                <ul className="plain-list">
                  <li>수업 진행, 하니의 질문·쪽지시험, 교사 리포트를 제공하기 위해</li>
                  <li>AI 사용량과 예상 원가를 관리하고 장애를 확인하기 위해</li>
                </ul>
              </section>
              <section>
                <h2 className="display" style={{ fontSize: '1.2rem' }}>얼마나 보관하나요?</h2>
                <ul className="plain-list">
                  <li>수업 대화·결과: 기본 30일 뒤 자동 삭제 (개발 환경 7일)</li>
                  <li>교사가 세션을 직접 삭제할 수 있어요.</li>
                  <li>AI 사용량 이벤트와 오류 기록: 최대 90일 뒤 삭제되도록 설정합니다.</li>
                </ul>
              </section>
              <section>
                <h2 className="display" style={{ fontSize: '1.2rem' }}>누가 볼 수 있나요?</h2>
                <ul className="plain-list">
                  <li>학생은 자기 기록만, 교사는 자기 학급 기록만 볼 수 있어요.</li>
                  <li>선생님이 연결한 Gemini API 키는 암호화해 서버에만 보관하고, 브라우저로 다시 내려오지 않아요. 설정에서 언제든 연결을 해제할 수 있어요.</li>
                  <li>수업 대화·설명·교과서 이미지 등 AI 요청 내용은 응답을 만들기 위해 Google Gemini API로 전송돼요. 교과서 이미지·PDF 원본은 앱 서버에 저장하지 않아요.</li>
                </ul>
              </section>
              <section>
                <h2 className="display" style={{ fontSize: '1.2rem' }}>내 기록을 지우고 싶어요</h2>
                <p className="small muted">
                  학생은 아래 버튼으로 자기 수업 기록·프로필·익명 계정을 바로 삭제할 수 있어요. 교사 계정은 담당자에게
                  삭제 요청이 접수됩니다.
                </p>
                {message && <Alert variant="info">{message}</Alert>}
                {error && <Alert>{error}</Alert>}
                {!user ? (
                  <Link to="/join" className="btn btn--sm">학생으로 입장하기</Link>
                ) : confirming ? (
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <Alert variant="sun">삭제하면 되돌릴 수 없어요. 정말 삭제할까요?</Alert>
                    <button type="button" className="btn btn--ghost" onClick={() => setConfirming(false)} disabled={deleting}>
                      취소
                    </button>
                    <StickerButton type="button" variant="danger" loading={deleting} onClick={handleDelete}>
                      내 기록·계정 삭제
                    </StickerButton>
                  </div>
                ) : (
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => setConfirming(true)}>
                    내 기록 삭제 요청
                  </button>
                )}
                {profile?.role === 'teacher' && (
                  <p className="tiny muted" style={{ marginTop: 8 }}>
                    교사 계정은 학급 기록 보존·감사 의무가 있어 담당자 확인 후 처리됩니다.
                  </p>
                )}
              </section>
            </div>
          </PaperCard>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
