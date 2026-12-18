import { Check, Lock, Pencil, Sparkles } from 'lucide-react';
import { calculateDiscountedPrice } from '../hooks/useWallet';
import type { RingStyle, ShopItem, WalletData } from '../lib/types';
import { AvatarRing } from './AvatarRing';

interface ShopItemCardProps {
  item: ShopItem;
  wallet: WalletData;
  avatarUrl?: string | null;
  displayName?: string;
  actionBusy?: boolean;
  onBuy: (item: ShopItem) => void;
  onEquipRing: (slug: RingStyle | null) => void;
  onEditTitle: () => void;
}

function getRingSlugFromItemId(id: string): RingStyle | null {
  if (id === 'ring_gold') return 'gold';
  if (id === 'ring_fire') return 'fire';
  if (id === 'ring_neon') return 'neon';
  if (id === 'ring_rainbow') return 'rainbow';
  return null;
}

export function ShopItemCard({
  item,
  wallet,
  avatarUrl,
  displayName = 'You',
  actionBusy = false,
  onBuy,
  onEquipRing,
  onEditTitle,
}: ShopItemCardProps) {
  const isCosmetic = item.kind === 'cosmetic';
  const isOwned = isCosmetic && wallet.owned.includes(item.id);
  const ringSlug = getRingSlugFromItemId(item.id);
  const isEquippedRing = Boolean(ringSlug && wallet.ring_style === ringSlug);

  const finalPrice = calculateDiscountedPrice(item.price, wallet.discount_pct);
  const hasDiscount = wallet.discount_pct > 0 && finalPrice < item.price;
  const levelLocked = wallet.level < item.min_level;
  const shortfall = Math.max(0, finalPrice - wallet.gems);
  const canAfford = shortfall === 0;

  return (
    <div
      className={`flex flex-col justify-between gap-3 rounded-3xl border p-4 transition-colors ${
        isEquippedRing
          ? 'border-[#EC4899]/60 bg-gradient-to-br from-[#7C3AED]/8 via-white to-[#EC4899]/8 dark:from-[#7C3AED]/15 dark:via-[#15151F] dark:to-[#EC4899]/15'
          : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
      }`}
    >
      <div className="flex items-start gap-3">
        {ringSlug ? (
          <div className="shrink-0 pt-0.5">
            <AvatarRing
              src={avatarUrl}
              name={displayName}
              size="md"
              ringStyle={ringSlug}
            />
          </div>
        ) : (
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] text-2xl"
            aria-hidden="true"
          >
            {item.emoji}
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#111118] dark:text-white truncate">
              {item.name}
            </h3>
            {isOwned && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-300">
                <Check size={10} />
                <span>Owned ✓</span>
              </span>
            )}
          </div>

          <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
            {item.description}
          </p>

          {item.id === 'custom_title' && isOwned && wallet.custom_title && (
            <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7C3AED] dark:text-[#F59E0B]">
              <Sparkles size={11} />
              <span>Current: &ldquo;{wallet.custom_title}&rdquo;</span>
            </p>
          )}
        </div>
      </div>

      {/* Footer Price & Action Row */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/5 dark:border-white/6">
        {isOwned ? (
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {isEquippedRing ? 'Currently equipped' : 'Unlocked forever'}
          </span>
        ) : levelLocked ? (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#76768C] dark:text-[#9898B0]">
            <Lock size={12} />
            <span>Reach Lv.{item.min_level}</span>
          </span>
        ) : (
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="font-display text-sm font-extrabold text-[#111118] dark:text-white">
              💎 {finalPrice.toLocaleString()}
            </span>
            {hasDiscount && (
              <span className="text-xs text-[#76768C] line-through">
                {item.price.toLocaleString()}
              </span>
            )}
          </div>
        )}

        <div className="shrink-0">
          {isOwned && ringSlug ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onEquipRing(isEquippedRing ? null : ringSlug)}
              className={`min-h-[40px] rounded-full px-4 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                isEquippedRing
                  ? 'border border-black/15 dark:border-white/20 text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10'
                  : 'bg-brand-gradient text-white shadow-sm'
              }`}
            >
              {isEquippedRing ? 'Remove ring' : 'Equip'}
            </button>
          ) : isOwned && item.id === 'custom_title' ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={onEditTitle}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-brand-gradient px-4 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Pencil size={12} />
              <span>Edit title</span>
            </button>
          ) : isOwned ? (
            <span className="inline-flex min-h-[40px] items-center rounded-full bg-emerald-500/12 px-4 text-xs font-bold text-emerald-600 dark:text-emerald-300">
              Owned ✓
            </span>
          ) : levelLocked ? (
            <button
              type="button"
              disabled
              className="min-h-[40px] rounded-full bg-black/8 dark:bg-white/10 px-4 text-xs font-bold text-[#76768C] dark:text-[#9898B0] cursor-not-allowed"
            >
              Locked Lv.{item.min_level}
            </button>
          ) : !canAfford ? (
            <button
              type="button"
              disabled
              className="min-h-[40px] rounded-full border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] px-3.5 text-xs font-bold text-[#76768C] dark:text-[#9898B0] cursor-not-allowed tabular-nums"
            >
              Need {shortfall.toLocaleString()} more 💎
            </button>
          ) : (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onBuy(item)}
              className="min-h-[40px] rounded-full bg-brand-gradient px-5 text-xs font-extrabold text-white shadow-brand-glow transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
            >
              Buy
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
