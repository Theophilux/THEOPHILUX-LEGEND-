import { Check, ExternalLink, Loader2, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  calculateDiscountedPrice,
  parseBuyItemError,
} from '../hooks/useWallet';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { RingStyle, ShopItem, WalletData } from '../lib/types';
import { GradientButton } from './GradientButton';

interface BuySheetProps {
  item: ShopItem | null;
  wallet: WalletData;
  onClose: () => void;
  onBuy: (itemId: string, target?: string | null) => Promise<number>;
  onEquipRing: (slug: RingStyle | null) => Promise<void>;
  onSaveTitle: (title: string | null) => Promise<void>;
}

interface PickerPost {
  id: string;
  media_url: string;
  caption: string | null;
}

interface PickerStory {
  id: string;
  media_url: string;
  caption: string | null;
  expires_at: string;
}

function getRingSlugFromItemId(id: string): RingStyle | null {
  if (id === 'ring_gold') return 'gold';
  if (id === 'ring_fire') return 'fire';
  if (id === 'ring_neon') return 'neon';
  if (id === 'ring_rainbow') return 'rainbow';
  return null;
}

export function BuySheet({
  item,
  wallet,
  onClose,
  onBuy,
  onEquipRing,
  onSaveTitle,
}: BuySheetProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [posts, setPosts] = useState<PickerPost[]>([]);
  const [stories, setStories] = useState<PickerStory[]>([]);
  const [targetsLoading, setTargetsLoading] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);

  const [buying, setBuying] = useState(false);
  const [boughtSuccess, setBoughtSuccess] = useState(false);
  const [newBalance, setNewBalance] = useState<number | null>(null);
  const [buyError, setBuyError] = useState<{
    message: string;
    isInsufficientGems: boolean;
  } | null>(null);

  const [customTitleInput, setCustomTitleInput] = useState(wallet.custom_title ?? '');
  const [postBuyBusy, setPostBuyBusy] = useState(false);

  const needsPostTarget = item?.id === 'post_boost';
  const needsStoryTarget = item?.id === 'story_extend';

  useEffect(() => {
    setSelectedTarget(null);
    setBuying(false);
    setBoughtSuccess(false);
    setNewBalance(null);
    setBuyError(null);
    setCustomTitleInput(wallet.custom_title ?? '');
    setPosts([]);
    setStories([]);

    if (!item || !user || !isSupabaseConfigured) return;

    if (item.id === 'post_boost') {
      let active = true;
      setTargetsLoading(true);
      (async () => {
        try {
          const { data } = await supabase
            .from('feed_posts')
            .select('id, media_url, caption')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(12);
          if (!active) return;
          const list = ((data ?? []) as PickerPost[]).map((p) => ({
            id: String(p.id),
            media_url: String(p.media_url),
            caption: p.caption ? String(p.caption) : null,
          }));
          setPosts(list);
          if (list[0]) setSelectedTarget(list[0].id);
        } finally {
          if (active) setTargetsLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }

    if (item.id === 'story_extend') {
      let active = true;
      setTargetsLoading(true);
      (async () => {
        try {
          const { data } = await supabase
            .from('stories_feed')
            .select('id, media_url, caption, expires_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });
          if (!active) return;
          const now = Date.now();
          const list = ((data ?? []) as PickerStory[]).filter(
            (s) => new Date(s.expires_at).getTime() > now
          );
          setStories(list);
          if (list[0]) setSelectedTarget(list[0].id);
        } finally {
          if (active) setTargetsLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }
  }, [item, user, wallet.custom_title]);

  if (!item) return null;

  const finalPrice = calculateDiscountedPrice(item.price, wallet.discount_pct);
  const afterBalance = wallet.gems - finalPrice;
  const ringSlug = getRingSlugFromItemId(item.id);
  const needsTarget = needsPostTarget || needsStoryTarget;
  const canConfirm =
    !buying &&
    !targetsLoading &&
    (!needsTarget || Boolean(selectedTarget));

  const handleConfirmBuy = async () => {
    if (!canConfirm) return;
    setBuying(true);
    setBuyError(null);

    try {
      // Strictly NO optimistic update: wait for server RPC response
      const nextBalance = await onBuy(item.id, needsTarget ? selectedTarget : null);
      setNewBalance(nextBalance);
      setBoughtSuccess(true);
      showToast(
        item.kind === 'boost' ? 'Boost active for 24 hours 🚀' : 'Umefanikiwa! 🎉',
        'success'
      );
    } catch (err) {
      const parsed = parseBuyItemError(err);
      setBuyError({
        message: parsed.message,
        isInsufficientGems: parsed.isInsufficientGems,
      });
    } finally {
      setBuying(false);
    }
  };

  const handleEquipNow = async () => {
    if (!ringSlug || postBuyBusy) return;
    setPostBuyBusy(true);
    try {
      await onEquipRing(ringSlug);
      showToast('Avatar ring equipped ✨', 'success');
      onClose();
    } catch {
      showToast('Could not equip ring right now.', 'error');
    } finally {
      setPostBuyBusy(false);
    }
  };

  const handleSaveCustomTitle = async () => {
    const trimmed = customTitleInput.trim();
    if (trimmed.length < 2 || trimmed.length > 20) {
      showToast('Title must be between 2 and 20 characters.', 'warning');
      return;
    }
    setPostBuyBusy(true);
    try {
      await onSaveTitle(trimmed);
      showToast('Custom title updated ✨', 'success');
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not save custom title.',
        'error'
      );
    } finally {
      setPostBuyBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Buy ${item.name}`}
      onClick={() => {
        if (!buying) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-[440px] flex-col rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 pb-safe shadow-2xl space-y-4 overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-black/[0.05] dark:bg-white/[0.08] text-2xl">
              {item.emoji}
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-[#111118] dark:text-white truncate">
                {item.name}
              </h3>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0] line-clamp-2">
                {item.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={buying}
            onClick={onClose}
            aria-label="Close purchase sheet"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {boughtSuccess ? (
          <div className="space-y-4 pt-1">
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-center space-y-1.5">
              <p className="font-display text-base font-extrabold text-emerald-600 dark:text-emerald-300">
                {item.kind === 'boost' ? 'Boost active for 24 hours 🚀' : 'Umefanikiwa! 🎉'}
              </p>
              <p className="text-xs text-[#525266] dark:text-[#B4B4C7] tabular-nums">
                New gem balance: 💎 {(newBalance ?? wallet.gems).toLocaleString()}
              </p>
            </div>

            {item.id === 'post_boost' && selectedTarget && (
              <GradientButton
                onClick={() => {
                  onClose();
                  navigate(`/post/${selectedTarget}`);
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>View boosted post</span>
                  <ExternalLink size={15} />
                </span>
              </GradientButton>
            )}

            {ringSlug && (
              <GradientButton onClick={handleEquipNow} loading={postBuyBusy}>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles size={15} />
                  <span>Equip {ringSlug} ring now</span>
                </span>
              </GradientButton>
            )}

            {item.id === 'custom_title' && (
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-[#525266] dark:text-[#B4B4C7]">
                  Set your profile title (2–20 characters)
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={customTitleInput}
                  onChange={(e) => setCustomTitleInput(e.target.value)}
                  placeholder="e.g. Nairobi Legend"
                  className="w-full min-h-[46px] rounded-2xl border border-black/12 dark:border-white/15 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm text-[#111118] dark:text-white focus:border-[#EC4899] focus:outline-none"
                />
                <GradientButton onClick={handleSaveCustomTitle} loading={postBuyBusy}>
                  Save custom title
                </GradientButton>
              </div>
            )}

            <GradientButton variant="secondary" onClick={onClose}>
              Done
            </GradientButton>
          </div>
        ) : (
          <>
            {/* Target Picker for Post Boost */}
            {needsPostTarget && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                  Choose a post to boost (last 12)
                </p>
                {targetsLoading ? (
                  <div className="grid grid-cols-3 gap-2">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="aspect-square animate-pulse rounded-xl bg-black/8 dark:bg-white/10"
                      />
                    ))}
                  </div>
                ) : posts.length === 0 ? (
                  <div className="rounded-2xl border border-black/8 dark:border-white/10 p-4 text-center space-y-2">
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                      You haven&apos;t posted anything yet. Share a post first to boost it!
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigate('/add');
                      }}
                      className="text-xs font-bold text-[#EC4899] hover:underline cursor-pointer"
                    >
                      Create a post →
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-0.5">
                    {posts.map((p) => {
                      const active = selectedTarget === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedTarget(p.id)}
                          className={`relative aspect-square overflow-hidden rounded-xl border-2 transition-all cursor-pointer ${
                            active
                              ? 'border-[#EC4899] ring-2 ring-[#EC4899]/40'
                              : 'border-transparent opacity-80 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={p.media_url}
                            alt={p.caption || 'Your post'}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          {active && (
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#EC4899] text-white shadow">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Target Picker for Story Extend */}
            {needsStoryTarget && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                  Choose an active story to extend (+24h)
                </p>
                {targetsLoading ? (
                  <div className="flex gap-2">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-28 w-20 animate-pulse rounded-xl bg-black/8 dark:bg-white/10"
                      />
                    ))}
                  </div>
                ) : stories.length === 0 ? (
                  <div className="rounded-2xl border border-black/8 dark:border-white/10 p-4 text-center space-y-2">
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                      You have no active stories right now. Post a story first!
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigate('/home');
                      }}
                      className="text-xs font-bold text-[#EC4899] hover:underline cursor-pointer"
                    >
                      Go to Stories →
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {stories.map((s) => {
                      const active = selectedTarget === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedTarget(s.id)}
                          className={`relative h-32 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition-all cursor-pointer ${
                            active
                              ? 'border-[#EC4899] ring-2 ring-[#EC4899]/40'
                              : 'border-transparent opacity-80 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={s.media_url}
                            alt={s.caption || 'Your story'}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          {active && (
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#EC4899] text-white shadow">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Price & Balance Breakdown */}
            <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3.5 space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-[#525266] dark:text-[#B4B4C7]">Item cost</span>
                <span className="font-bold text-[#111118] dark:text-white">
                  {wallet.discount_pct > 0 && finalPrice < item.price && (
                    <span className="mr-1.5 text-[#76768C] line-through">
                      {item.price.toLocaleString()}
                    </span>
                  )}
                  💎 {finalPrice.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#525266] dark:text-[#B4B4C7]">Your balance</span>
                <span className="font-bold">💎 {wallet.gems.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between border-t border-black/6 dark:border-white/8 pt-2">
                <span className="font-semibold text-[#525266] dark:text-[#B4B4C7]">
                  Balance after purchase
                </span>
                <span
                  className={`font-extrabold ${
                    afterBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  💎 {afterBalance.toLocaleString()}
                </span>
              </div>
            </div>

            {buyError && (
              <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5 space-y-2.5 text-center">
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-200">
                  {buyError.message}
                </p>
                {buyError.isInsufficientGems && (
                  <GradientButton
                    onClick={() => {
                      onClose();
                      navigate('/challenges');
                    }}
                  >
                    Go to Challenges 🎯
                  </GradientButton>
                )}
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <GradientButton variant="secondary" onClick={onClose} disabled={buying}>
                Cancel
              </GradientButton>
              <button
                type="button"
                disabled={!canConfirm}
                onClick={handleConfirmBuy}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-brand-gradient px-5 text-sm font-extrabold text-white shadow-brand-glow transition-opacity disabled:opacity-45 cursor-pointer"
              >
                {buying ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Buying...</span>
                  </>
                ) : (
                  <span>Confirm · 💎 {finalPrice.toLocaleString()}</span>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
