import { Flame, Grid, Heart, Layers, Loader2, MapPin, MessageSquare, RefreshCw, RotateCcw, SlidersHorizontal, Sparkles, Star, X, Zap } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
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
import { DATING_REPORT_REASONS, getIntentLabel } from '../../lib/datingConstants';
import { notifyInboxRefresh } from '../../hooks/useConversations';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { DatingCandidate, ShopItem } from '../../lib/types';

interface DiscoverProps {
  isPaused: boolean;
  onEditPreferences: () => void;
  onNeedSetup: () => void;
  onMatchCreated: () => void;
}

type ViewMode = 'swipe' | 'grid';
type IntentFilter = 'all' | 'relationship' | 'hangout' | 'coffee' | 'chat';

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

  const [viewMode, setViewMode] = useState<ViewMode>('swipe');
  const [intentFilter, setIntentFilter] = useState<IntentFilter>('all');
  const [connectingId, setConnectingId] = useState<string | null>(null);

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

  const datingBoostStatus = formatPerkCountdown(wallet?.dating_boost_until, nowMs);

  const handleStartDirectChat = useCallback(
    async (candidate: DatingCandidate) => {
      if (!isSupabaseConfigured || connectingId) return;
      setConnectingId(candidate.user_id);
      try {
        const { data, error: dmErr } = await supabase.rpc('get_or_create_dm', {
          other: candidate.user_id,
        });
        if (dmErr) throw dmErr;
        const cid = String(data);
        notifyInboxRefresh();
        showToast(`Opened chat with ${candidate.display_name} 💬`, 'success');
        navigate(`/chats/${cid}`);
      } catch {
        showToast('Could not open chat right now.', 'error');
      } finally {
        setConnectingId(null);
      }
    },
    [connectingId, navigate, showToast]
  );

  const handleSwipe = async (candidate: DatingCandidate, act: 'like' | 'pass' | 'super') => {
    try {
      if (act === 'like' || act === 'super') {
        // Open Discovery 2.0: Liking instantly opens chat conversation so any boy/girl can meet and chat right away!
        void handleStartDirectChat(candidate);
      }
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
      } else {
        showToast('Could not rewind right now.', 'error');
      }
    } finally {
      setRewinding(false);
    }
  };

  const filteredCards = cards.filter((c) => {
    if (intentFilter === 'all') return true;
    return (c.intent ?? '').toLowerCase().includes(intentFilter);
  });

  const topCard = filteredCards[0] ?? null;
  const visibleStack = filteredCards.slice(0, 2);

  return (
    <div className="flex flex-1 flex-col px-4 pt-3 pb-5 space-y-3">
      {/* Top Bar: Boost Status + View Mode Toggle + Preferences */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {datingBoostStatus.active ? (
            <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#EC4899] px-3 text-[11px] font-extrabold text-white shadow-brand-glow tabular-nums">
              <Zap size={12} className="fill-white" />
              <span>⚡ Boosted {datingBoostStatus.shortTimer}</span>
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
        </div>

        <div className="flex items-center gap-1.5">
          {/* View Mode Toggle: Swipe vs Grid */}
          <div className="flex items-center gap-0.5 rounded-full bg-black/6 dark:bg-white/10 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('swipe')}
              aria-label="Swipe view"
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                viewMode === 'swipe' ? 'bg-[#EC4899] text-white shadow-sm' : 'text-[#76768C]'
              }`}
            >
              <Layers size={15} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-[#EC4899] text-white shadow-sm' : 'text-[#76768C]'
              }`}
            >
              <Grid size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={onEditPreferences}
            aria-label="Filter preferences"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-black/10 dark:border-white/15 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7] hover:border-[#EC4899] cursor-pointer"
          >
            <SlidersHorizontal size={16} />
          </button>
        </div>
      </div>

      {/* Intent Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'all', label: 'All Members' },
            { id: 'relationship', label: 'Relationship' },
            { id: 'hangout', label: 'Hangout' },
            { id: 'coffee', label: 'Coffee' },
            { id: 'chat', label: 'Chat' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setIntentFilter(item.id)}
            className={`min-h-[34px] shrink-0 rounded-full px-3.5 text-xs font-bold transition-all cursor-pointer ${
              intentFilter === item.id
                ? 'bg-brand-gradient text-white shadow-sm'
                : 'border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7]'
            }`}
          >
            {item.label}
          </button>
        ))}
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
          Your profile is paused — unpause in My Dating Profile so people can see you too.
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 flex-col justify-between space-y-4 py-2">
          <div className="mx-auto w-full flex-1 min-h-[420px] animate-pulse rounded-3xl bg-black/8 dark:bg-white/10" />
          <div className="flex items-center justify-center gap-5">
            <div className="h-14 w-14 rounded-full bg-black/8 dark:bg-white/10 animate-pulse" />
            <div className="h-12 w-12 rounded-full bg-black/8 dark:bg-white/10 animate-pulse" />
          </div>
        </div>
      ) : dailyLimitReached ? (
        <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
          <p className="text-4xl" aria-hidden="true">
            💜
          </p>
          <h2 className="font-display text-lg font-bold">
            You&apos;ve reached your discover limit today. Come back tomorrow 💜
          </h2>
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
      ) : filteredCards.length === 0 ? (
        <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-4">
          <p className="font-display text-lg font-bold">No members found with this filter 👀</p>
          <GradientButton variant="secondary" fullWidth={false} onClick={() => setIntentFilter('all')}>
            Show all members
          </GradientButton>
        </div>
      ) : viewMode === 'grid' ? (
        /* ---------------- DIGITAL EXPLORER GRID VIEW (Open Meetup) ---------------- */
        <div className="grid grid-cols-2 gap-3 pb-6">
          {filteredCards.map((candidate) => {
            const photo = candidate.photos[0] || candidate.avatar_url;
            const isBusy = connectingId === candidate.user_id;
            return (
              <div
                key={candidate.user_id}
                className="relative flex flex-col overflow-hidden rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] shadow-sm hover:border-[#EC4899]/60 transition-all"
              >
                <div className="relative aspect-[3/4] w-full bg-black/10">
                  {photo ? (
                    <img
                      src={photo}
                      alt={candidate.display_name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-brand-gradient text-white font-display text-2xl font-bold">
                      {candidate.display_name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 text-white">
                    <p className="font-display text-sm font-bold truncate">
                      {candidate.display_name}, {candidate.age_years}
                    </p>
                    {candidate.county && (
                      <p className="text-[11px] text-white/85 flex items-center gap-1 truncate">
                        <MapPin size={11} className="text-[#F59E0B]" />
                        {candidate.county}
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-2.5 space-y-2">
                  <span className="inline-block rounded-full bg-[#EC4899]/12 px-2.5 py-0.5 text-[10px] font-extrabold text-[#EC4899] truncate">
                    {getIntentLabel(candidate.intent)}
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleStartDirectChat(candidate)}
                    className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-brand-gradient text-xs font-bold text-white shadow-sm cursor-pointer active:scale-[0.98]"
                  >
                    {isBusy ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <>
                        <MessageSquare size={13} />
                        <span>Chat Now</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ---------------- SWIPE DECK VIEW ---------------- */
        <div className="flex flex-1 flex-col justify-between space-y-4">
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

          {/* Action Buttons (Rewind, Pass, Super, Like / Instant Chat) */}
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
            </button>

            <button
              type="button"
              onClick={() => topCard && handleSwipe(topCard, 'pass')}
              aria-label="Pass"
              className="flex h-14 w-14 items-center justify-center rounded-full border border-rose-500/35 bg-white dark:bg-[#15151F] text-rose-500 shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            >
              <X size={26} strokeWidth={2.5} />
            </button>

            <button
              type="button"
              onClick={() => topCard && handleSwipe(topCard, 'super')}
              aria-label="Super Like"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-[#F59E0B]/45 bg-white dark:bg-[#15151F] text-[#F59E0B] shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            >
              <Star size={22} className="fill-[#F59E0B]" />
            </button>

            <button
              type="button"
              onClick={() => topCard && handleSwipe(topCard, 'like')}
              aria-label="Like & Chat"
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
