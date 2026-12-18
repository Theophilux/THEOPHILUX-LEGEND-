import { Check, ExternalLink, Loader2, Music2, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { useMusicStatus } from '../../hooks/useMusicStatus';
import { useToast } from '../../hooks/useToast';
import { MUSIC_TERMS_BULLETS, SOUNDSTRIPE_TERMS_URL } from '../../lib/musicTerms';

interface MusicTermsSheetProps {
  onAccepted?: () => void;
  onClose: () => void;
  readOnly?: boolean;
}

export function MusicTermsSheet({
  onAccepted,
  onClose,
  readOnly = false,
}: MusicTermsSheetProps) {
  const { acceptTerms, attribution } = useMusicStatus();
  const { showToast } = useToast();

  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleAccept = async () => {
    if (!agreed || submitting) return;
    setSubmitting(true);
    try {
      await acceptTerms();
      onAccepted?.();
    } catch {
      showToast('Could not save your Music Terms acceptance right now. Try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Music Terms"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-[440px] flex-col rounded-t-[32px] sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-[#111118] dark:text-[#F5F5FA] shadow-2xl overflow-hidden pb-safe"
      >
        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-sm">
              <Music2 size={17} />
            </div>
            <div>
              <h2 className="font-display text-base font-bold leading-tight">Music Terms</h2>
              <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                Quick rules before adding sounds
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close music terms"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-4 space-y-2.5">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#EC4899]">
              <ShieldCheck size={14} />
              <span>How music works on Theophilux Connect</span>
            </p>
            <ul className="space-y-2 text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              {MUSIC_TERMS_BULLETS.map((bullet) => (
                <li key={bullet} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#EC4899]" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>

          <a
            href={SOUNDSTRIPE_TERMS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center justify-between rounded-2xl border border-black/10 dark:border-white/12 px-4 text-xs font-semibold text-[#7C3AED] dark:text-[#EC4899] hover:bg-black/[0.02] dark:hover:bg-white/[0.04]"
          >
            <span>Read full Soundstripe Terms of Use</span>
            <ExternalLink size={14} />
          </a>

          {!readOnly && (
            <label className="flex min-h-[48px] items-start gap-3 rounded-2xl border border-black/10 dark:border-white/12 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#EC4899] cursor-pointer"
              />
              <span className="text-xs font-semibold leading-snug">
                I understand and agree to follow these music terms when adding sounds to my posts,
                reels, and stories.
              </span>
            </label>
          )}
        </div>

        <div className="border-t border-black/6 dark:border-white/8 px-5 py-4 space-y-2.5">
          {readOnly ? (
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-brand-gradient text-sm font-bold text-white shadow-brand-glow cursor-pointer"
            >
              Got it
            </button>
          ) : (
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex min-h-[48px] flex-1 items-center justify-center rounded-full border border-black/12 dark:border-white/15 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!agreed || submitting}
                onClick={handleAccept}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-full bg-brand-gradient px-4 text-sm font-bold text-white shadow-brand-glow disabled:opacity-45 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                    <Check size={16} />
                    <span>Agree &amp; Continue</span>
                  </>
                )}
              </button>
            </div>
          )}

          {attribution.showCredit && attribution.creditText && (
            <p className="text-center text-[11px] text-[#76768C] dark:text-[#9898B0]">
              {attribution.creditText}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
