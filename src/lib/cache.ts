const memoryCache = new Map<string, { value: unknown; savedAt: number }>();
const STORAGE_PREFIX = 'tc_cache_v1_';

export function getCached<T>(key: string, maxAgeMs = 5 * 60 * 1000): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem) {
    if (now - mem.savedAt <= maxAgeMs) {
      return mem.value as T;
    }
  }

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { value: T; savedAt: number };
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (now - parsed.savedAt > maxAgeMs) return null;
    memoryCache.set(key, parsed);
    return parsed.value;
  } catch {
    return null;
  }
}

export function setCached<T>(key: string, value: T): void {
  const entry = { value, savedAt: Date.now() };
  memoryCache.set(key, entry);

  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function clearAllCaches(): void {
  memoryCache.clear();
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

// Lightweight shared badge store so BottomNav & MoreSheet stay in sync at 0ms
export interface AppBadgeCounts {
  unreadChats: number;
  unreadNotifications: number;
  pendingDares: number;
  pendingFollowRequests: number;
}

let badgeCounts: AppBadgeCounts = {
  unreadChats: 0,
  unreadNotifications: 0,
  pendingDares: 0,
  pendingFollowRequests: 0,
};

const badgeListeners = new Set<(next: AppBadgeCounts) => void>();

export function getBadgeCounts(): AppBadgeCounts {
  return badgeCounts;
}

export function updateBadgeCounts(patch: Partial<AppBadgeCounts>): void {
  const next: AppBadgeCounts = {
    unreadChats: patch.unreadChats ?? badgeCounts.unreadChats,
    unreadNotifications: patch.unreadNotifications ?? badgeCounts.unreadNotifications,
    pendingDares: patch.pendingDares ?? badgeCounts.pendingDares,
    pendingFollowRequests: patch.pendingFollowRequests ?? badgeCounts.pendingFollowRequests,
  };
  if (
    next.unreadChats === badgeCounts.unreadChats &&
    next.unreadNotifications === badgeCounts.unreadNotifications &&
    next.pendingDares === badgeCounts.pendingDares &&
    next.pendingFollowRequests === badgeCounts.pendingFollowRequests
  ) {
    return;
  }
  badgeCounts = next;
  badgeListeners.forEach((fn) => fn(next));

  if (typeof navigator !== 'undefined') {
    const total =
      next.unreadChats +
      next.unreadNotifications +
      next.pendingDares +
      next.pendingFollowRequests;
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    try {
      if (total > 0 && typeof nav.setAppBadge === 'function') {
        void nav.setAppBadge(total).catch(() => {});
      } else if (total === 0 && typeof nav.clearAppBadge === 'function') {
        void nav.clearAppBadge().catch(() => {});
      }
    } catch {
      // ignore unsupported badge API errors
    }
  }
}

export function subscribeBadgeCounts(listener: (next: AppBadgeCounts) => void): () => void {
  badgeListeners.add(listener);
  return () => {
    badgeListeners.delete(listener);
  };
}

export function buildAppShareUrl(path: string): string {
  if (typeof window === 'undefined') return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${window.location.origin}/#${normalized}`;
}
