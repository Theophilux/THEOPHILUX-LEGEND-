import { Check, Loader2, Search, ShieldCheck, Target, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ChallengeStatus, PersonSummary } from '../lib/types';
import { Avatar } from './Avatar';
import { GradientButton } from './GradientButton';

const DEADLINE_OPTIONS = [1, 3, 7] as const;

interface ChallengeFriendSheetProps {
  mode: 'dare' | 'verify';
  challenge: ChallengeStatus;
  onClose: () => void;
  onAssignChallenge: (params: {
    toUserId: string;
    challengeId: string;
    message?: string;
    dueDays: number;
  }) => Promise<void>;
  onRequestVerification: (params: {
    challengeId: string;
    verifierId: string;
    message?: string;
    dueDays: number;
  }) => Promise<void>;
}

export function ChallengeFriendSheet({
  mode,
  challenge,
  onClose,
  onAssignChallenge,
  onRequestVerification,
}: ChallengeFriendSheetProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [people, setPeople] = useState<PersonSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [dueDays, setDueDays] = useState<number>(3);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [{ data: followingRows, error: fErr }, { data: followerRows }] = await Promise.all([
          supabase.from('follows').select('following_id').eq('follower_id', user.id),
          mode === 'verify'
            ? supabase.from('follows').select('follower_id').eq('following_id', user.id)
            : Promise.resolve({ data: [] as Array<{ follower_id: string }> }),
        ]);

        if (fErr) throw fErr;

        const followingIds = (followingRows ?? []).map((r) => String(r.following_id));
        let candidateIds = followingIds;

        if (mode === 'verify') {
          const followerSet = new Set(
            (followerRows ?? []).map((r) => String((r as { follower_id: string }).follower_id))
          );
          candidateIds = followingIds.filter((id) => followerSet.has(id));
        }

        if (candidateIds.length === 0) {
          if (active) setPeople([]);
          return;
        }

        const { data: profilesData, error: pErr } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, county')
          .in('id', candidateIds);

        if (pErr) throw pErr;
        if (active) {
          setPeople((profilesData ?? []) as PersonSummary[]);
        }
      } catch {
        if (active) setPeople([]);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [mode, user]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        p.display_name.toLowerCase().includes(q) || p.username.toLowerCase().includes(q)
    );
  }, [people, searchText]);

  const handleSubmit = async () => {
    if (!selectedId || submitting) return;
    setSubmitting(true);
    setError(null);
    const chosen = people.find((p) => p.id === selectedId);
    try {
      if (mode === 'dare') {
        await onAssignChallenge({
          toUserId: selectedId,
          challengeId: challenge.id,
          message,
          dueDays,
        });
        showToast(
          `Dare sent to @${chosen?.username || 'friend'}! 🎯`,
          'success'
        );
      } else {
        await onRequestVerification({
          challengeId: challenge.id,
          verifierId: selectedId,
          message,
          dueDays,
        });
        showToast(
          `Verification request sent to @${chosen?.username || 'friend'}! Submit your proof in For me ✅`,
          'success'
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => !submitting && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'dare' ? 'Challenge a friend' : 'Ask a friend to verify'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[82dvh] w-full max-w-[460px] flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            {mode === 'dare' ? (
              <Target size={18} className="text-[#EC4899] shrink-0" />
            ) : (
              <ShieldCheck size={18} className="text-emerald-500 shrink-0" />
            )}
            <h2 className="font-display text-base font-bold truncate">
              {mode === 'dare' ? 'Challenge a friend 🎯' : 'Ask a friend to verify me ✅'}
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-4 pt-3 pb-2 space-y-3 border-b border-black/6 dark:border-white/8">
          <div className="rounded-2xl bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 py-2.5 space-y-0.5">
            <p className="text-xs font-bold text-[#F59E0B] tabular-nums">
              +{challenge.xp}+5 XP after proof approval
            </p>
            <p className="text-sm font-bold text-[#111118] dark:text-white truncate">
              {challenge.title}
            </p>
          </div>

          <input
            type="text"
            maxLength={140}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              mode === 'dare'
                ? 'Optional note (e.g. Bet you can’t pull this off 😅)'
                : 'Optional note (e.g. Check my proof once I send it!)'
            }
            className="w-full min-h-[44px] rounded-2xl border border-black/10 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 text-sm focus:border-[#EC4899] focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
              Deadline
            </span>
            <div className="flex items-center gap-1.5">
              {DEADLINE_OPTIONS.map((days) => {
                const active = dueDays === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setDueDays(days)}
                    className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-brand-gradient text-white shadow-sm'
                        : 'border border-black/10 dark:border-white/10 text-[#525266] dark:text-[#B4B4C7]'
                    }`}
                  >
                    {days} {days === 1 ? 'day' : 'days'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center rounded-full border border-black/10 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5">
            <Search size={15} className="shrink-0 text-[#76768C]" />
            <input
              type="search"
              placeholder={
                mode === 'verify'
                  ? 'Search mutual friends...'
                  : 'Search friends you follow...'
              }
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full min-h-[42px] bg-transparent px-2.5 text-sm focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
          {loading ? (
            <div className="space-y-2 pt-1">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-14 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center space-y-1.5 px-3">
              <p className="text-sm font-semibold text-[#525266] dark:text-[#B4B4C7]">
                {mode === 'verify'
                  ? 'You can ask people once you follow each other 💛'
                  : people.length === 0
                    ? 'Follow friends first to send them a dare!'
                    : 'No matching friends found.'}
              </p>
            </div>
          ) : (
            filtered.map((friend) => {
              const isSelected = selectedId === friend.id;
              return (
                <button
                  key={friend.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setSelectedId(friend.id);
                    if (error) setError(null);
                  }}
                  className={`flex min-h-[58px] w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#EC4899] bg-[#EC4899]/10'
                      : 'border-black/6 dark:border-white/8 hover:bg-black/[0.02] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <Avatar src={friend.avatar_url} name={friend.display_name} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{friend.display_name}</p>
                    <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                      @{friend.username}
                    </p>
                  </div>
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      isSelected
                        ? 'border-[#EC4899] bg-[#EC4899] text-white'
                        : 'border-black/15 dark:border-white/20'
                    }`}
                  >
                    {isSelected && <Check size={14} />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="border-t border-black/6 dark:border-white/8 px-4 py-3 pb-safe space-y-2">
          {error && (
            <p className="text-xs font-medium text-rose-500 text-center" role="alert">
              {error}
            </p>
          )}
          <GradientButton
            onClick={handleSubmit}
            loading={submitting}
            disabled={!selectedId || submitting}
          >
            {submitting ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 size={15} className="animate-spin" />
                <span>Sending...</span>
              </span>
            ) : mode === 'dare' ? (
              'Send dare 🎯'
            ) : (
              'Ask to verify ✅'
            )}
          </GradientButton>
        </div>
      </motion.div>
    </motion.div>
  );
}
