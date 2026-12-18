import { useCallback, useEffect, useRef, useState } from 'react';
import { getCached, setCached } from '../lib/cache';
import { CURATED_FEED_POSTS } from '../lib/feedSeedData';
import { deleteMedia } from '../lib/mediaDelete';
import { getAllSeedFeedPosts } from '../lib/seedUsers200';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FeedPost } from '../lib/types';
import { useAuth } from './useAuth';
import { requestProfileStyles } from './useProfileStyles';
import { useToast } from './useToast';

export type FeedTab = 'for_you' | 'following';

const PAGE_SIZE = 10;
const FEED_CACHE_MAX_AGE = 5 * 60 * 1000;

const FEED_POST_SELECT =
  'id, user_id, class_id, media_url, media, caption, location, is_reel, comments_off, hide_likes, pinned, is_verified, saved_by_me, created_at, username, display_name, avatar_url, county, likes_count, comments_count, liked_by_me';

function getLocalFeedPosts(): FeedPost[] {
  try {
    const raw = localStorage.getItem('theophilux_user_posts');
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function useFeed(tab: FeedTab) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { showToast } = useToast();

  const cachedInit = userId
    ? getCached<FeedPost[]>(`feed_${userId}_${tab}`, FEED_CACHE_MAX_AGE)
    : null;

  const [posts, setPosts] = useState<FeedPost[]>(() => cachedInit ?? []);
  const [loading, setLoading] = useState(!cachedInit);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasNewPosts, setHasNewPosts] = useState(false);

  const pageRef = useRef(0);
  const postsRef = useRef<FeedPost[]>([]);
  postsRef.current = posts;

  const fetchPage = useCallback(
    async (pageIndex: number, mode: 'initial' | 'more' | 'refresh') => {
      if (!isSupabaseConfigured || !userId) {
        const localPosts = getLocalFeedPosts();
        const seedFallback = getAllSeedFeedPosts().slice(0, 30);
        const allFallback = [...localPosts, ...CURATED_FEED_POSTS, ...seedFallback];
        setPosts(allFallback);
        setLoading(false);
        setRefreshing(false);
        setHasMore(false);
        return;
      }

      const cachedFeed =
        mode === 'initial'
          ? getCached<FeedPost[]>(`feed_${userId}_${tab}`, FEED_CACHE_MAX_AGE)
          : null;

      if (mode === 'initial') {
        if (cachedFeed && cachedFeed.length > 0) {
          setPosts(cachedFeed);
          setLoading(false);
        } else if (postsRef.current.length === 0) {
          setLoading(true);
        }
      }
      if (mode === 'more') setLoadingMore(true);
      if (mode === 'refresh') setRefreshing(true);
      if (mode !== 'more') setError(null);

      try {
        const [{ data: blockRows }, followingRes] = await Promise.all([
          supabase.from('blocks').select('blocked_id').eq('blocker_id', userId),
          tab === 'following'
            ? supabase.from('follows').select('following_id').eq('follower_id', userId)
            : Promise.resolve({ data: null, error: null }),
        ]);

        const blockedIds = new Set((blockRows ?? []).map((b) => String(b.blocked_id)));

        let query = supabase
          .from('feed_posts')
          .select(FEED_POST_SELECT)
          .order('created_at', { ascending: false });

        if (tab === 'following') {
          const followingIds = (followingRes.data ?? []).map((f) => String(f.following_id));
          const allowedIds = Array.from(new Set([userId, ...followingIds])).filter(
            (id) => !blockedIds.has(id)
          );
          if (allowedIds.length === 0) {
            setPosts([]);
            setHasMore(false);
            return;
          }
          query = query.in('user_id', allowedIds);
        }

        const from = pageIndex * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const [{ data, error: fetchError }, boostedRes] = await Promise.all([
          query.range(from, to),
          pageIndex === 0 && tab === 'for_you'
            ? supabase.rpc('boosted_posts', { lim: 3 })
            : Promise.resolve({ data: null, error: null }),
        ]);

        if (fetchError) {
          throw fetchError;
        }

        const rawRows = (data ?? []) as FeedPost[];
        const cleanRows = rawRows.filter((row) => !blockedIds.has(row.user_id));

        const boostedRows: FeedPost[] =
          !boostedRes.error && Array.isArray(boostedRes.data)
            ? (boostedRes.data as FeedPost[])
                .filter((row) => !blockedIds.has(row.user_id))
                .map((row) => ({ ...row, is_boosted: true }))
            : [];

        setHasMore(rawRows.length === PAGE_SIZE);
        pageRef.current = pageIndex;

        const localPosts = getLocalFeedPosts();

        if (mode === 'more') {
          requestProfileStyles(cleanRows.map((p) => p.user_id));
          setPosts((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            const next = [...prev];
            for (const item of cleanRows) {
              if (!seen.has(item.id)) next.push(item);
            }
            return next;
          });
        } else {
          let combined = [...localPosts, ...boostedRows, ...cleanRows];
          if (combined.length === 0) {
            combined = [...CURATED_FEED_POSTS, ...getAllSeedFeedPosts().slice(0, 24)];
          }
          const seen = new Set<string>();
          const deduped: FeedPost[] = [];
          for (const item of combined) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              deduped.push(item);
            }
          }
          requestProfileStyles(deduped.map((p) => p.user_id));
          setPosts(deduped);
          setCached(`feed_${userId}_${tab}`, deduped.slice(0, PAGE_SIZE));
          setHasNewPosts(false);
        }
      } catch {
        if (postsRef.current.length === 0) {
          const localPosts = getLocalFeedPosts();
          const fallback = [...localPosts, ...CURATED_FEED_POSTS, ...getAllSeedFeedPosts().slice(0, 24)];
          setPosts(fallback);
        }
        if (mode === 'more') {
          showToast('Could not load more posts right now.', 'error');
        } else {
          setError(null);
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [tab, userId, showToast]
  );

  useEffect(() => {
    pageRef.current = 0;
    setHasMore(true);
    setHasNewPosts(false);
    fetchPage(0, 'initial');
  }, [fetchPage]);

  useEffect(() => {
    if (!isSupabaseConfigured || !userId) return;

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(`feed-posts-${tab}-${userId}-${uniqueId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => {
          const newId = payload.new?.id ? String(payload.new.id) : null;
          if (!newId) return;
          const alreadyExists = postsRef.current.some((p) => p.id === newId);
          if (!alreadyExists) {
            setHasNewPosts(true);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tab, userId]);

  const refresh = useCallback(async () => {
    await fetchPage(0, 'refresh');
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || refreshing || !hasMore) return;
    await fetchPage(pageRef.current + 1, 'more');
  }, [fetchPage, hasMore, loading, loadingMore, refreshing]);

  const toggleLike = useCallback(
    async (postId: string) => {
      const target = postsRef.current.find((p) => p.id === postId);
      if (!target) return;

      const nextLiked = !target.liked_by_me;
      const delta = nextLiked ? 1 : -1;

      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                liked_by_me: nextLiked,
                likes_count: Math.max(0, (p.likes_count ?? 0) + delta),
              }
            : p
        )
      );

      if (!user || !isSupabaseConfigured || postId.startsWith('seed-') || postId.startsWith('local-')) {
        return;
      }

      try {
        if (nextLiked) {
          const { error: likeErr } = await supabase
            .from('post_likes')
            .insert({ post_id: postId, user_id: user.id });
          if (likeErr) throw likeErr;
        } else {
          const { error: unlikeErr } = await supabase
            .from('post_likes')
            .delete()
            .eq('post_id', postId)
            .eq('user_id', user.id);
          if (unlikeErr) throw unlikeErr;
        }
      } catch (err) {
        const msg = String((err as { message?: string; code?: string })?.message ?? '');
        const code = String((err as { code?: string })?.code ?? '');
        if (postId.startsWith('b0000000-') && (code === '23503' || msg.toLowerCase().includes('foreign key'))) {
          return;
        }
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  liked_by_me: target.liked_by_me,
                  likes_count: target.likes_count,
                }
              : p
          )
        );
        showToast('Could not update like right now. Try again!', 'error');
      }
    },
    [user, showToast]
  );

  const toggleSave = useCallback(
    async (postId: string) => {
      const target = postsRef.current.find((p) => p.id === postId);
      if (!target) return;

      const nextSaved = !target.saved_by_me;
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, saved_by_me: nextSaved } : p))
      );

      if (!user || !isSupabaseConfigured || postId.startsWith('seed-') || postId.startsWith('local-')) {
        showToast(nextSaved ? 'Saved to bookmarks 🔖' : 'Removed from saved', 'info');
        return;
      }

      try {
        if (nextSaved) {
          const { error: saveErr } = await supabase
            .from('saved_posts')
            .insert({ user_id: user.id, post_id: postId });
          if (saveErr && !String(saveErr.message).toLowerCase().includes('duplicate')) {
            throw saveErr;
          }
          showToast('Saved to bookmarks 🔖', 'success');
        } else {
          const { error: unsaveErr } = await supabase
            .from('saved_posts')
            .delete()
            .eq('user_id', user.id)
            .eq('post_id', postId);
          if (unsaveErr) throw unsaveErr;
          showToast('Removed from saved', 'info');
        }
      } catch (err) {
        const msg = String((err as { message?: string; code?: string })?.message ?? '');
        const code = String((err as { code?: string })?.code ?? '');
        if (postId.startsWith('b0000000-') && (code === '23503' || msg.toLowerCase().includes('foreign key'))) {
          showToast(nextSaved ? 'Saved to bookmarks 🔖' : 'Removed from saved', 'info');
          return;
        }
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, saved_by_me: target.saved_by_me } : p
          )
        );
        showToast('Could not update saved state right now.', 'error');
      }
    },
    [showToast, user]
  );

  const updatePostLocal = useCallback((postId: string, patch: Partial<FeedPost>) => {
    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...patch } : p)));
  }, []);

  const hidePostLocal = useCallback((postId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  }, []);

  const deletePost = useCallback(
    async (postId: string) => {
      const prevPosts = postsRef.current;
      const targetPost = prevPosts.find((p) => p.id === postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));

      if (postId.startsWith('local-')) {
        try {
          const raw = localStorage.getItem('theophilux_user_posts');
          if (raw) {
            const list = JSON.parse(raw);
            const filtered = list.filter((p: FeedPost) => p.id !== postId);
            localStorage.setItem('theophilux_user_posts', JSON.stringify(filtered));
          }
        } catch {}
        showToast('Post deleted', 'info');
        return;
      }

      if (!user || !isSupabaseConfigured) {
        showToast('Post deleted', 'info');
        return;
      }

      try {
        const { error: delErr } = await supabase
          .from('posts')
          .delete()
          .eq('id', postId)
          .eq('user_id', user.id);
        if (delErr) throw delErr;
        if (targetPost) {
          void deleteMedia([
            targetPost.media_url,
            ...(targetPost.media?.map((m) => m.url) ?? []),
          ]);
        }
        showToast('Post deleted', 'info');
      } catch {
        setPosts(prevPosts);
        showToast('Could not delete that post right now.', 'error');
      }
    },
    [user, showToast]
  );

  const removePostsByUser = useCallback((blockedUserId: string) => {
    setPosts((prev) => prev.filter((p) => p.user_id !== blockedUserId));
  }, []);

  const incrementCommentCount = useCallback((postId: string, delta: number) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, comments_count: Math.max(0, (p.comments_count ?? 0) + delta) }
          : p
      )
    );
  }, []);

  return {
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
  };
}
