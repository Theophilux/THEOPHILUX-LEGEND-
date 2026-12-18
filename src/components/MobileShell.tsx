import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';

interface MobileShellProps {
  children: ReactNode;
  withBottomNavPadding?: boolean;
}

export function MobileShell({ children, withBottomNavPadding = false }: MobileShellProps) {
  return (
    <div className="relative min-h-dvh w-full bg-[#F6F6FA] dark:bg-[#0B0B12] text-[#111118] dark:text-[#F5F5FA] sm:py-4 sm:px-4 flex justify-center">
      {/* Subtle ambient glow on desktop so the 480px frame feels grounded */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden overflow-hidden sm:block"
      >
        <div className="absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#7C3AED]/12 blur-[120px]" />
        <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-[#EC4899]/10 blur-[120px]" />
      </div>

      <div
        className={`relative z-10 flex min-h-dvh sm:min-h-[calc(100dvh-2rem)] w-full max-w-[480px] flex-col bg-[#F6F6FA] dark:bg-[#0B0B12] sm:rounded-[28px] sm:border sm:border-black/8 dark:sm:border-white/10 sm:shadow-2xl overflow-x-hidden ${
          withBottomNavPadding ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))]' : ''
        }`}
      >
        {!isSupabaseConfigured && (
          <div className="mx-4 mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-500" aria-hidden="true" />
            <p className="leading-relaxed">
              Connect Supabase by pasting your Project URL and anon key in{' '}
              <code className="rounded bg-black/10 dark:bg-white/10 px-1 py-0.5 font-mono text-[11px]">
                src/lib/supabase.ts
              </code>
              .
            </p>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
