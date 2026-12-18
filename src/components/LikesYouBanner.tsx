import { Heart, Loader2, Sparkles, Star, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  calculateDiscountedPrice,
  formatPerkCountdown,
  useShopItems,
  useWallet,
} from '../hooks/useWallet';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatTimeAgo } from '../lib/timeUtils';
import type { DatingCandidate, DatingLikeMeItem } from '../lib/types';

interface LikesYouBannerProps {
  onMatched?: (candidate: DatingCandidate, convo: string | null) => void;
  onListUpdated?: () => void;
}

export function LikesYouBanner({ onMatched, onListUpdated }: LikesYouBannerProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { wallet } = useWallet();
  const { items } = useShopItems();

  const [likesCount, setLikesCount] = useState<number>(0);
  const [admirers, setAdmirers] = useState<DatingLikeMeItem[]>([]);
  const [locked, setLocked] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [expanded, setExpanded] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const seeLikesStatus = formatPerkCountdown(wallet?.see_likes_until);
  const isWalletUnlocked = seeLikesStatus.active;

  const seeLikesItem = items.find((i) => i.id === 'see_likes');
  const unlockPrice = calculateDiscountedPrice(
    seeLikesItem?.price ?? 200,
    wallet?.discount_pct ?? 0
  );

  const loadLikesData = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const countRes = await supabase.rpc('dating_likes_count');
      if (!countRes.error && countRes.data !== null && countRes.data !== undefined) {
        const rawCount = Array.isArray(countRes.data)
          ? Number(countRes.data[0] ?? 0)
          : Number(countRes.data ?? 0);
        setLikesCount(Math.max(0, rawCount || 0));
      }

      if (isWalletUnlocked) {
        const { data: likesData, error: likesErr } = await supabase.rpc('dating_likes_me');
        if (likesErr) {
          const msg = String(likesErr.message ?? '').toLowerCase();
          if (msg.includes('locked')) {
            setLocked(true);
            setAdmirers([]);
          }
        } else {
          setLocked(false);
          const list = ((likesData ?? []) as Array<Record<string, unknown>>).map((r) => ({
            user_id: String(r.user_id ?? ''),
            username: String(r.username ?? 'member'),
            display_name: String(r.display_name ?? r.username ?? 'Member'),
            age_years: Math.max(18, Number(r.age_years ?? 18) || 18),
            county: r.county ? String(r.county) : null,
            photo: r.photo ? String(r.photo) : null,
            super_like: Boolean(r.super_like),
            liked_at: String(r.liked_at ?? new Date().toISOString()),
          }));
          setAdmirers(list);
          setLikesCount(list.length);
        }
      } else {
        setLocked(true);
        setAdmirers([]);
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, [isWalletUnlocked, user]);

  useEffect(() => {
    void loadLikesData();
  }, [loadLikesData]);

  const handleRespond = async (item: DatingLikeMeItem, act: 'like' | 'pass') => {
    if (!isSupabaseConfigured || busyId) return;
    setBusyId(item.user_id);

    try {
      const { data, error: swipeErr } = await supabase.rpc('dating_swipe', {
        target: item.user_id,
        act,
      });
      if (swipeErr) throw swipeErr;

      setAdmirers((prev) => prev.filter((a) => a.user_id !== item.user_id));
      setLikesCount((c) => Math.max(0, c - 1));
      onListUpdated?.();

      const row = Array.isArray(data) ? data[0] : data;
      if (act === 'like' && Boolean(row?.matched)) {
        const candidate: DatingCandidate = {
          user_id: item.user_id,
          username: item.username,
          display_name: item.display_name,
          age_years: item.age_years,
          county: item.county,
          headline: null,
          about: null,
          interests: [],
          photos: item.photo ? [item.photo] : [],
          intent: null,
          avatar_url: item.photo,
          super_liked_me: item.super_like,
        };
        onMatched?.(candidate, row?.convo ? String(row.convo) : null);
      } else if (act === 'pass') {
        showToast('Passed', 'info');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not update right now.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  if (loading && likesCount === 0 && !isWalletUnlocked) {
    return null;
  }

  // Locked view: NEVER show real photos; use blurred placeholder gradients only
  if (locked || !isWalletUnlocked) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#EC4899]/30 bg-gradient-to-r from-[#7C3AED]/10 via-[#EC4899]/10 to-[#F59E0B]/10 p-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex -space-x-2.5 shrink-0" aria-hidden="true">
            <span className="h-9 w-9 rounded-full border-2 border-white dark:border-[#15151F] bg-gradient-to-br from-[#EC4899] to-[#7C3AED] blur-[2px] opacity-85" />
            <span className="h-9 w-9 rounded-full border-2 border-white dark:border-[#15151F] bg-gradient-to-br from-[#F59E0B] to-[#EC4899] blur-[2px] opacity-85" />
            <span className="h-9 w-9 rounded-full border-2 border-white dark:border-[#15151F] bg-gradient-to-br from-[#7C3AED] to-[#3B82F6] blur-[2px] opacity-85" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-[#111118] dark:text-white tabular-nums">
              {likesCount > 0
                ? `${likesCount} ${likesCount === 1 ? 'person liked' : 'people liked'} you`
                : 'Secret Admirers'}
            </p>
            <p className="truncate text-[11px] text-[#525266] dark:text-[#B4B4C7]">
              See everyone who likes your profile
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/shop?tab=dating&item=see_likes')}
          className="min-h-[38px] shrink-0 rounded-full bg-brand-gradient px-3.5 text-[11px] font-extrabold text-white shadow-sm hover:opacity-95 cursor-pointer tabular-nums"
        >
          See who liked you · {unlockPrice} 💎
        </button>
      </div>
    );
  }

  // Unlocked view
  return (
    <div className="rounded-2xl border border-[#EC4899]/35 bg-white dark:bg-[#15151F] p-3 space-y-3">
      <button
        type="button"
        onClick={() => setExpanded((p) => !p)}
        className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EC4899]/15 text-[#EC4899]">
            <Sparkles size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#111118] dark:text-white tabular-nums">
              {admirers.length} {admirers.length === 1 ? 'person likes' : 'people like'} you 👀
            </p>
            <p className="text-[11px] text-[#EC4899] font-semibold tabular-nums">
              Secret Admirers active · {seeLikesStatus.label}
            </p>
          </div>
        </div>
        <span className="text-xs font-bold text-[#7C3AED] dark:text-[#EC4899] shrink-0">
          {expanded ? 'Hide' : admirers.length > 0 ? 'View all' : 'Empty'}
        </span>
      </button>

      {expanded && (
        admirers.length === 0 ? (
          <p className="py-3 text-center text-xs text-[#76768C] dark:text-[#9898B0]">
            You&apos;ve answered everyone who liked you! Keep swiping 💜
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
            {admirers.map((item) => {
              const isBusy = busyId === item.user_id;
              return (
                <div
                  key={item.user_id}
                  className="flex items-center justify-between gap-2.5 rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-brand-gradient">
                      {item.photo ? (
                        <img
                          src={item.photo}
                          alt={item.display_name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-sm font-bold text-white">
                          {item.display_name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      {item.super_like && (
                        <span
                          title="Super liked you"
                          className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#F59E0B] text-white"
                        >
                          <Star size={9} className="fill-white" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#111118] dark:text-white">
                        {item.display_name}, {item.age_years}
                      </p>
                      <p className="truncate text-[11px] text-[#76768C] dark:text-[#9898B0]">
                        {item.county ? `${item.county} · ` : ''}
                        {formatTimeAgo(item.liked_at)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRespond(item, 'pass')}
                      aria-label={`Pass ${item.display_name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-rose-500/35 bg-white dark:bg-[#15151F] text-rose-500 cursor-pointer disabled:opacity-45"
                    >
                      <X size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRespond(item, 'like')}
                      aria-label={`Like back ${item.display_name}`}
                      className="flex h-9 items-center gap-1 rounded-full bg-brand-gradient px-3 text-[11px] font-extrabold text-white shadow-sm cursor-pointer disabled:opacity-45"
                    >
                      {isBusy ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <>
                          <Heart size={13} className="fill-white" />
                          <span>Like</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
