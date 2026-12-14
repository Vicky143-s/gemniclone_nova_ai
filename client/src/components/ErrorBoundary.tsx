import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = {
  children: ReactNode;
};

type State = {
  hasError: boolean;
  message: string;
};

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('NOVA AI render error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: '#0b0d14',
            color: '#f1f3fa',
            display: 'grid',
            placeItems: 'center',
            padding: '24px',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: 440,
              background: '#11141e',
              border: '1px solid #252b3b',
              borderRadius: 16,
              padding: 24,
            }}
          >
            <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>Something went wrong</h2>
            <p style={{ margin: '0 0 16px', color: '#98a0b6', fontSize: 13, lineHeight: 1.5 }}>
              {this.state.message}
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  border: 0,
                  borderRadius: 10,
                  padding: '9px 14px',
                  background: '#8b5cf6',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                Reload page
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('nova-ai-chats-v1');
                  localStorage.removeItem('nova-ai-chats-v2');
                  window.location.reload();
                }}
                style={{
                  border: '1px solid #252b3b',
                  borderRadius: 10,
                  padding: '9px 14px',
                  background: '#171b27',
                  color: '#f1f3fa',
                  cursor: 'pointer',
                }}
              >
                Reset local cache
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
