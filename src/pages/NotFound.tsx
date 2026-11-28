import { Link } from 'react-router-dom';
import { SiteHeader } from '../components/layout/SiteShell';
import { HaniAvatar } from '../components/ui/HaniAvatar';
import { EmptyState, PaperCard } from '../components/ui/PaperCard';

export function NotFound() {
  return (
    <div className="page">
      <SiteHeader mode="landing" />
      <main className="page__main">
        <div className="container container--student">
          <PaperCard>
            <EmptyState
              icon={<HaniAvatar mood="confused" decorative />}
              title="페이지를 찾지 못했어요"
              action={
                <Link to="/" className="btn btn--primary">
                  처음으로
                </Link>
              }
            >
              주소가 바뀌었거나 없는 페이지예요. 하니가 길을 잃었어요.
            </EmptyState>
          </PaperCard>
        </div>
      </main>
    </div>
  );
}
