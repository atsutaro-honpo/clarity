import React from 'react';

export interface ModalErrorBoundaryProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

interface ModalErrorBoundaryState {
  hasError: boolean;
}

export class ModalErrorBoundary extends React.Component<
  ModalErrorBoundaryProps,
  ModalErrorBoundaryState
> {
  state: ModalErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ModalErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error(`Failed to render modal (${this.props.title}):`, error);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={`${this.props.title} 読み込みエラー`}
        onClick={this.props.onClose}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 65,
          background: 'rgba(2, 6, 23, 0.78)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: 'min(420px, 100%)',
            background: '#0f172a',
            border: '1px solid #ef4444',
            borderRadius: 12,
            padding: 20,
            color: '#f1f5f9',
            boxShadow: '0 20px 60px rgba(0, 0, 0, 0.65)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <strong style={{ fontSize: 16, color: '#fca5a5' }}>
            {this.props.title} の読み込みに失敗しました
          </strong>
          <p style={{ margin: 0, fontSize: 13.5, color: '#cbd5e1', lineHeight: 1.55 }}>
            ネットワーク接続またはアプリの更新により、必要なデータを読み込めませんでした。ページを再読込してもう一度お試しください。
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false })}
              style={{
                padding: '7px 14px',
                borderRadius: 8,
                border: '1px solid #34d399',
                background: '#059669',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              再試行
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '7px 14px',
                borderRadius: 8,
                border: '1px solid #38bdf8',
                background: '#0284c7',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              再読込
            </button>
            <button
              type="button"
              onClick={this.props.onClose}
              style={{
                padding: '7px 14px',
                borderRadius: 8,
                border: '1px solid #475569',
                background: '#1e293b',
                color: '#e2e8f0',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              閉じる
            </button>
          </div>
        </div>
      </div>
    );
  }
}
