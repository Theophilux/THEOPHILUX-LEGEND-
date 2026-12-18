import { AlertTriangle, Mail, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { APP_VERSION, SUPPORT_EMAIL } from '../lib/config';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected error',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error captured in state for user recovery & reporting
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown';
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const mailBody = [
      `App Version: ${APP_VERSION}`,
      `Page: ${url}`,
      `Device: ${ua}`,
      `Error: ${this.state.errorMessage}`,
      '',
      'What I was doing before this happened:',
    ].join('\n');

    const mailHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
      `Problem Report · Theophilux Connect v${APP_VERSION}`
    )}&body=${encodeURIComponent(mailBody)}`;

    return (
      <div className="min-h-dvh w-full bg-[#0B0B12] text-[#F5F5FA] flex items-center justify-center p-5">
        <div className="w-full max-w-[380px] rounded-3xl border border-white/12 bg-[#15151F] p-6 text-center space-y-4 shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <AlertTriangle size={26} />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-extrabold">Something went wrong 😅</h1>
            <p className="text-xs leading-relaxed text-[#9898B0]">
              Tap to reload and get right back in. If it keeps happening, let us know.
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-brand-gradient px-5 text-sm font-bold text-white shadow-brand-glow cursor-pointer"
          >
            <RotateCcw size={16} />
            <span>Tap to reload</span>
          </button>

          <a
            href={mailHref}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/15 px-5 text-xs font-semibold text-[#B4B4C7] hover:bg-white/5"
          >
            <Mail size={15} />
            <span>Report a problem</span>
          </a>
        </div>
      </div>
    );
  }
}
