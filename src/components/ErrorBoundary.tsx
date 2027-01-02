import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught app error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center studymate-canvas p-6">
          <div className="max-w-md w-full rounded-3xl studymate-glass p-6 space-y-4 text-center">
            <h1 className="text-lg font-bold text-slate-900 dark:text-[#FAF5F2]">
              Something went wrong
            </h1>
            <p className="text-sm text-slate-600 dark:text-[#C5B3B8] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-9 px-5 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer"
            >
              Reload StudyMate AI
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
