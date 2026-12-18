import { Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  APP_VERSION,
  CHANGELOG,
  LAST_SEEN_VERSION_KEY,
  WELCOME_TOUR_PENDING_KEY,
} from '../lib/config';
import { GradientButton } from './GradientButton';

export function WhatsNewModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const tourPending = window.localStorage.getItem(WELCOME_TOUR_PENDING_KEY) === '1';
      if (tourPending) return;
      const lastSeen = window.localStorage.getItem(LAST_SEEN_VERSION_KEY);
      if (lastSeen && lastSeen !== APP_VERSION) {
        setOpen(true);
      } else if (!lastSeen) {
        window.localStorage.setItem(LAST_SEEN_VERSION_KEY, APP_VERSION);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  if (!open) return null;

  const latest = CHANGELOG[0];
  if (!latest) return null;

  const dismiss = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(LAST_SEEN_VERSION_KEY, APP_VERSION);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="What's new"
      onClick={dismiss}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[390px] rounded-3xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
              <Sparkles size={18} />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#EC4899]">
                What&apos;s new · v{latest.version}
              </p>
              <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
                {latest.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close what's new"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <ul className="space-y-2 text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
          {latest.highlights.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#EC4899]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <GradientButton onClick={dismiss}>Got it!</GradientButton>
      </div>
    </div>
  );
}
