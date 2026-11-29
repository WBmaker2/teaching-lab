import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportClientError } from '../lib/monitoring';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    reportClientError(error, `react:${info.componentStack?.slice(0, 120) ?? 'unknown'}`);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="center-screen">
          <div className="stack" style={{ maxWidth: 420, textAlign: 'center' }}>
            <h1 className="display" style={{ fontSize: '1.6rem' }}>
              화면을 불러오지 못했어요
            </h1>
            <p className="muted">잠시 뒤 다시 시도해 주세요. 계속되면 선생님께 알려 주세요.</p>
            <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
              새로고침
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
