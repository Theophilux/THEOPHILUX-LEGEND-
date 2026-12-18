import { LogOut, Search, Settings as SettingsIcon, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useIsAdultUser } from '../hooks/useDating';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { useProfileStyle } from '../hooks/useProfileStyles';
import { useToast } from '../hooks/useToast';
import { useXP } from '../hooks/useXP';
import { getBadgeCounts, subscribeBadgeCounts } from '../lib/cache';
import {
  FEATURE_GROUPS_ORDER,
  FEATURE_LIST,
  getRecentFeatureIds,
  recordRecentFeatureId,
  type FeatureTileDefinition,
} from '../lib/featureList';
import { AvatarRing } from './AvatarRing';
import { GemsChip } from './GemsChip';
import { GradientButton } from './GradientButton';
import { TitleChip } from './TitleChip';
import { VerifiedBadge } from './VerifiedBadge';

interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  onOpenCloseFriends: () => void;
  onOpenInviteFriends: () => void;
}

export function MoreSheet({
  open,
  onClose,
  onOpenCloseFriends,
  onOpenInviteFriends,
}: MoreSheetProps) {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const { ready: adultReady, isAdult } = useIsAdultUser();
  const { isAdmin } = useIsAdmin();
  const { xp, levelInfo } = useXP();
  const myStyle = useProfileStyle(user?.id, {
    ring_style: profile?.ring_style,
    custom_title: profile?.custom_title,
  });
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentFeatureIds());
  const [badges, setBadges] = useState(() => getBadgeCounts());
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const pushedHistoryRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const touchStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  useEffect(() => {
    setBadges(getBadgeCounts());
    return subscribeBadgeCounts(setBadges);
  }, []);

  useEffect(() => {
    if (open) {
      setRecentIds(getRecentFeatureIds());
      setQuery('');
      setLogoutConfirmOpen(false);
    }
  }, [open]);

  const dismiss = useCallback((popHistory = true) => {
    setDragOffsetY(0);
    if (popHistory && pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
    } else {
      pushedHistoryRef.current = false;
    }
    onCloseRef.current();
  }, []);

  const navigateFromSheet = useCallback(
    (to: string) => {
      const replaceCurrent = pushedHistoryRef.current;
      pushedHistoryRef.current = false;
      setDragOffsetY(0);
      onCloseRef.current();
      navigate(to, { replace: replaceCurrent });
    },
    [navigate]
  );

  useEffect(() => {
    if (!open) return;
    window.history.pushState({ tcSheet: 'more' }, '');
    pushedHistoryRef.current = true;

    const handlePopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        setDragOffsetY(0);
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [open]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const scrollTop = scrollContainerRef.current?.scrollTop ?? 0;
    if (scrollTop <= 2) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const scrollTop = scrollContainerRef.current?.scrollTop ?? 0;
    if (scrollTop > 2) {
      touchStartYRef.current = null;
      setDragOffsetY(0);
      return;
    }
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy > 0) {
      setDragOffsetY(dy);
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetY > 96) {
      dismiss(true);
    } else {
      setDragOffsetY(0);
    }
    touchStartYRef.current = null;
  };

  const handleHeaderDragTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0].clientY;
  };

  const visibleFeatures = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FEATURE_LIST.filter((tile) => {
      // Strictly hide 18+ Dating from non-adults
      if (tile.adultOnly && !(adultReady && isAdult)) {
        return false;
      }
      // Strictly hide Admin from non-admins
      if (tile.adminOnly && !isAdmin) {
        return false;
      }
      if (!q) return true;
      return (
        tile.label.toLowerCase().includes(q) ||
        tile.group.toLowerCase().includes(q) ||
        (tile.keywords?.some((kw) => kw.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [adultReady, isAdmin, isAdult, query]);

  const groupedSections = useMemo(() => {
    return FEATURE_GROUPS_ORDER.map((group) => ({
      group,
      items: visibleFeatures.filter((t) => t.group === group),
    })).filter((section) => section.items.length > 0);
  }, [visibleFeatures]);

  const recentTiles = useMemo(() => {
    if (query.trim()) return [];
    const byId = new Map(visibleFeatures.map((t) => [t.id, t]));
    return recentIds
      .map((id) => byId.get(id))
      .filter((t): t is FeatureTileDefinition => Boolean(t && t.exists));
  }, [query, recentIds, visibleFeatures]);

  const getTileBadgeCount = (tile: FeatureTileDefinition): number => {
    if (tile.badgeKey === 'notifications') return badges.unreadNotifications;
    if (tile.badgeKey === 'dares') return badges.pendingDares;
    if (tile.badgeKey === 'followRequests') return badges.pendingFollowRequests;
    return 0;
  };

  const handleTileTap = (tile: FeatureTileDefinition) => {
    if (!tile.exists) {
      showToast(`${tile.label} is coming soon!`, 'info');
      return;
    }

    const updated = recordRecentFeatureId(tile.id);
    setRecentIds(updated);

    if (tile.route) {
      navigateFromSheet(tile.route);
      return;
    }

    if (tile.action === 'close_friends') {
      dismiss(true);
      window.setTimeout(() => onOpenCloseFriends(), 80);
      return;
    }

    if (tile.action === 'invite_friends') {
      dismiss(true);
      window.setTimeout(() => onOpenInviteFriends(), 80);
    }
  };

  const handleConfirmLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await signOut();
      pushedHistoryRef.current = false;
      setLogoutConfirmOpen(false);
      onClose();
      navigate('/', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const displayName =
    profile?.display_name || user?.user_metadata?.display_name || 'Theophilux Member';
  const username = profile?.username || user?.user_metadata?.username || 'member';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => dismiss(true)}
          role="dialog"
          aria-modal="true"
          aria-label="More features menu"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: dragOffsetY }}
            exit={{ y: '100%' }}
            transition={{ duration: dragOffsetY > 0 ? 0 : 0.26, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[93dvh] max-h-[93dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] shadow-2xl overflow-hidden"
          >
            {/* Top Handle + Search Header (always swipeable down) */}
            <div
              onTouchStart={handleHeaderDragTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className="shrink-0 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 pt-2.5 pb-3 border-b border-black/6 dark:border-white/8 space-y-2.5"
            >
              <div className="flex justify-center">
                <span className="h-1.5 w-12 rounded-full bg-black/20 dark:bg-white/25" />
              </div>

              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold tracking-tight text-[#111118] dark:text-white">
                  Explore Menu
                </h2>
                <button
                  type="button"
                  onClick={() => dismiss(true)}
                  aria-label="Close menu"
                  className="flex h-11 w-11 -mr-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Search box */}
              <div className="flex items-center rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]">
                <Search size={16} className="shrink-0 text-[#76768C]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search features…"
                  aria-label="Search features"
                  className="w-full min-h-[44px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-[#76768C] hover:text-[#111118] dark:hover:text-white cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Content */}
            <div
              ref={scrollContainerRef}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 pb-safe space-y-5"
            >
              {/* Top Profile + Level XP Card + GemsChip */}
              <div className="flex items-center gap-2 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3">
                <button
                  type="button"
                  onClick={() => navigateFromSheet('/profile')}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  <AvatarRing
                    src={profile?.avatar_url}
                    name={displayName}
                    size="md"
                    ringStyle={myStyle.ring_style}
                    fallbackBrandRing
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <p className="truncate font-display text-sm font-bold text-[#111118] dark:text-white">
                        {displayName}
                      </p>
                      {profile?.is_verified && <VerifiedBadge size={14} />}
                    </div>
                    {myStyle.custom_title && <TitleChip title={myStyle.custom_title} />}
                    <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                      @{username}
                    </p>
                    <div className="space-y-1 pt-0.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-[#EC4899]">
                          {levelInfo.emoji} Lv.{levelInfo.level} · {levelInfo.name}
                        </span>
                        <span className="text-[#76768C] dark:text-[#9898B0] tabular-nums">
                          {xp} XP
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                        <div
                          style={{ width: `${levelInfo.progressPercent}%` }}
                          className="h-full rounded-full bg-brand-gradient transition-all duration-300"
                        />
                      </div>
                    </div>
                  </div>
                </button>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  <GemsChip onAfterNavigate={() => navigateFromSheet('/shop')} />
                  <button
                    type="button"
                    onClick={() => navigateFromSheet('/settings')}
                    aria-label="Open Settings"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] text-[#525266] dark:text-[#B4B4C7] hover:text-[#111118] dark:hover:text-white cursor-pointer"
                  >
                    <SettingsIcon size={17} />
                  </button>
                </div>
              </div>

              {/* Recently Used Row */}
              {recentTiles.length > 0 && (
                <section className="space-y-2">
                  <h3 className="px-0.5 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                    Recently used
                  </h3>
                  <div className="grid grid-cols-3 gap-2.5">
                    {recentTiles.map((tile) => (
                      <FeatureTileButton
                        key={`recent-${tile.id}`}
                        tile={tile}
                        badgeCount={getTileBadgeCount(tile)}
                        onTap={handleTileTap}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Grouped Feature Tiles */}
              {groupedSections.length === 0 ? (
                <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center">
                  <p className="text-sm font-semibold text-[#525266] dark:text-[#B4B4C7]">
                    No features match &ldquo;{query.trim()}&rdquo;
                  </p>
                </div>
              ) : (
                groupedSections.map((section) => (
                  <section key={section.group} className="space-y-2">
                    <h3 className="px-0.5 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                      {section.group}
                    </h3>
                    <div className="grid grid-cols-3 gap-2.5">
                      {section.items.map((tile) => (
                        <FeatureTileButton
                          key={tile.id}
                          tile={tile}
                          badgeCount={getTileBadgeCount(tile)}
                          onTap={handleTileTap}
                        />
                      ))}
                    </div>
                  </section>
                ))
              )}

              {/* Log Out + Version Footer */}
              <div className="pt-2 pb-4 space-y-3">
                <button
                  type="button"
                  onClick={() => setLogoutConfirmOpen(true)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/8 px-4 text-sm font-bold text-rose-500 hover:bg-rose-500/15 transition-colors cursor-pointer"
                >
                  <LogOut size={17} />
                  <span>Log out</span>
                </button>
                <p className="text-center text-[11px] font-medium text-[#76768C] dark:text-[#8E8EA8]">
                  Theophilux Connect · v1.0.0
                </p>
              </div>
            </div>
          </motion.div>

          {/* Log out confirmation modal */}
          {logoutConfirmOpen && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                setLogoutConfirmOpen(false);
              }}
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[340px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
              >
                <div className="space-y-1 text-center">
                  <h3 className="font-display text-base font-bold text-[#111118] dark:text-white">
                    Log out of Theophilux?
                  </h3>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                    You can always sign back in anytime.
                  </p>
                </div>
                <div className="flex gap-2.5">
                  <GradientButton
                    variant="secondary"
                    onClick={() => setLogoutConfirmOpen(false)}
                  >
                    Cancel
                  </GradientButton>
                  <button
                    type="button"
                    disabled={loggingOut}
                    onClick={handleConfirmLogout}
                    className="min-h-[48px] flex-1 rounded-full bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                  >
                    {loggingOut ? 'Logging out...' : 'Log out'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FeatureTileButton({
  tile,
  badgeCount,
  onTap,
}: {
  tile: FeatureTileDefinition;
  badgeCount: number;
  onTap: (tile: FeatureTileDefinition) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onTap(tile)}
      className={`relative flex min-h-[82px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-2.5 text-center transition-transform active:scale-95 cursor-pointer ${
        tile.exists
          ? 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] hover:border-[#EC4899]/40'
          : 'border-black/5 dark:border-white/6 bg-black/[0.03] dark:bg-white/[0.03] opacity-55'
      }`}
    >
      {!tile.exists && (
        <span className="absolute top-1.5 right-1.5 rounded-md bg-black/10 dark:bg-white/12 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#525266] dark:text-[#B4B4C7]">
          Soon
        </span>
      )}

      {tile.exists && badgeCount > 0 && (
        <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold leading-none text-white tabular-nums">
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      )}

      <span className="text-2xl leading-none" aria-hidden="true">
        {tile.emoji}
      </span>
      <span className="w-full truncate text-xs font-semibold leading-tight text-[#111118] dark:text-[#F5F5FA]">
        {tile.label}
      </span>
    </button>
  );
}
