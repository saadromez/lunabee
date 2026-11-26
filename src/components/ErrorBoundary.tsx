import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, ArrowLeft, Copy, Check } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  copied: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    copied: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null, copied: false };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an unhandled render error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleCopy = () => {
    const text = `${this.state.error?.toString()}\n\nComponent Stack:\n${this.state.errorInfo?.componentStack || 'N/A'}`;
    navigator.clipboard.writeText(text).catch(() => {});
    this.setState({ copied: true });
    setTimeout(() => this.setState({ copied: false }), 2000);
  };

  private handleReload = () => {
    window.location.reload();
  };

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-full h-full flex flex-col items-center justify-center p-6 bg-slate-50 text-slate-800">
          <div className="max-w-md w-full bg-white rounded-3xl p-6 shadow-xl border border-rose-100 flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mb-4">
              <AlertTriangle size={32} />
            </div>
            <h2 className="text-xl font-black text-slate-900 mb-1">
              {this.props.fallbackTitle || 'Something went wrong'}
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              The view encountered an unexpected error during display.
            </p>

            <div className="w-full bg-slate-900 text-slate-100 rounded-xl p-3 text-left font-mono text-[11px] overflow-auto max-h-36 mb-4 select-all">
              {this.state.error?.message || 'Unknown render error'}
            </div>

            <div className="flex flex-col gap-2 w-full">
              {this.props.onReset && (
                <button
                  onClick={this.handleReset}
                  className="w-full py-2.5 px-4 rounded-xl font-bold bg-[#ED4C7B] text-white hover:bg-[#d63d69] transition-all flex items-center justify-center gap-2 text-xs"
                >
                  <ArrowLeft size={14} /> Back to Dashboard
                </button>
              )}
              <div className="flex gap-2 w-full">
                <button
                  onClick={this.handleReload}
                  className="flex-1 py-2.5 px-4 rounded-xl font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all flex items-center justify-center gap-1.5 text-xs"
                >
                  <RefreshCw size={13} /> Reload App
                </button>
                <button
                  onClick={this.handleCopy}
                  className="flex-1 py-2.5 px-4 rounded-xl font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all flex items-center justify-center gap-1.5 text-xs"
                >
                  {this.state.copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                  {this.state.copied ? 'Copied' : 'Copy Trace'}
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
