import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Đã xảy ra lỗi không mong muốn.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error) {
        readable = `Lỗi dữ liệu${parsed.path ? ` (${parsed.path})` : ''}: ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#18241d] p-6">
          <div className="wood-panel max-w-md rounded-lg p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-[#21261e]">
              Suối Lặng tạm gián đoạn
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4f463a]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="primary-btn mt-5 rounded px-5 py-2.5 text-sm font-semibold"
            >
              Tải lại trò chơi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
