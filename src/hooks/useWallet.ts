import { useCallback, useEffect, useState } from 'react';
import { getCached, setCached } from '../lib/cache';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ClaimDailyResult, RingStyle, ShopItem, WalletData } from '../lib/types';
import { useAuth } from './useAuth';
import { updateProfileStyleCache } from './useProfileStyles';

const WALLET_CACHE_MAX_AGE = 60 * 1000;

export function notifyWalletRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tc:wallet-refresh'));
  }
}

export function calculateDiscountedPrice(price: number, discountPct: number): number {
  const safePrice = Math.max(0, Math.round(Number(price) || 0));
  const safeDiscount = Math.min(20, Math.max(0, Number(discountPct) || 0));
  if (safeDiscount <= 0) return safePrice;
  return Math.max(1, Math.ceil(safePrice * (1 - safeDiscount / 100)));
}

export function formatPerkCountdown(
  untilIso: string | null | undefined,
  nowMs: number = Date.now()
): { active: boolean; label: string; shortTimer: string } {
  if (!untilIso) return { active: false, label: '', shortTimer: '' };
  const targetMs = new Date(untilIso).getTime();
  if (!Number.isFinite(targetMs) || targetMs <= nowMs) {
    return { active: false, label: '', shortTimer: '' };
  }
  const diffSec = Math.max(1, Math.floor((targetMs - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;

  if (hours >= 1) {
    return {
      active: true,
      label: `${hours}h left`,
      shortTimer: `${hours}h ${String(mins).padStart(2, '0')}m`,
    };
  }
  return {
    active: true,
    label: `${Math.max(1, mins)}m left`,
    shortTimer: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
  };
}

export function parseBuyItemError(err: unknown): {
  code: string;
  message: string;
  isInsufficientGems: boolean;
} {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('insufficient_gems')) {
    return {
      code: 'insufficient_gems',
      message: 'Not enough gems yet, complete challenges to earn more 💎',
      isInsufficientGems: true,
    };
  }
  if (lower.includes('level_too_low')) {
    return {
      code: 'level_too_low',
      message: 'Reach a higher level to unlock this item.',
      isInsufficientGems: false,
    };
  }
  if (lower.includes('adult_only')) {
    return {
      code: 'adult_only',
      message: 'This perk is available for 18+ members only.',
      isInsufficientGems: false,
    };
  }
  if (lower.includes('already_owned')) {
    return {
      code: 'already_owned',
      message: 'You already own this cosmetic item ✓',
      isInsufficientGems: false,
    };
  }
  if (lower.includes('invalid_target')) {
    return {
      code: 'invalid_target',
      message: 'Please select an eligible active post or story.',
      isInsufficientGems: false,
    };
  }
  if (lower.includes('not_found')) {
    return {
      code: 'not_found',
      message: 'Item not found in shop.',
      isInsufficientGems: false,
    };
  }
  return {
    code: 'unknown',
    message: 'Could not complete purchase right now. Please try again.',
    isInsufficientGems: false,
  };
}

function normalizeRingStyle(val: unknown): RingStyle | null {
  if (val === 'gold' || val === 'fire' || val === 'neon' || val === 'rainbow') {
    return val;
  }
  return null;
}

function normalizeWalletRow(row: Record<string, unknown>): WalletData {
  return {
    gems: Math.max(0, Number(row.gems ?? 0) || 0),
    xp: Math.max(0, Number(row.xp ?? 0) || 0),
    level: Math.max(1, Number(row.level ?? 1) || 1),
    discount_pct: Math.min(20, Math.max(0, Number(row.discount_pct ?? 0) || 0)),
    daily_streak: Math.max(0, Number(row.daily_streak ?? 0) || 0),
    can_claim_daily: Boolean(row.can_claim_daily),
    dating_boost_until: row.dating_boost_until ? String(row.dating_boost_until) : null,
    spotlight_until: row.spotlight_until ? String(row.spotlight_until) : null,
    see_likes_until: row.see_likes_until ? String(row.see_likes_until) : null,
    rewind_tokens: Math.max(0, Number(row.rewind_tokens ?? 0) || 0),
    ring_style: normalizeRingStyle(row.ring_style),
    custom_title: row.custom_title ? String(row.custom_title) : null,
    owned: Array.isArray(row.owned) ? row.owned.map(String) : [],
  };
}

export function useWallet() {
  const { user, refreshProfile } = useAuth();

  const cachedInit = user
    ? getCached<WalletData>(`wallet_${user.id}`, WALLET_CACHE_MAX_AGE)
    : null;

  const [wallet, setWallet] = useState<WalletData | null>(() => cachedInit);
  const [loading, setLoading] = useState<boolean>(() => Boolean(user) && !cachedInit);
  const [error, setError] = useState<string | null>(null);

  const fetchWallet = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setWallet(null);
      setLoading(false);
      return null;
    }

    setError(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc('my_wallet');
      if (rpcErr) throw rpcErr;

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        setLoading(false);
        return null;
      }

      const normalized = normalizeWalletRow(row as Record<string, unknown>);
      setWallet(normalized);
      setCached(`wallet_${user.id}`, normalized);
      updateProfileStyleCache(user.id, {
        ring_style: normalized.ring_style,
        custom_title: normalized.custom_title,
      });
      return normalized;
    } catch {
      setError('Could not load your Gems wallet right now.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setWallet(null);
      setLoading(false);
      return;
    }
    const cached = getCached<WalletData>(`wallet_${user.id}`, WALLET_CACHE_MAX_AGE);
    if (cached) {
      setWallet(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    void fetchWallet();
  }, [fetchWallet, user]);

  useEffect(() => {
    const onRefresh = () => {
      void fetchWallet();
    };
    window.addEventListener('tc:wallet-refresh', onRefresh);
    window.addEventListener('tc:xp-refresh', onRefresh);
    return () => {
      window.removeEventListener('tc:wallet-refresh', onRefresh);
      window.removeEventListener('tc:xp-refresh', onRefresh);
    };
  }, [fetchWallet]);

  const claimDaily = useCallback(async (): Promise<ClaimDailyResult> => {
    if (!user || !isSupabaseConfigured) {
      throw new Error('Sign in required');
    }

    const { data, error: rpcErr } = await supabase.rpc('claim_daily');
    if (rpcErr) throw rpcErr;

    const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
    const result: ClaimDailyResult = {
      gems_gained: Math.max(0, Number(row?.gems_gained ?? 0) || 0),
      streak: Math.max(1, Number(row?.streak ?? 1) || 1),
      already_claimed: Boolean(row?.already_claimed),
    };

    await fetchWallet();
    notifyWalletRefresh();
    return result;
  }, [fetchWallet, user]);

  const buyItem = useCallback(
    async (item: string, target?: string | null): Promise<number> => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Sign in required');
      }

      const params: { item: string; target?: string | null } = { item };
      if (target && target.trim()) {
        params.target = target.trim();
      } else {
        params.target = null;
      }

      const { data, error: rpcErr } = await supabase.rpc('buy_item', params);
      if (rpcErr) {
        throw rpcErr;
      }

      const nextBalance =
        typeof data === 'number'
          ? data
          : Number((Array.isArray(data) ? data[0] : data) ?? 0);

      await fetchWallet();
      notifyWalletRefresh();
      return nextBalance;
    },
    [fetchWallet, user]
  );

  const equipRing = useCallback(
    async (slug: RingStyle | null): Promise<void> => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Sign in required');
      }

      const { error: rpcErr } = await supabase.rpc('equip_ring', {
        slug: slug ?? null,
      });
      if (rpcErr) throw rpcErr;

      updateProfileStyleCache(user.id, { ring_style: slug });
      await fetchWallet();
      await refreshProfile();
      notifyWalletRefresh();
    },
    [fetchWallet, refreshProfile, user]
  );

  const setCustomTitle = useCallback(
    async (title: string | null): Promise<void> => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Sign in required');
      }

      const trimmed = title ? title.trim() : '';
      if (trimmed.length > 0 && (trimmed.length < 2 || trimmed.length > 20)) {
        throw new Error('Title must be between 2 and 20 characters.');
      }

      const { error: rpcErr } = await supabase.rpc('set_title', {
        t: trimmed || null,
      });
      if (rpcErr) throw rpcErr;

      updateProfileStyleCache(user.id, { custom_title: trimmed || null });
      await fetchWallet();
      await refreshProfile();
      notifyWalletRefresh();
    },
    [fetchWallet, refreshProfile, user]
  );

  return {
    wallet,
    loading,
    error,
    refreshWallet: fetchWallet,
    claimDaily,
    buyItem,
    equipRing,
    setCustomTitle,
  };
}

export function useShopItems() {
  const cachedInit = getCached<ShopItem[]>('shop_items_v1', 5 * 60 * 1000);
  const [items, setItems] = useState<ShopItem[]>(() => cachedInit ?? []);
  const [loading, setLoading] = useState<boolean>(!cachedInit);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setItems([]);
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('shop_items')
        .select('id, name, description, emoji, price, kind, adult_only, min_level, sort')
        .order('sort', { ascending: true });

      if (fetchErr) throw fetchErr;
      const normalized: ShopItem[] = ((data ?? []) as Array<Record<string, unknown>>).map(
        (row) => ({
          id: String(row.id),
          name: String(row.name ?? ''),
          description: String(row.description ?? ''),
          emoji: String(row.emoji ?? '✨'),
          price: Math.max(0, Number(row.price ?? 0) || 0),
          kind:
            row.kind === 'cosmetic' || row.kind === 'consumable' ? row.kind : 'boost',
          adult_only: Boolean(row.adult_only),
          min_level: Math.max(1, Number(row.min_level ?? 1) || 1),
          sort: Number(row.sort ?? 0) || 0,
        })
      );
      setItems(normalized);
      setCached('shop_items_v1', normalized);
    } catch {
      setError('Could not load shop items right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  return { items, loading, error, refresh: loadItems };
}
