import { ArrowLeft } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { CommentsSheet } from '../components/CommentsSheet';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { PostCard } from '../components/PostCard';
import { useAuth } from '../hooks/useAuth';
import { usePostMusicMap } from '../hooks/useContentMusic';
import { useToast } from '../hooks/useToast';
import { deleteMedia } from '../lib/mediaDelete';
import { getSeedPostById } from '../lib/seedUsers200';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FeedPost } from '../lib/types';

export function PostDetail() {
  const { postId = '' } = useParams<{ postId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const targetCommentId = searchParams.get('comment');

  const [post, setPost] = useState<FeedPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(Boolean(targetCommentId));
  const detailPostIds = useMemo(() => (post ? [post.id] : []), [post]);
  const { musicMap, refreshPostMusic, removePostMusicLocal } = usePostMusicMap(detailPostIds);

  const fetchPost = useCallback(async () => {
    if (!postId) {
      setLoading(false);
      return;
    }
    if (!isSupabaseConfigured) {
      const seed = getSeedPostById(postId);
      if (seed) setPost(seed);
      else setError('This post could not be found.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('feed_posts')
        .select(
          'id, user_id, class_id, media_url, media, caption, location, is_reel, comments_off, hide_likes, pinned, is_verified, saved_by_me, created_at, username, display_name, avatar_url, county, likes_count, comments_count, liked_by_me'
        )
        .eq('id', postId)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!data) {
        const seed = getSeedPostById(postId);
        if (seed) {
          setPost(seed);
        } else {
          setError('This post could not be found.');
          setPost(null);
        }
      } else {
        setPost(data as FeedPost);
      }
    } catch {
      const seed = getSeedPostById(postId);
      if (seed) {
        setPost(seed);
      } else {
        setError('Could not load this post right now.');
      }
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    fetchPost();
  }, [fetchPost]);

  const handleToggleLike = async () => {
    if (!post || !user || !isSupabaseConfigured) return;
    const nextLiked = !post.liked_by_me;
    const delta = nextLiked ? 1 : -1;
    setPost((prev) =>
      prev
        ? {
            ...prev,
            liked_by_me: nextLiked,
            likes_count: Math.max(0, (prev.likes_count ?? 0) + delta),
          }
        : null
    );

    try {
      if (nextLiked) {
        const { error: err } = await supabase
          .from('post_likes')
          .insert({ post_id: post.id, user_id: user.id });
        if (err) throw err;
      } else {
        const { error: err } = await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', user.id);
        if (err) throw err;
      }
    } catch {
      setPost((prev) =>
        prev
          ? { ...prev, liked_by_me: post.liked_by_me, likes_count: post.likes_count }
          : null
      );
      showToast('Could not update like right now.', 'error');
    }
  };

  const handleToggleSave = async () => {
    if (!post || !user || !isSupabaseConfigured) return;
    const nextSaved = !post.saved_by_me;
    setPost((prev) => (prev ? { ...prev, saved_by_me: nextSaved } : null));

    try {
      if (nextSaved) {
        const { error: err } = await supabase
          .from('saved_posts')
          .insert({ user_id: user.id, post_id: post.id });
        if (err && !String(err.message).toLowerCase().includes('duplicate')) throw err;
        showToast('Saved to bookmarks 🔖', 'success');
      } else {
        const { error: err } = await supabase
          .from('saved_posts')
          .delete()
          .eq('user_id', user.id)
          .eq('post_id', post.id);
        if (err) throw err;
        showToast('Removed from saved', 'info');
      }
    } catch {
      setPost((prev) => (prev ? { ...prev, saved_by_me: post.saved_by_me } : null));
      showToast('Could not update saved state.', 'error');
    }
  };

  const handleDeletePost = async () => {
    if (!post || !user || !isSupabaseConfigured) return;
    try {
      const { error: delErr } = await supabase
        .from('posts')
        .delete()
        .eq('id', post.id)
        .eq('user_id', user.id);
      if (delErr) throw delErr;
      void deleteMedia([
        post.media_url,
        ...(post.media?.map((m) => m.url) ?? []),
      ]);
      showToast('Post deleted', 'info');
      navigate(-1);
    } catch {
      showToast('Could not delete post right now.', 'error');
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
          <h1 className="font-display text-base font-bold">Post</h1>
          <div className="w-11" aria-hidden="true" />
        </header>

        <main className="flex-1">
          {loading ? (
            <div className="p-4 space-y-3 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-black/8 dark:bg-white/10" />
                <div className="h-3 w-32 rounded bg-black/8 dark:bg-white/10" />
              </div>
              <div className="aspect-[4/5] w-full rounded-2xl bg-black/8 dark:bg-white/8" />
            </div>
          ) : error || !post ? (
            <div className="m-5 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
              <p className="font-display text-base font-bold">{error || 'Post unavailable'}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={() => navigate(-1)}>
                Go back
              </GradientButton>
            </div>
          ) : (
            <PostCard
              post={post}
              musicAttachment={musicMap[post.id] ?? null}
              onMusicUpdated={refreshPostMusic}
              onMusicRemoved={removePostMusicLocal}
              onToggleLike={handleToggleLike}
              onToggleSave={handleToggleSave}
              onOpenComments={() => setCommentsOpen(true)}
              onPostUpdated={(_, patch) =>
                setPost((prev) => (prev ? { ...prev, ...patch } : null))
              }
              onDeletePost={handleDeletePost}
              onUserBlocked={() => navigate('/home', { replace: true })}
              onNotInterested={() => navigate(-1)}
            />
          )}
        </main>
      </div>

      <BottomNav />

      <AnimatePresence>
        {commentsOpen && post && (
          <CommentsSheet
            post={post}
            highlightCommentId={targetCommentId}
            onClose={() => setCommentsOpen(false)}
            onCommentCountChange={(_, delta) =>
              setPost((prev) =>
                prev
                  ? { ...prev, comments_count: Math.max(0, (prev.comments_count ?? 0) + delta) }
                  : null
              )
            }
          />
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
