import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { StoryPollResults } from '../../lib/types';

interface PollStickerProps {
  storyId: string;
  question: string;
  optionA: string;
  optionB: string;
  isOwner: boolean;
  onInteractStart?: () => void;
  onInteractEnd?: () => void;
}

export function PollSticker({
  storyId,
  question,
  optionA,
  optionB,
  isOwner,
  onInteractStart,
  onInteractEnd,
}: PollStickerProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [results, setResults] = useState<StoryPollResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState(false);

  const loadResults = useCallback(async () => {
    if (!isSupabaseConfigured || !storyId) {
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.rpc('story_poll_results', { sid: storyId });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (row) {
        setResults({
          a_count: Number(row.a_count ?? 0),
          b_count: Number(row.b_count ?? 0),
          my_choice: row.my_choice === 'a' || row.my_choice === 'b' ? row.my_choice : null,
        });
      }
    } catch {
      // Quiet fallback so poll still displays
    } finally {
      setLoading(false);
    }
  }, [storyId]);

  useEffect(() => {
    setLoading(true);
    setResults(null);
    loadResults();
  }, [loadResults]);

  const handleVote = async (choice: 'a' | 'b') => {
    if (!user || !isSupabaseConfigured || voting || isOwner || results?.my_choice) return;
    onInteractStart?.();
    setVoting(true);

    const prev = results;
    setResults({
      a_count: (prev?.a_count ?? 0) + (choice === 'a' ? 1 : 0),
      b_count: (prev?.b_count ?? 0) + (choice === 'b' ? 1 : 0),
      my_choice: choice,
    });

    try {
      const { error } = await supabase.from('story_poll_votes').insert({
        story_id: storyId,
        voter_id: user.id,
        choice,
      });
      if (error && !String(error.message).toLowerCase().includes('duplicate')) {
        throw error;
      }
      await loadResults();
    } catch {
      setResults(prev);
      showToast('Could not submit your vote right now.', 'error');
    } finally {
      setVoting(false);
      window.setTimeout(() => onInteractEnd?.(), 350);
    }
  };

  const totalVotes = (results?.a_count ?? 0) + (results?.b_count ?? 0);
  const pctA = totalVotes > 0 ? Math.round(((results?.a_count ?? 0) / totalVotes) * 100) : 0;
  const pctB = totalVotes > 0 ? 100 - pctA : 0;
  const showResults = isOwner || Boolean(results?.my_choice);

  return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        onInteractStart?.();
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        onInteractEnd?.();
      }}
      onClick={(e) => e.stopPropagation()}
      className="mx-auto w-full max-w-[300px] overflow-hidden rounded-2xl border border-white/20 bg-white/95 text-[#111118] shadow-2xl backdrop-blur-md"
    >
      <div className="bg-brand-gradient px-4 py-2.5 text-center">
        <p className="font-display text-sm font-bold leading-snug text-white">{question}</p>
      </div>

      <div className="space-y-2 p-3">
        {(
          [
            { key: 'a', label: optionA, pct: pctA, count: results?.a_count ?? 0 },
            { key: 'b', label: optionB, pct: pctB, count: results?.b_count ?? 0 },
          ] as const
        ).map((opt) => {
          const isMyChoice = results?.my_choice === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              disabled={loading || voting || showResults}
              onClick={() => handleVote(opt.key)}
              className={`relative flex min-h-[44px] w-full items-center justify-between overflow-hidden rounded-xl border px-3.5 py-2 text-left text-sm font-semibold transition-all ${
                showResults
                  ? isMyChoice
                    ? 'border-[#EC4899] bg-[#EC4899]/8'
                    : 'border-black/10 bg-black/[0.03]'
                  : 'border-black/10 bg-[#F6F6FA] hover:border-[#EC4899] active:scale-[0.98] cursor-pointer'
              }`}
            >
              {showResults && (
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${opt.pct}%` }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className={`absolute inset-y-0 left-0 ${
                    isMyChoice
                      ? 'bg-gradient-to-r from-[#7C3AED]/25 to-[#EC4899]/25'
                      : 'bg-black/10'
                  }`}
                />
              )}

              <span className="relative z-10 flex min-w-0 items-center gap-1.5 pr-2">
                {isMyChoice && (
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#EC4899] text-white">
                    <Check size={10} strokeWidth={3} />
                  </span>
                )}
                <span className="truncate">{opt.label}</span>
              </span>

              {showResults && (
                <span className="relative z-10 shrink-0 text-xs font-extrabold tabular-nums text-[#525266]">
                  {opt.pct}%
                  {isOwner && (
                    <span className="ml-1 font-medium text-[#76768C]">({opt.count})</span>
                  )}
                </span>
              )}
            </button>
          );
        })}

        {showResults && (
          <p className="pt-0.5 text-center text-[11px] font-medium text-[#76768C] tabular-nums">
            {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
          </p>
        )}
      </div>
    </div>
  );
}
