import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Gift,
  History,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { BuySheet } from '../components/BuySheet';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { ShopItemCard } from '../components/ShopItemCard';
import { TitleChip } from '../components/TitleChip';
import { useAuth } from '../hooks/useAuth';
import { useIsAdultUser } from '../hooks/useDating';
import { useToast } from '../hooks/useToast';
import {
  formatPerkCountdown,
  useShopItems,
  useWallet,
} from '../hooks/useWallet';
import { getLevelInfo } from '../lib/levels';
import type { RingStyle, ShopItem } from '../lib/types';

type ShopTab = 'boosts' | 'style' | 'dating';

export function Shop() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { ready: adultReady, isAdult } = useIsAdultUser();
  const { showToast } = useToast();

  const {
    wallet,
    loading: walletLoading,
    error: walletError,
    refreshWallet,
    buyItem,
    equipRing,
    setCustomTitle,
  } = useWallet();

  const {
    items,
    loading: itemsLoading,
    error: itemsError,
    refresh: refreshItems,
  } = useShopItems();

  const canSeeDatingTab = adultReady && isAdult;
  const rawTab = searchParams.get('tab');
  const activeTab: ShopTab =
    rawTab === 'dating' && canSeeDatingTab
      ? 'dating'
      : rawTab === 'style'
      ? 'style'
      : 'boosts';

  const [selectedItem, setSelectedItem] = useState<ShopItem | null>(null);
  const [howToEarnOpen, setHowToEarnOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [titleEditorOpen, setTitleEditorOpen] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick every second when any timed perk is active
  useEffect(() => {
    const hasTimed =
      Boolean(wallet?.dating_boost_until) ||
      Boolean(wallet?.see_likes_until) ||
      Boolean(wallet?.spotlight_until);
    if (!hasTimed) return;

    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [wallet?.dating_boost_until, wallet?.see_likes_until, wallet?.spotlight_until]);

  // Support optional ?item=rewind or ?item=see_likes deep links
  useEffect(() => {
    const requestedItem = searchParams.get('item');
    if (!requestedItem || items.length === 0) return;
    const match = items.find((i) => i.id === requestedItem);
    if (match && (!match.adult_only || canSeeDatingTab)) {
      setSelectedItem(match);
    }
  }, [canSeeDatingTab, items, searchParams]);

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (item.adult_only && !canSeeDatingTab) return false;

      if (activeTab === 'dating') {
        return item.adult_only || item.id.startsWith('dating_') || item.id === 'see_likes' || item.id === 'rewind';
      }
      if (activeTab === 'style') {
        return item.kind === 'cosmetic';
      }
      // Boosts tab: non-cosmetic, non-dating items (plus post_boost, story_extend, spotlight)
      return item.kind !== 'cosmetic' && !item.adult_only;
    });
  }, [activeTab, canSeeDatingTab, items]);

  const levelInfo = useMemo(
    () => getLevelInfo(wallet?.xp ?? profile?.xp ?? 0),
    [profile?.xp, wallet?.xp]
  );

  const activePerks = useMemo(() => {
    if (!wallet) return [];
    const list: Array<{ key: string; label: string }> = [];

    const boost = formatPerkCountdown(wallet.dating_boost_until, nowMs);
    if (boost.active) list.push({ key: 'dating_boost', label: `⚡ Dating Boost · ${boost.label}` });

    const likes = formatPerkCountdown(wallet.see_likes_until, nowMs);
    if (likes.active) list.push({ key: 'see_likes', label: `👀 Secret Admirers · ${likes.label}` });

    const spot = formatPerkCountdown(wallet.spotlight_until, nowMs);
    if (spot.active) list.push({ key: 'spotlight', label: `🌟 Spotlight · ${spot.label}` });

    if (wallet.rewind_tokens > 0) {
      list.push({
        key: 'rewinds',
        label: `⏪ ${wallet.rewind_tokens} ${wallet.rewind_tokens === 1 ? 'rewind' : 'rewinds'}`,
      });
    }
    return list;
  }, [nowMs, wallet]);

  const handleEquipRing = async (slug: RingStyle | null) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await equipRing(slug);
      showToast(slug ? `${slug} ring equipped ✨` : 'Ring removed', 'success');
    } catch {
      showToast('Could not update ring right now.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenTitleEditor = () => {
    setTitleInput(wallet?.custom_title ?? '');
    setTitleEditorOpen(true);
  };

  const handleSaveTitle = async () => {
    const trimmed = titleInput.trim();
    if (trimmed.length > 0 && (trimmed.length < 2 || trimmed.length > 20)) {
      showToast('Custom title must be 2 to 20 characters.', 'warning');
      return;
    }
    setActionBusy(true);
    try {
      await setCustomTitle(trimmed || null);
      showToast(trimmed ? 'Custom title saved ✨' : 'Custom title removed', 'success');
      setTitleEditorOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update title.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const displayName = profile?.display_name || user?.user_metadata?.display_name || 'You';
  const ownsCustomTitle = Boolean(wallet?.owned.includes('custom_title'));

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        {/* Sticky Header */}
        <header className="sticky top-0 z-30 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-4 pt-3 pb-3 backdrop-blur-md space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="flex h-11 w-11 -ml-2 shrink-0 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="font-display text-lg font-extrabold tracking-tight truncate">
                Gems Shop 🛍️
              </h1>
            </div>

            <button
              type="button"
              onClick={() => navigate('/gem-history')}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3.5 text-xs font-bold text-[#111118] dark:text-white hover:border-[#EC4899]/50 cursor-pointer"
            >
              <History size={14} className="text-[#EC4899]" />
              <span>History</span>
            </button>
          </div>

          {/* Wallet Balance + Level Card */}
          <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                  My Gems Balance
                </p>
                <p className="font-display text-2xl font-extrabold text-[#111118] dark:text-white tabular-nums">
                  💎 {(wallet?.gems ?? 0).toLocaleString()}
                </p>
              </div>

              <div className="text-right space-y-1">
                <p className="text-xs font-bold text-[#EC4899]">
                  {levelInfo.emoji} Lv.{wallet?.level ?? levelInfo.level} · {levelInfo.name}
                </p>
                {(wallet?.discount_pct ?? 0) > 0 && (
                  <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-600 dark:text-emerald-300">
                    Discount: {wallet?.discount_pct}% off 🎉
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#76768C] dark:text-[#9898B0] tabular-nums">
                <span>Level progress (5% off every 5 levels, max 20%)</span>
                <span>{levelInfo.xpInLevel} / 100 XP</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                <div
                  style={{ width: `${levelInfo.progressPercent}%` }}
                  className="h-full rounded-full bg-brand-gradient transition-all duration-300"
                />
              </div>
            </div>

            {wallet?.can_claim_daily && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('tc:open-daily-reward'))}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-gradient px-4 text-xs font-extrabold text-white shadow-brand-glow cursor-pointer"
              >
                <Gift size={15} />
                <span>Claim today&apos;s daily reward! (Streak: {wallet.daily_streak}d)</span>
              </button>
            )}
          </div>

          {/* Active Perks Bar */}
          {activePerks.length > 0 && (
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
              {activePerks.map((perk) => (
                <span
                  key={perk.key}
                  className="inline-flex shrink-0 items-center rounded-full border border-[#EC4899]/35 bg-[#EC4899]/10 px-3 py-1 text-[11px] font-bold text-[#EC4899] tabular-nums"
                >
                  {perk.label}
                </span>
              ))}
            </div>
          )}

          {/* Segmented Shop Tabs */}
          <div
            role="tablist"
            aria-label="Shop categories"
            className={`grid gap-1 rounded-2xl border border-black/6 dark:border-white/8 bg-black/6 dark:bg-[#15151F] p-1 ${
              canSeeDatingTab ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {(
              [
                { id: 'boosts', label: 'Boosts 🚀', show: true },
                { id: 'style', label: 'Style ✨', show: true },
                { id: 'dating', label: 'Dating 💘', show: canSeeDatingTab },
              ] as const
            )
              .filter((t) => t.show)
              .map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSearchParams({ tab: tab.id })}
                    className={`min-h-[40px] rounded-xl px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-brand-gradient text-white shadow-sm'
                        : 'text-[#525266] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
          </div>
        </header>

        <main className="flex-1 px-4 pt-3 pb-6 space-y-4">
          {/* Collapsible How to earn gems */}
          <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] overflow-hidden">
            <button
              type="button"
              onClick={() => setHowToEarnOpen((p) => !p)}
              className="flex min-h-[44px] w-full items-center justify-between px-4 text-xs font-bold text-[#111118] dark:text-white cursor-pointer"
            >
              <span>💎 How to earn gems</span>
              {howToEarnOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {howToEarnOpen && (
              <div className="border-t border-black/6 dark:border-white/8 px-4 py-3 text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7] space-y-1.5">
                <p>
                  • <strong className="text-[#111118] dark:text-white">Challenges &amp; Dares:</strong>{' '}
                  Every XP earned after friend approval automatically adds the exact same amount in 💎 gems!
                </p>
                <p>
                  • <strong className="text-[#111118] dark:text-white">Daily Check-in Streak:</strong>{' '}
                  Open the app every day for free gems, with extra bonus drops every 7th day.
                </p>
                <p>
                  • <strong className="text-[#111118] dark:text-white">Level Discounts:</strong>{' '}
                  Earn 5% shop discount per 5 levels (up to 20% off). Gems are in-app rewards only and cannot be sent to others.
                </p>
              </div>
            )}
          </div>

          {/* Style Tab Active Custom Title Manager */}
          {activeTab === 'style' && ownsCustomTitle && wallet && (
            <div className="rounded-2xl border border-[#7C3AED]/30 bg-gradient-to-r from-[#7C3AED]/8 to-[#EC4899]/8 p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-[#111118] dark:text-white">
                  Your Custom Title
                </p>
                {wallet.custom_title ? (
                  <TitleChip title={wallet.custom_title} />
                ) : (
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                    No title currently set
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleOpenTitleEditor}
                className="min-h-[38px] shrink-0 rounded-full bg-brand-gradient px-3.5 text-xs font-bold text-white cursor-pointer"
              >
                {wallet.custom_title ? 'Edit' : 'Set title'}
              </button>
            </div>
          )}

          {/* Items Feed */}
          {walletLoading || itemsLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-32 animate-pulse rounded-3xl bg-black/8 dark:bg-white/10"
                />
              ))}
            </div>
          ) : walletError || itemsError || !wallet ? (
            <div className="rounded-3xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm font-medium text-rose-600 dark:text-rose-200">
                {walletError || itemsError || 'Could not load shop right now.'}
              </p>
              <GradientButton
                variant="secondary"
                fullWidth={false}
                onClick={() => {
                  void refreshWallet();
                  void refreshItems();
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw size={14} />
                  <span>Try again</span>
                </span>
              </GradientButton>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center">
              <p className="text-sm font-semibold text-[#76768C] dark:text-[#9898B0]">
                No items available in this category right now.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleItems.map((item) => (
                <ShopItemCard
                  key={item.id}
                  item={item}
                  wallet={wallet}
                  avatarUrl={profile?.avatar_url}
                  displayName={displayName}
                  actionBusy={actionBusy}
                  onBuy={setSelectedItem}
                  onEquipRing={handleEquipRing}
                  onEditTitle={handleOpenTitleEditor}
                />
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Purchase Confirmation Sheet */}
      {wallet && (
        <BuySheet
          item={selectedItem}
          wallet={wallet}
          onClose={() => {
            setSelectedItem(null);
            if (searchParams.get('item')) {
              const next = new URLSearchParams(searchParams);
              next.delete('item');
              setSearchParams(next, { replace: true });
            }
          }}
          onBuy={buyItem}
          onEquipRing={equipRing}
          onSaveTitle={setCustomTitle}
        />
      )}

      {/* Custom Title Editor Modal */}
      {titleEditorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit custom title"
          onClick={() => setTitleEditorOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 pb-safe space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={17} className="text-[#EC4899]" />
                <h3 className="font-display text-base font-bold">Custom Profile Title</h3>
              </div>
              <button
                type="button"
                onClick={() => setTitleEditorOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="space-y-1.5">
              <input
                type="text"
                maxLength={20}
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="2 to 20 characters (e.g. Nai Boss)"
                className="w-full min-h-[46px] rounded-2xl border border-black/12 dark:border-white/15 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm text-[#111118] dark:text-white focus:border-[#EC4899] focus:outline-none"
              />
              <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                Shows under your display name across the app. Leave empty to clear.
              </p>
            </div>

            <div className="flex gap-2.5">
              {wallet?.custom_title && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={async () => {
                    setActionBusy(true);
                    try {
                      await setCustomTitle(null);
                      showToast('Custom title removed', 'info');
                      setTitleEditorOpen(false);
                    } finally {
                      setActionBusy(false);
                    }
                  }}
                  className="flex min-h-[46px] items-center justify-center gap-1 rounded-full border border-rose-500/35 px-4 text-xs font-bold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Remove</span>
                </button>
              )}
              <GradientButton onClick={handleSaveTitle} loading={actionBusy}>
                Save title
              </GradientButton>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </MobileShell>
  );
}
