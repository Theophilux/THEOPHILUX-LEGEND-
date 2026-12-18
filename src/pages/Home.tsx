import { ArrowUp, Heart, Loader2, RefreshCw, Send } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { CommentsSheet } from '../components/CommentsSheet';
import { GradientButton } from '../components/GradientButton';
import { LiveTournamentBanner } from '../components/LiveTournamentBanner';
import { Logo } from '../components/Logo';
import { MobileShell } from '../components/MobileShell';
import { PostCard } from '../components/PostCard';
import { StoriesRow } from '../components/StoriesRow';
import { StoryViewer } from '../components/StoryViewer';
import { usePostMusicMap } from '../hooks/useContentMusic';
import { useConversations } from '../hooks/useConversations';
import { useFeed, type FeedTab } from '../hooks/useFeed';
import { useNotifications } from '../hooks/useNotifications';
import type { FeedPost, StoryGroup } from '../lib/types';

export function Home() {
  const navigate = useNavigate();
  const { unreadCount } = useNotifications();

  const [tab, setTab] = useState<FeedTab>('for_you');
  const {
    posts,
    loading,
    loadingMore,
    refreshing,
    hasMore,
    error,
    hasNewPosts,
    refresh,
    loadMore,
    toggleLike,
    toggleSave,
    updatePostLocal,
    hidePostLocal,
    deletePost,
    removePostsByUser,
    incrementCommentCount,
  } = useFeed(tab);

  const [storyViewerState, setStoryViewerState] = useState<{
    groups: StoryGroup[];
    startIndex: number;
  } | null>(null);
  const [storiesRefreshTick, setStoriesRefreshTick] = useState(0);
  const [activeCommentsPost, setActiveCommentsPost] = useState<FeedPost | null>(null);
  const { totalUnread } = useConversations();
  const postIds = useMemo(() => posts.map((p) => p.id), [posts]);
  const { musicMap, refreshPostMusic, removePostMusicLocal } = usePostMusicMap(postIds);

  useEffect(() => {
    const onStoriesRefresh = () => setStoriesRefreshTick((n) => n + 1);
    window.addEventListener('tc:stories-refresh', onStoriesRefresh);
    return () => window.removeEventListener('tc:stories-refresh', onStoriesRefresh);
  }, []);

  const touchStartYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '260px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore, loading]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (window.scrollY <= 2) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || refreshing) return;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy > 0 && window.scrollY <= 2) {
      setPullDistance(Math.min(76, dy * 0.45));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (pullDistance >= 52 && !refreshing) {
      refresh();
      setStoriesRefreshTick((n) => n + 1);
    }
    touchStartYRef.current = null;
    setPullDistance(0);
  };

  const handleTapNewPosts = async () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await refresh();
  };

  return (
    <MobileShell withBottomNavPadding>
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="flex flex-1 flex-col"
      >
        {/* Sticky Top Bar (Instagram Style) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-4 backdrop-blur-md">
          <div
            className="flex items-center gap-1 cursor-pointer"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <Logo size="sm" />
          </div>

          <div className="flex items-center gap-0.5">
            {/* Notifications Heart with Realtime Unread Badge */}
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
              className="relative flex h-11 w-11 items-center justify-center rounded-full text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Heart size={23} />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold leading-none text-white shadow-sm tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* Direct Messages */}
            <button
              type="button"
              onClick={() => navigate('/chats')}
              aria-label="Direct messages"
              className="relative flex h-11 w-11 items-center justify-center rounded-full text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Send size={22} className="-rotate-12" />
              {totalUnread > 0 && (
                <span className="absolute top-1.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-gradient px-1 text-[9.5px] font-bold leading-none text-white shadow-sm tabular-nums">
                  {totalUnread > 99 ? '99+' : totalUnread}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Realtime "New posts ↑" Floating Pill */}
        <AnimatePresence>
          {hasNewPosts && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              onClick={handleTapNewPosts}
              className="fixed top-16 left-1/2 z-30 flex min-h-[38px] -translate-x-1/2 items-center gap-1.5 rounded-full bg-brand-gradient px-4 py-1.5 text-xs font-bold text-white shadow-brand-glow cursor-pointer"
            >
              <ArrowUp size={14} strokeWidth={2.6} />
              <span>New posts</span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Pull-to-refresh visual indicator */}
        {(pullDistance > 8 || refreshing) && (
          <div
            style={{ height: refreshing ? 44 : pullDistance }}
            className="flex items-center justify-center overflow-hidden text-xs font-medium text-[#EC4899] transition-all"
          >
            <Loader2 size={18} className="animate-spin mr-2" />
            <span>{refreshing ? 'Refreshing feed...' : 'Release to refresh'}</span>
          </div>
        )}

        {/* Stories Row */}
        <StoriesRow
          refreshTrigger={storiesRefreshTick}
          onOpenStories={(groups, startIndex) =>
            setStoryViewerState({ groups, startIndex })
          }
        />

        {/* Live Super Tournament Banner */}
        <LiveTournamentBanner />

        {/* Feed Tabs: For You | Following */}
        <div
          role="tablist"
          aria-label="Feed filter"
          className="grid grid-cols-2 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA] dark:bg-[#0B0B12]"
        >
          {(
            [
              { id: 'for_you', label: 'For You' },
              { id: 'following', label: 'Following' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`relative flex min-h-[46px] items-center justify-center text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-[#111118] dark:text-white'
                    : 'text-[#76768C] dark:text-[#8E8EA8] hover:text-[#111118] dark:hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-6 right-6 h-[2.5px] rounded-full bg-brand-gradient" />
                )}
              </button>
            );
          })}
        </div>

        {/* Feed Body */}
        <main className="flex-1">
          {loading ? (
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {Array.from({ length: 2 }).map((_, idx) => (
                <div key={idx} className="p-4 space-y-3 animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-black/8 dark:bg-white/10" />
                    <div className="space-y-1.5">
                      <div className="h-3 w-28 rounded bg-black/8 dark:bg-white/10" />
                      <div className="h-2.5 w-20 rounded bg-black/6 dark:bg-white/8" />
                    </div>
                  </div>
                  <div className="aspect-[4/5] w-full rounded-2xl bg-black/8 dark:bg-white/8" />
                  <div className="h-3 w-24 rounded bg-black/8 dark:bg-white/10" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="m-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={refresh}>
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw size={15} />
                  <span>Retry</span>
                </span>
              </GradientButton>
            </div>
          ) : posts.length === 0 ? (
            <div className="m-5 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-4">
              <p className="font-display text-lg font-bold">
                {tab === 'following'
                  ? 'Follow some Theophilux friends to fill your feed 🔥'
                  : 'No posts yet — drop the first vibe ✨'}
              </p>
              <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
                {tab === 'following'
                  ? 'Explore friends across all 47 counties and follow them to see their posts here.'
                  : 'Snap a photo or share a moment with the squad.'}
              </p>
              <div className="pt-1 flex justify-center">
                <GradientButton
                  fullWidth={false}
                  onClick={() => navigate(tab === 'following' ? '/explore' : '/add')}
                >
                  {tab === 'following' ? 'Explore friends' : 'Create post'}
                </GradientButton>
              </div>
            </div>
          ) : (
            <div>
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  musicAttachment={musicMap[post.id] ?? null}
                  onMusicUpdated={refreshPostMusic}
                  onMusicRemoved={removePostMusicLocal}
                  onToggleLike={toggleLike}
                  onToggleSave={toggleSave}
                  onOpenComments={setActiveCommentsPost}
                  onPostUpdated={updatePostLocal}
                  onDeletePost={deletePost}
                  onUserBlocked={removePostsByUser}
                  onNotInterested={hidePostLocal}
                />
              ))}

              <div ref={sentinelRef} className="py-6 flex items-center justify-center">
                {loadingMore ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#EC4899]" />
                ) : !hasMore ? (
                  <p className="text-xs text-[#76768C] dark:text-[#8E8EA8]">
                    You&apos;re all caught up 🔥
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </main>
      </div>

      {!storyViewerState && <BottomNav />}

      {storyViewerState && (
        <StoryViewer
          groups={storyViewerState.groups}
          initialGroupIndex={storyViewerState.startIndex}
          onClose={() => {
            setStoryViewerState(null);
            setStoriesRefreshTick((n) => n + 1);
          }}
          onStoryDeleted={() => setStoriesRefreshTick((n) => n + 1)}
        />
      )}

      <AnimatePresence>
        {activeCommentsPost && (
          <CommentsSheet
            post={activeCommentsPost}
            onClose={() => setActiveCommentsPost(null)}
            onCommentCountChange={incrementCommentCount}
          />
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
