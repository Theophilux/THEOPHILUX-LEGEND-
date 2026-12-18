import { Heart, Loader2, RefreshCw, RotateCcw, SlidersHorizontal, Star, X, Zap } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BuySheet } from '../../components/BuySheet';
import { GradientButton } from '../../components/GradientButton';
import { LikesYouBanner } from '../../components/LikesYouBanner';
import { MatchModal } from '../../components/MatchModal';
import { SwipeCard } from '../../components/SwipeCard';
import { useAuth } from '../../hooks/useAuth';
import { useDatingDiscover } from '../../hooks/useDating';
import { useToast } from '../../hooks/useToast';
import {
  formatPerkCountdown,
  useShopItems,
  useWallet,
} from '../../hooks/useWallet';
import { DATING_REPORT_REASONS } from '../../lib/datingConstants';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { DatingCandidate, ShopItem } from '../../lib/types';

interface DiscoverProps {
  isPaused: boolean;
  onEditPreferences: () => void;
  onNeedSetup: () => void;
  onMatchCreated: () => void;
}

export function Discover({
  isPaused,
  onEditPreferences,
  onNeedSetup,
  onMatchCreated,
}: DiscoverProps) {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const {
    cards,
    loading,
    loadingMore,
    dailyLimitReached,
    error,
    reload,
    loadMore,
    removeTopCard,
    rewindLastSwipe,
    swipe,
  } = useDatingDiscover(true);

  const { wallet, buyItem, equipRing, setCustomTitle } = useWallet();
  const { items: shopItems } = useShopItems();

  const [matchState, setMatchState] = useState<{
    candidate: DatingCandidate;
    convo: string | null;
  } | null>(null);

  const [reportTarget, setReportTarget] = useState<DatingCandidate | null>(null);
  const [reportReason, setReportReason] = useState<string>(DATING_REPORT_REASONS[0]);
  const [reportBusy, setReportBusy] = useState(false);
  const [rewinding, setRewinding] = useState(false);
  const [buyRewindItem, setBuyRewindItem] = useState<ShopItem | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!wallet?.dating_boost_until) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [wallet?.dating_boost_until]);

  const datingBoostStatus = formatPerkCountdown(wallet?.dating_boost_until, nowMs);

  // Auto-prefetch next batch when 3 or fewer cards remain
  useEffect(() => {
    if (!loading && !loadingMore && !dailyLimitReached && cards.length > 0 && cards.length <= 3) {
      void loadMore();
    }
  }, [cards.length, dailyLimitReached, loadMore, loading, loadingMore]);

  useEffect(() => {
    if (error === 'ADULT_ONLY') {
      navigate('/home', { replace: true });
    } else if (error === 'NO_PROFILE') {
      onNeedSetup();
    }
  }, [error, navigate, onNeedSetup]);

  const topCard = cards[0] ?? null;

  const handleSwipe = async (candidate: DatingCandidate, act: 'like' | 'pass' | 'super') => {
    try {
      const res = await swipe(candidate.user_id, act);
      if (res.matched) {
        onMatchCreated();
        setMatchState({ candidate, convo: res.convo });
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not save swipe right now.',
        'info'
      );
    }
  };

  const handleBlock = async (candidate: DatingCandidate) => {
    if (!user || !isSupabaseConfigured) return;
    removeTopCard(candidate.user_id);
    try {
      const { error: blockErr } = await supabase.from('blocks').insert({
        blocker_id: user.id,
        blocked_id: candidate.user_id,
      });
      if (blockErr && !String(blockErr.message).toLowerCase().includes('duplicate')) {
        throw blockErr;
      }
      showToast(`Blocked @${candidate.username}`, 'info');
    } catch {
      showToast('Could not block user right now.', 'error');
    }
  };

  const handleSubmitReport = async () => {
    if (!user || !reportTarget || !isSupabaseConfigured || reportBusy) return;
    setReportBusy(true);
    try {
      const { error: repErr } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: reportTarget.user_id,
        reason: reportReason,
      });
      if (repErr) throw repErr;

      removeTopCard(reportTarget.user_id);
      setReportTarget(null);
      showToast('Report submitted. Thank you for keeping Dating safe.', 'success');
    } catch {
      showToast('Could not submit report right now.', 'error');
    } finally {
      setReportBusy(false);
    }
  };

  const handleRewind = async () => {
    if (rewinding) return;
    setRewinding(true);
    try {
      await rewindLastSwipe();
      showToast('Rewound your last swipe ⏪', 'success');
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'NO_TOKEN') {
        const rewindShopItem = shopItems.find((i) => i.id === 'rewind') ?? {
          id: 'rewind',
          name: 'Dating Rewind',
          description: 'Undo your last swipe and bring that profile right back.',
          emoji: '⏪',
          price: 40,
          kind: 'consumable',
          adult_only: true,
          min_level: 1,
          sort: 3,
        };
        setBuyRewindItem(rewindShopItem);
      } else if (code === 'NOTHING_TO_REWIND') {
        showToast('Nothing to rewind yet — swipe someone first!', 'info');
      } else if (code === 'ADULT_ONLY') {
        navigate('/home', { replace: true });
      } else {
        showToast('Could not rewind right now.', 'error');
      }
    } finally {
      setRewinding(false);
    }
  };

  const visibleStack = cards.slice(0, 2);

  return (
    <div className="flex flex-1 flex-col px-4 pt-3 pb-5 space-y-3">
      {/* Dating Perks Bar: Boost status / Boost me + LikesYouBanner */}
      <div className="flex items-center justify-between gap-2">
        {datingBoostStatus.active ? (
          <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#EC4899] px-3 text-[11px] font-extrabold text-white shadow-brand-glow tabular-nums">
            <Zap size={12} className="fill-white" />
            <span>⚡ Boosted for {datingBoostStatus.shortTimer}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/shop?tab=dating&item=dating_boost')}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#EC4899]/35 bg-[#EC4899]/10 px-3 text-[11px] font-extrabold text-[#EC4899] hover:bg-[#EC4899]/15 cursor-pointer"
          >
            <Zap size={12} />
            <span>⚡ Boost me</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleRewind}
          disabled={rewinding}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#F59E0B]/45 bg-[#F59E0B]/12 px-3 text-[11px] font-extrabold text-[#D97706] dark:text-[#FBBF24] hover:bg-[#F59E0B]/20 cursor-pointer tabular-nums"
        >
          {rewinding ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <RotateCcw size={12} />
          )}
          <span>
            ⏪ Rewind{(wallet?.rewind_tokens ?? 0) > 0 ? ` (${wallet?.rewind_tokens})` : ''}
          </span>
        </button>
      </div>

      <LikesYouBanner
        onMatched={(candidate, convo) => {
          onMatchCreated();
          setMatchState({ candidate, convo });
        }}
        onListUpdated={onMatchCreated}
      />

      {isPaused && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/12 px-3.5 py-2.5 text-xs font-semibold text-amber-500">
          Your dating profile is currently paused — unpause in My Dating Profile so people can see you too.
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 flex-col justify-between space-y-4 py-2">
          <div className="mx-auto w-full flex-1 min-h-[420px] animate-pulse rounded-3xl bg-black/8 dark:bg-white/10" />
          <div className="flex items-center justify-center gap-5">
            <div className="h-14 w-14 rounded-full bg-black/8 dark:bg-white/10 animate-pulse" />
            <div className="h-12 w-12 rounded-full bg-black/8 dark:bg-white/10 animate-pulse" />
            <div className="h-14 w-14 rounded-full bg-black/8 dark:bg-white/10 animate-pulse" />
          </div>
        </div>
      ) : dailyLimitReached ? (
        <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
          <p className="text-4xl" aria-hidden="true">
            💜
          </p>
          <h2 className="font-display text-lg font-bold">
            You&apos;ve used your 100 swipes today. Come back tomorrow 💜
          </h2>
          <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
            Meanwhile, chat with your matches in the Matches tab!
          </p>
        </div>
      ) : error && error !== 'ADULT_ONLY' && error !== 'NO_PROFILE' ? (
        <div className="my-auto rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
          <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
          <GradientButton variant="secondary" fullWidth={false} onClick={reload}>
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw size={15} />
              <span>Try again</span>
            </span>
          </GradientButton>
        </div>
      ) : !topCard ? (
        <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-4">
          <p className="font-display text-lg font-bold">
            You&apos;ve seen everyone nearby 👀
          </p>
          <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
            Widen your age range or turn off &apos;Only my county&apos;
          </p>
          <div className="flex flex-col gap-2.5 pt-1">
            <GradientButton onClick={onEditPreferences}>
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal size={16} />
                <span>Edit preferences</span>
              </span>
            </GradientButton>
            <GradientButton variant="secondary" onClick={reload}>
              Refresh stack
            </GradientButton>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between space-y-4">
          {/* Card Stack */}
          <div className="relative mx-auto w-full flex-1 min-h-[430px] max-h-[560px]">
            {[...visibleStack].reverse().map((candidate, idx, arr) => {
              const isTop = idx === arr.length - 1;
              return (
                <div
                  key={candidate.user_id}
                  className={`absolute inset-0 transition-transform duration-200 ${
                    isTop ? 'z-20 scale-100' : 'z-10 scale-[0.96] translate-y-2 opacity-90'
                  }`}
                >
                  <SwipeCard
                    candidate={candidate}
                    isTop={isTop}
                    onSwipe={(act) => handleSwipe(candidate, act)}
                    onReport={setReportTarget}
                    onBlock={handleBlock}
                  />
                </div>
              );
            })}
          </div>

          {/* 4 Round Action Buttons (Rewind, Pass, Super, Like) */}
          <div className="flex items-center justify-center gap-4 pt-1">
            <button
              type="button"
              onClick={handleRewind}
              disabled={rewinding}
              aria-label="Rewind last swipe"
              className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#F59E0B]/50 bg-gradient-to-b from-[#F59E0B]/15 to-amber-500/5 text-[#F59E0B] shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            >
              {rewinding ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <RotateCcw size={20} strokeWidth={2.4} />
              )}
              {(wallet?.rewind_tokens ?? 0) > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F59E0B] px-1 text-[9.5px] font-extrabold text-white tabular-nums">
                  {wallet?.rewind_tokens}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSwipe(topCard, 'pass')}
              aria-label="Pass"
              className="flex h-14 w-14 items-center justify-center rounded-full border border-rose-500/35 bg-white dark:bg-[#15151F] text-rose-500 shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            >
              <X size={26} strokeWidth={2.5} />
            </button>

            <button
              type="button"
              onClick={() => handleSwipe(topCard, 'super')}
              aria-label="Super Like"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-[#F59E0B]/45 bg-white dark:bg-[#15151F] text-[#F59E0B] shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            >
              <Star size={22} className="fill-[#F59E0B]" />
            </button>

            <button
              type="button"
              onClick={() => handleSwipe(topCard, 'like')}
              aria-label="Like"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            >
              <Heart size={25} className="fill-white" />
            </button>
          </div>
        </div>
      )}

      {/* Match Celebration Modal */}
      <AnimatePresence>
        {matchState && (
          <MatchModal
            myAvatarUrl={profile?.avatar_url}
            myName={profile?.display_name || 'You'}
            matchedCandidate={matchState.candidate}
            onSendMessage={() => {
              const convoId = matchState.convo;
              setMatchState(null);
              if (convoId) navigate(`/chats/${convoId}`);
            }}
            onKeepSwiping={() => setMatchState(null)}
          />
        )}
      </AnimatePresence>

      {/* Report Modal */}
      {reportTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Report ${reportTarget.display_name}`}
          onClick={() => setReportTarget(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Report {reportTarget.display_name}
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                aria-label="Close report"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              {DATING_REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReportReason(r)}
                  className={`flex min-h-[44px] w-full items-center rounded-2xl border px-4 text-sm font-medium cursor-pointer ${
                    reportReason === r
                      ? 'border-[#EC4899] bg-[#EC4899]/10 text-[#EC4899]'
                      : 'border-black/10 dark:border-white/10'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setReportTarget(null)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleSubmitReport} loading={reportBusy}>
                Submit report
              </GradientButton>
            </div>
          </div>
        </div>
      )}
      {/* Quick Buy Rewind Sheet */}
      {wallet && buyRewindItem && (
        <BuySheet
          item={buyRewindItem}
          wallet={wallet}
          onClose={() => setBuyRewindItem(null)}
          onBuy={buyItem}
          onEquipRing={equipRing}
          onSaveTitle={setCustomTitle}
        />
      )}
    </div>
  );
}
