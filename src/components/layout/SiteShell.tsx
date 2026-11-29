import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/providers';
import { Icon } from '../ui/Icon';
import { UpdateLogModal } from '../ui/UpdateLogModal';

function Brand() {
  return (
    <Link to="/" className="brand" aria-label="티칭 랩 홈">
      <span className="brand__mark" aria-hidden="true">
        <Icon name="pencil" width={22} height={22} />
      </span>
      <span>
        티칭 랩
        <small>TEACHING LAB</small>
      </span>
    </Link>
  );
}

export function SiteHeader({ mode }: { mode: 'landing' | 'student' | 'teacher' }) {
  const { profile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleSignOut() {
    setLoggingOut(true);
    navigate('/');
    try {
      await signOutUser();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="site-header">
      <div className="container">
        <div className="site-header__inner">
          <Brand />
          {mode === 'landing' ? (
            <>
              <nav className="nav" aria-label="주요 메뉴">
                <a className="nav-link" href="/#how">
                  어떻게 하나요
                </a>
                <a className="nav-link" href="/#teacher">
                  선생님께
                </a>
                <Link className="nav-link" to="/login">
                  교사 로그인
                </Link>
              </nav>
              <div className="header-actions">
                <Link className="btn btn--primary btn--sm" to="/join">
                  학급 코드로 입장
                </Link>
              </div>
            </>
          ) : mode === 'student' ? (
            <>
              <nav className="nav" aria-label="학생 메뉴">
                <NavLink
                  className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
                  to="/student"
                  end
                >
                  오늘의 수업
                </NavLink>
                <Link className="nav-link" to="/student#records">
                  내 기록
                </Link>
              </nav>
              <div className="header-actions">
                <span className="role-badge">
                  <span className="role-badge__dot" aria-hidden="true" />
                  {profile?.preview ? '체험 모드' : profile?.label ?? '학생'}
                  {profile?.classroomName ? ` · ${profile.classroomName}` : ''}
                </span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleSignOut}
                  disabled={loggingOut}
                >
                  <Icon name="logout" width={16} height={16} />
                  나가기
                </button>
              </div>
            </>
          ) : (
            <>
              <nav className="nav" aria-label="교사 메뉴">
                <NavLink
                  className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
                  to="/teacher"
                  end
                >
                  대시보드
                </NavLink>
                <NavLink
                  className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
                  to="/teacher/scenarios"
                >
                  시나리오
                </NavLink>
                <NavLink
                  className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
                  to="/teacher/factory"
                >
                  문제 제작소
                </NavLink>
                {profile?.role === 'admin' && (
                  <NavLink
                    className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
                    to="/teacher/admin"
                  >
                    관리
                  </NavLink>
                )}
                <NavLink
                  className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
                  to="/teacher/settings"
                >
                  설정
                </NavLink>
              </nav>
              <div className="header-actions">
                <span className="role-badge role-badge--teacher">
                  <span className="role-badge__dot" aria-hidden="true" />
                  {profile?.role === 'admin' ? '관리자' : '교사'}
                </span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleSignOut}
                  disabled={loggingOut}
                >
                  <Icon name="logout" width={16} height={16} />
                  로그아웃
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ teacher = false }: { teacher?: boolean }) {
  const [logOpen, setLogOpen] = useState(false);
  return (
    <>
      <footer className="site-footer">
        <div className={`container${teacher ? ' container--teacher' : ''}`}>
          <div className="site-footer__inner">
            <div>
              <strong style={{ color: 'var(--ink)' }}>티칭 랩</strong> · 내가 하니의 선생님
              <div className="tiny" style={{ marginTop: 4 }}>
                초등 3~6학년 국어·수학·사회·과학·영어 · 학생은 학급 코드로 입장해요.
              </div>
            </div>
            <div className="site-footer__links">
              <button type="button" className="link-button" onClick={() => setLogOpen(true)}>
                업데이트 내역
              </button>
              <Link className="link-button" to={teacher ? '/teacher' : '/login'}>
                {teacher ? '대시보드' : '교사 로그인'}
              </Link>
              <Link className="link-button" to="/privacy">
                개인정보
              </Link>
              <span className="tiny">개인정보는 필요한 만큼만 모아요.</span>
            </div>
          </div>
        </div>
      </footer>
      <UpdateLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </>
  );
}
