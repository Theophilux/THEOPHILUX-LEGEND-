import { Loader2, Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { ReviewCard } from '../../components/ReviewCard';
import { useToast } from '../../hooks/useToast';
import { formatTimeAgo } from '../../lib/timeUtils';
import type { AssignmentItem } from '../../lib/types';

const MAX_REVIEW_REASON = 200;

interface SentProps {
  toReview: AssignmentItem[];
  otherSent: AssignmentItem[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onApprove: (params: {
    assignment: AssignmentItem;
    ok: boolean;
    review?: string;
  }) => Promise<{ earnedXp: number }>;
  onBrowseExplore: () => void;
}

function getSentStatusChip(item: AssignmentItem): { label: string; className: string } {
  switch (item.status) {
    case 'pending':
      return {
        label: 'Waiting ⏳',
        className: 'bg-amber-500/12 text-amber-600 dark:text-amber-300',
      };
    case 'accepted':
      if (item.review_note) {
        return {
          label: 'Redo requested 🔁',
          className: 'bg-rose-500/12 text-rose-500 dark:text-rose-300',
        };
      }
      return {
        label: 'Accepted 👍',
        className: 'bg-sky-500/12 text-sky-600 dark:text-sky-300',
      };
    case 'submitted':
      return {
        label: 'Needs review 🔍',
        className: 'bg-[#EC4899]/15 text-[#EC4899]',
      };
    case 'completed':
      return {
        label: 'Approved ✅',
        className: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
      };
    case 'rejected':
      return {
        label: 'Closed ❌',
        className: 'bg-black/8 dark:bg-white/10 text-[#76768C] dark:text-[#9898B0]',
      };
    case 'declined':
      return {
        label: 'Declined',
        className: 'bg-black/8 dark:bg-white/10 text-[#76768C] dark:text-[#9898B0]',
      };
    default:
      return {
        label: item.status,
        className: 'bg-black/8 dark:bg-white/10 text-[#76768C]',
      };
  }
}

export function Sent({
  toReview,
  otherSent,
  loading,
  error,
  onRefresh,
  onApprove,
  onBrowseExplore,
}: SentProps) {
  const { showToast } = useToast();
  const [redoTarget, setRedoTarget] = useState<AssignmentItem | null>(null);
  const [redoReason, setRedoReason] = useState('');
  const [submittingRedo, setSubmittingRedo] = useState(false);
  const [redoError, setRedoError] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const handleConfirmRedo = async () => {
    if (!redoTarget || submittingRedo) return;
    setSubmittingRedo(true);
    setRedoError(null);
    try {
      await onApprove({
        assignment: redoTarget,
        ok: false,
        review: redoReason.trim() || undefined,
      });
      const doerName = redoTarget.to_name || `@${redoTarget.to_username}`;
      showToast(`Sent redo request to ${doerName} 🔁`, 'info');
      setRedoTarget(null);
      setRedoReason('');
    } catch (err) {
      setRedoError(err instanceof Error ? err.message : 'Could not send redo request.');
    } finally {
      setSubmittingRedo(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3 animate-pulse">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="h-36 rounded-2xl bg-black/8 dark:bg-white/10" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
        <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
        <GradientButton variant="secondary" fullWidth={false} onClick={onRefresh}>
          Try again
        </GradientButton>
      </div>
    );
  }

  if (toReview.length === 0 && otherSent.length === 0) {
    return (
      <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
          <Send size={22} />
        </div>
        <p className="font-display text-base font-bold text-[#111118] dark:text-white">
          No sent dares yet 🎯
        </p>
        <p className="text-xs text-[#76768C] dark:text-[#9898B0] leading-relaxed">
          Challenge a friend from Explore and approve their proof to earn +5 bonus XP!
        </p>
        <div className="pt-1 flex justify-center">
          <GradientButton fullWidth={false} onClick={onBrowseExplore}>
            Explore challenges
          </GradientButton>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* To Review Section */}
      {toReview.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="font-display text-sm font-extrabold text-[#111118] dark:text-white">
              To review 🔍
            </h3>
            <span className="text-xs font-bold text-[#EC4899] tabular-nums">
              {toReview.length} waiting
            </span>
          </div>

          <div className="space-y-3">
            {toReview.map((item) => (
              <ReviewCard
                key={item.id}
                assignment={item}
                onApprove={onApprove}
                onOpenRedoModal={(target) => {
                  setRedoTarget(target);
                  setRedoReason('');
                  setRedoError(null);
                }}
                onViewPhoto={(url) => setLightboxUrl(url)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Other Sent Dares */}
      {otherSent.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="px-0.5 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
            Sent dares
          </h3>

          <div className="space-y-2.5">
            {otherSent.map((item) => {
              const doerName = item.to_name || `@${item.to_username}`;
              const chip = getSentStatusChip(item);
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar src={item.to_avatar} name={doerName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#111118] dark:text-white">
                          {doerName}{' '}
                          <span className="font-normal text-[#76768C] dark:text-[#9898B0]">
                            @{item.to_username}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                          {formatTimeAgo(item.created_at)} ago · +{item.xp}+5 XP
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${chip.className}`}
                    >
                      {chip.label}
                    </span>
                  </div>

                  {item.self_requested && (
                    <p className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                      {doerName} asked you to verify them
                    </p>
                  )}

                  <p className="font-display text-sm font-bold text-[#111118] dark:text-[#F5F5FA] leading-snug">
                    {item.title}
                  </p>

                  {item.review_note && item.status === 'accepted' && (
                    <p className="text-xs text-rose-500 dark:text-rose-300">
                      Note sent: &ldquo;{item.review_note}&rdquo;
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Not yet / Redo Reason Sheet */}
      <AnimatePresence>
        {redoTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !submittingRedo && setRedoTarget(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Ask friend to redo dare"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0.9 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 pb-safe shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#111118] dark:text-white">
                  Ask {redoTarget.to_name || `@${redoTarget.to_username}`} to redo
                </h3>
                <button
                  type="button"
                  disabled={submittingRedo}
                  onClick={() => setRedoTarget(null)}
                  aria-label="Close"
                  className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="redo-reason" className="font-semibold">
                    Short reason (optional)
                  </label>
                  <span className="text-[#76768C] tabular-nums">
                    {redoReason.length} / {MAX_REVIEW_REASON}
                  </span>
                </div>
                <textarea
                  id="redo-reason"
                  rows={3}
                  maxLength={MAX_REVIEW_REASON}
                  disabled={submittingRedo}
                  value={redoReason}
                  onChange={(e) => setRedoReason(e.target.value)}
                  placeholder="e.g. Photo is blurry, snap a clearer one!"
                  className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 py-2.5 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
                />
              </div>

              {redoError && (
                <p className="text-xs font-medium text-rose-500" role="alert">
                  {redoError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <GradientButton
                  variant="secondary"
                  disabled={submittingRedo}
                  onClick={() => setRedoTarget(null)}
                >
                  Cancel
                </GradientButton>
                <GradientButton
                  disabled={submittingRedo}
                  onClick={handleConfirmRedo}
                >
                  {submittingRedo ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 size={14} className="animate-spin" />
                      <span>Sending...</span>
                    </span>
                  ) : (
                    'Send redo 🔁'
                  )}
                </GradientButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Enlarged Proof Lightbox */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Proof photo preview"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close photo"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X size={20} />
          </button>
          <img
            src={lightboxUrl}
            alt="Proof preview"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
