import { ArrowLeft, Hash, Layers, Loader2, Play } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { CommentsSheet } from '../components/CommentsSheet';
import { MobileShell } from '../components/MobileShell';
import { PostCard } from '../components/PostCard';
import { useAuth } from '../hooks/useAuth';
import { usePostMusicMap } from '../hooks/useContentMusic';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FeedPost } from '../lib/types';

const PAGE_SIZE = 18;

export function Hashtag() {
  const { tag = '' } = useParams<{ tag: string }>();
  const cleanTag = decodeURIComponent(tag).replace(/^#/, '').toLowerCase();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [activeCommentsPost, setActiveCommentsPost] = useState<FeedPost | null>(null);

  const skipRef = useRef(0);
  const hashtagPostIds = useMemo(
    () => (viewerIndex !== null ? posts.map((p) => p.id) : []),
    [posts, viewerIndex]
  );
  const { musicMap, refreshPostMusic, removePostMusicLocal } = usePostMusicMap(hashtagPostIds);

  const fetchHashtagPosts = useCallback(
    async (skip: number, append: boolean) => {
      if (!cleanTag || !isSupabaseConfigured) {
        setLoading(false);
        setHasMore(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const { data, error } = await supabase.rpc('hashtag_posts', {
          t: cleanTag,
          lim: PAGE_SIZE,
          skip,
        });
        if (error) throw error;
        const rows = (Array.isArray(data) ? data : []) as FeedPost[];
        setHasMore(rows.length === PAGE_SIZE);
        skipRef.current = skip + rows.length;
        setPosts((prev) => {
          if (!append) return rows;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...rows.filter((p) => !seen.has(p.id))];
        });
      } catch {
        setHasMore(false);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [cleanTag]
  );

  useEffect(() => {
    skipRef.current = 0;
    setHasMore(true);
    fetchHashtagPosts(0, false);
  }, [fetchHashtagPosts]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!hasMore || loading || loadingMore) return;
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchHashtagPosts(skipRef.current, true);
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [fetchHashtagPosts, hasMore, loading, loadingMore]);

  useEffect(() => {
    if (viewerIndex === null) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById(`hashtag-viewer-post-${viewerIndex}`);
      target?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [viewerIndex]);

  const handleToggleLike = async (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target || !user || !isSupabaseConfigured) return;
    const nextLiked = !target.liked_by_me;
    const delta = nextLiked ? 1 : -1;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, liked_by_me: nextLiked, likes_count: Math.max(0, p.likes_count + delta) }
          : p
      )
    );
    try {
      if (nextLiked) {
        await supabase.from('post_likes').insert({ post_id: postId, user_id: user.id });
      } else {
        await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', user.id);
      }
    } catch {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, liked_by_me: target.liked_by_me, likes_count: target.likes_count }
            : p
        )
      );
    }
  };

  const handleToggleSave = async (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target || !user || !isSupabaseConfigured) return;
    const nextSaved = !target.saved_by_me;
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, saved_by_me: nextSaved } : p))
    );
    try {
      if (nextSaved) {
        await supabase.from('saved_posts').insert({ user_id: user.id, post_id: postId });
        showToast('Saved to bookmarks 🔖', 'success');
      } else {
        await supabase.from('saved_posts').delete().eq('user_id', user.id).eq('post_id', postId);
        showToast('Removed from saved', 'info');
      }
    } catch {
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, saved_by_me: target.saved_by_me } : p))
      );
    }
  };

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="text-center">
            <h1 className="font-display text-base font-extrabold">#{cleanTag}</h1>
            <p className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
              {posts.length} {posts.length === 1 ? 'post' : 'posts'}
              {hasMore ? '+' : ''}
            </p>
          </div>
          <div className="w-11" aria-hidden="true" />
        </header>

        {/* Tag Hero Strip */}
        <div className="flex items-center gap-3 border-b border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] px-4 py-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow">
            <Hash size={26} />
          </div>
          <div>
            <p className="font-display text-lg font-extrabold">#{cleanTag}</p>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Explore posts tagged with #{cleanTag} on Theophilux Connect
            </p>
          </div>
        </div>

        <main className="flex-1">
          {loading ? (
            <div className="grid grid-cols-3 gap-0.5 pt-0.5">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="aspect-square animate-pulse bg-black/8 dark:bg-white/8" />
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="m-5 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-2">
              <p className="font-display text-base font-bold">No posts for #{cleanTag} yet</p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                Be the first to drop a post with #{cleanTag}!
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-0.5">
                {posts.map((post, idx) => {
                  const isMulti = Array.isArray(post.media) && post.media.length > 1;
                  const isVid =
                    post.is_reel ||
                    (Array.isArray(post.media) && post.media[0]?.kind === 'video') ||
                    post.media_url.includes('video');
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => setViewerIndex(idx)}
                      className="group relative aspect-square overflow-hidden bg-black/10 dark:bg-white/5 cursor-pointer"
                    >
                      <img
                        src={post.media_url}
                        alt={post.caption || `Post by @${post.username}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {(isMulti || isVid) && (
                        <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                          {isVid ? (
                            <Play size={12} className="fill-white ml-0.5" />
                          ) : (
                            <Layers size={12} />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div ref={sentinelRef} className="py-5 flex items-center justify-center">
                {loadingMore && <Loader2 className="h-5 w-5 animate-spin text-[#EC4899]" />}
              </div>
            </>
          )}
        </main>
      </div>

      {viewerIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`#${cleanTag} posts`}
          className="fixed inset-0 z-40 flex flex-col bg-[#F6F6FA] dark:bg-[#0B0B12]"
        >
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-black/6 dark:border-white/8 px-4">
            <button
              type="button"
              onClick={() => setViewerIndex(null)}
              className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h2 className="font-display text-base font-bold">#{cleanTag}</h2>
            <div className="w-11" aria-hidden="true" />
          </header>

          <div className="flex-1 overflow-y-auto pb-10">
            {posts.map((post, idx) => (
              <div key={post.id} id={`hashtag-viewer-post-${idx}`}>
                <PostCard
                  post={post}
                  musicAttachment={musicMap[post.id] ?? null}
                  onMusicUpdated={refreshPostMusic}
                  onMusicRemoved={removePostMusicLocal}
                  onToggleLike={handleToggleLike}
                  onToggleSave={handleToggleSave}
                  onOpenComments={setActiveCommentsPost}
                  onPostUpdated={(id, patch) =>
                    setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
                  }
                  onDeletePost={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                  onUserBlocked={(blockedId) =>
                    setPosts((prev) => prev.filter((p) => p.user_id !== blockedId))
                  }
                  onNotInterested={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence>
        {activeCommentsPost && (
          <CommentsSheet
            post={activeCommentsPost}
            onClose={() => setActiveCommentsPost(null)}
            onCommentCountChange={(postId, delta) =>
              setPosts((prev) =>
                prev.map((p) =>
                  p.id === postId
                    ? { ...p, comments_count: Math.max(0, p.comments_count + delta) }
                    : p
                )
              )
            }
          />
        )}
      </AnimatePresence>

      <BottomNav />
    </MobileShell>
  );
}
