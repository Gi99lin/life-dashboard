import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertIcon } from './Icons';

interface ErrorBoundaryProps {
  section: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[ErrorBoundary:${this.props.section}]`, error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="view-container" aria-label={this.props.section}>
          <div className="card">
            <div className="empty-block">
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--red)' }}>
                <AlertIcon size={15} />
                <span>Не удалось отобразить раздел «{this.props.section}»</span>
              </strong>
              <span className="mono" style={{ fontSize: 12 }}>
                {this.state.error.message}
              </span>
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => this.setState({ error: null })}
                >
                  Попробовать снова
                </button>
              </div>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
