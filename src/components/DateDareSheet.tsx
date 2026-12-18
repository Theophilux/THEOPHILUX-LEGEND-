import { Dices, Flame, Loader2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { mapAssignOrVerifyError, notifyAssignmentsRefresh } from '../hooks/useAssignments';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ChallengeStatus } from '../lib/types';

interface DateDareSheetProps {
  matchOtherId: string;
  matchName: string;
  onSendChatText: (text: string) => Promise<void>;
  onClose: () => void;
}

export function DateDareSheet({
  matchOtherId,
  matchName,
  onSendChatText,
  onClose,
}: DateDareSheetProps) {
  const { showToast } = useToast();
  const [dares, setDares] = useState<ChallengeStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: fetchErr } = await supabase
          .from('challenges_status')
          .select('id, title, description, category, difficulty, xp, adult_only, completed, completions_count');
        if (fetchErr) throw fetchErr;

        const list = ((data ?? []) as ChallengeStatus[]).filter(
          (c) => c.category?.trim().toLowerCase() === 'dating'
        );
        if (active) setDares(list);
      } catch {
        if (active) setError('Could not load Date Dares right now.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleAssignDare = async (dare: ChallengeStatus) => {
    if (assigningId || !isSupabaseConfigured) return;
    setAssigningId(dare.id);

    try {
      const { error: rpcErr } = await supabase.rpc('assign_challenge', {
        to_id: matchOtherId,
        cid: dare.id,
        msg: `💘 Date dare from a match!`,
        due_days: 3,
      });
      if (rpcErr) throw rpcErr;

      await onSendChatText(`💘 Date dare: ${dare.title}`);
      notifyAssignmentsRefresh();
      showToast(`Date dare sent to ${matchName}! 🎲`, 'success');
      onClose();
    } catch (err) {
      showToast(mapAssignOrVerifyError(err), 'error');
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Send a Date Dare"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[72dvh] w-full max-w-[460px] flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="border-b border-black/6 dark:border-white/8 px-4 py-3 space-y-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Dices size={18} className="text-[#EC4899]" />
              <h2 className="font-display text-base font-bold">Send a Date Dare</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close date dares"
              className="flex h-11 w-11 -mr-2 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
          <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
            They submit proof, and both of you earn XP once you approve 💜
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8"
                />
              ))}
            </div>
          ) : error ? (
            <p className="py-10 text-center text-sm text-rose-500">{error}</p>
          ) : dares.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
              No Dating dares available right now.
            </p>
          ) : (
            dares.map((dare) => (
              <button
                key={dare.id}
                type="button"
                disabled={Boolean(assigningId)}
                onClick={() => handleAssignDare(dare)}
                className="flex min-h-[72px] w-full items-center justify-between gap-3 rounded-2xl border border-black/8 dark:border-white/10 p-3.5 text-left hover:border-[#EC4899]/60 cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#F59E0B] font-bold tabular-nums">
                    <span className="inline-flex items-center gap-0.5">
                      <Flame size={12} className="fill-[#F59E0B]" />
                      +{dare.xp}+5 XP after approval
                    </span>
                    <span>·</span>
                    <span>3 day deadline</span>
                  </div>
                  <p className="font-display text-sm font-bold">{dare.title}</p>
                  {dare.description && (
                    <p className="text-xs text-[#525266] dark:text-[#B4B4C7] line-clamp-2">
                      {dare.description}
                    </p>
                  )}
                </div>

                {assigningId === dare.id ? (
                  <Loader2 size={18} className="animate-spin text-[#EC4899] shrink-0" />
                ) : (
                  <span className="rounded-full bg-brand-gradient px-3.5 py-2 text-xs font-semibold text-white shrink-0">
                    Dare
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
