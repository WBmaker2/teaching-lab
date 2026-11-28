import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { signInWithCustomToken } from 'firebase/auth';
import { Alert } from '../components/ui/Alert';
import { LoadingScreen } from '../components/routing/Guards';
import { auth } from '../lib/firebase';

/**
 * 교사용 학생 체험 진입점.
 * 교사 탭과 다른 호스팅 도메인에서 열려 Firebase Auth 저장소가 분리된다.
 * URL의 일회성 custom token으로 체험 학생 계정에 로그인한 뒤 학생 수업으로 이동한다.
 */
export function Preview() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const token = params.get('token');
    const scenarioId = params.get('scenarioId');
    if (!token || !scenarioId) {
      setError('체험 링크가 올바르지 않아요. 교사 화면에서 다시 시도해 주세요.');
      return;
    }

    // 주소창에서 토큰을 지운 뒤 로그인한다.
    window.history.replaceState({}, '', '/preview');

    signInWithCustomToken(auth, token)
      .then(() => navigate(`/student/lesson/${scenarioId}`, { replace: true }))
      .catch(() => setError('체험 세션을 시작하지 못했어요. 교사 화면에서 다시 시도해 주세요.'));
  }, [navigate, params]);

  if (!error) return <LoadingScreen label="학생 체험을 준비하고 있어요" />;

  return (
    <div className="page">
      <main className="page__main">
        <div className="container container--student" style={{ paddingTop: 80 }}>
          <Alert>{error}</Alert>
          <div className="row" style={{ marginTop: 18 }}>
            <Link to="/" className="btn btn--primary">
              홈으로
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
