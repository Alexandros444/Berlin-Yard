import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        readable = `Dispatch error (${parsed.operationType || 'read'}): ${parsed.error}`;
      }
    } catch {
      // Plain string error
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen parchment-surface flex items-center justify-center p-6">
          <div className="max-w-md w-full oil-lamp-card rounded-xl p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-amber-100 text-[#92400E] border border-[#C9B282] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold font-display text-[#231B14]">
                  Telegraph Interrupted
                </h2>
                <p className="text-xs text-[#6B5434]">Your ledger and room state remain saved.</p>
              </div>
            </div>
            <p className="text-sm text-[#3E2F20] bg-[#EFE3C6] border border-[#C9B282] rounded-lg p-3 mb-5 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#231B14] text-[#FDE68A] text-sm font-semibold hover:bg-[#35291E] transition-colors flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reconnect & Continue</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
