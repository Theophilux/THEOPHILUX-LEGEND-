import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { GemsChip } from '../components/GemsChip';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { useAuth } from '../hooks/useAuth';
import { useShopItems } from '../hooks/useWallet';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatTimeAgo } from '../lib/timeUtils';
import type { GemLedgerEntry, ShopItem } from '../lib/types';

const FALLBACK_ITEM_NAMES: Record<string, string> = {
  dating_boost: 'Dating Boost',
  see_likes: 'Secret Admirers',
  rewind: 'Dating Rewind',
  post_boost: 'Post Boost',
  story_extend: 'Story Extend',
  spotlight: 'Profile Spotlight',
  ring_gold: 'Gold Avatar Ring',
  ring_fire: 'Fire Avatar Ring',
  ring_neon: 'Neon Avatar Ring',
  ring_rainbow: 'Rainbow Avatar Ring',
  custom_title: 'Custom Title',
};

function formatLedgerReason(reason: string, items: ShopItem[]): { label: string; emoji: string } {
  if (reason === 'xp_earned') {
    return { label: 'Challenge XP', emoji: '🎯' };
  }
  if (reason === 'daily_reward') {
    return { label: 'Daily reward', emoji: '🎁' };
  }
  if (reason.startsWith('buy:')) {
    const itemId = reason.slice(4);
    const found = items.find((i) => i.id === itemId);
    const name = found?.name || FALLBACK_ITEM_NAMES[itemId] || itemId;
    return { label: `Bought ${name}`, emoji: found?.emoji || '🛍️' };
  }
  return { label: reason.replace(/_/g, ' '), emoji: '💎' };
}

export function GemHistory() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { items } = useShopItems();

  const [entries, setEntries] = useState<GemLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setEntries([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('gem_ledger')
        .select('amount, reason, created_at')
        .order('created_at', { ascending: false })
        .limit(100);

      if (fetchErr) throw fetchErr;
      setEntries(
        ((data ?? []) as Array<Record<string, unknown>>).map((row, idx) => ({
          id: `${row.created_at}-${idx}`,
          amount: Number(row.amount ?? 0) || 0,
          reason: String(row.reason ?? ''),
          created_at: String(row.created_at ?? new Date().toISOString()),
        }))
      );
    } catch {
      setError('Could not load your gem history right now.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-4 backdrop-blur-md">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="font-display text-base font-bold truncate">Gem History</h1>
          </div>

          <GemsChip />
        </header>

        <main className="flex-1 p-4 space-y-2.5">
          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-16 animate-pulse rounded-2xl bg-black/8 dark:bg-white/10"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={loadHistory}>
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw size={14} />
                  <span>Try again</span>
                </span>
              </GradientButton>
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
              <p className="text-3xl" aria-hidden="true">
                💎
              </p>
              <h2 className="font-display text-base font-bold">No gem activity yet</h2>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                Complete challenges with friends or claim your daily reward to earn gems!
              </p>
              <div className="pt-1 flex justify-center">
                <GradientButton fullWidth={false} onClick={() => navigate('/challenges')}>
                  Explore Challenges 🎯
                </GradientButton>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] divide-y divide-black/6 dark:divide-white/8">
              {entries.map((entry, idx) => {
                const info = formatLedgerReason(entry.reason, items);
                const isGain = entry.amount >= 0;
                return (
                  <div
                    key={entry.id || idx}
                    className="flex items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] text-lg"
                        aria-hidden="true"
                      >
                        {info.emoji}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#111118] dark:text-white">
                          {info.label}
                        </p>
                        <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                          {formatTimeAgo(entry.created_at)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 font-display text-sm font-extrabold tabular-nums ${
                        isGain
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-500'
                      }`}
                    >
                      {isGain ? `+${entry.amount}` : entry.amount} 💎
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
      <BottomNav />
    </MobileShell>
  );
}
