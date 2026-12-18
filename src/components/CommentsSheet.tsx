import { Heart, Loader2, Send, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { seedProfileStyles, useProfileStyle } from '../hooks/useProfileStyles';
import { useToast } from '../hooks/useToast';
import { getSeedCommentsForPost } from '../lib/seedUsers200';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatTimeAgo } from '../lib/timeUtils';
import type { FeedPost, PostComment } from '../lib/types';
import { AvatarRing } from './AvatarRing';
import { MentionInput } from './MentionInput';
import { RichText } from './RichText';
import { VerifiedBadge } from './VerifiedBadge';

function CommentAuthorAvatar({
  userId,
  src,
  name,
}: {
  userId: string;
  src?: string | null;
  name: string;
}) {
  const style = useProfileStyle(userId);
  return <AvatarRing src={src} name={name} size="sm" ringStyle={style.ring_style} />;
}

interface CommentsSheetProps {
  post: FeedPost | null;
  highlightCommentId?: string | null;
  onClose: () => void;
  onCommentCountChange?: (postId: string, delta: number) => void;
}

const MAX_COMMENT_LENGTH = 500;

export function CommentsSheet({
  post,
  highlightCommentId,
  onClose,
  onCommentCountChange,
}: CommentsSheetProps) {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  // Reply state: attaches to top-level parentId (1 level of replies only)
  const [replyTarget, setReplyTarget] = useState<{
    parentId: string;
    username: string;
  } | null>(null);
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<PostComment | null>(null);

  const commentsRef = useRef<PostComment[]>(comments);
  commentsRef.current = comments;

  const onCommentCountChangeRef = useRef(onCommentCountChange);
  onCommentCountChangeRef.current = onCommentCountChange;

  const pressTimerRef = useRef<number | null>(null);

  const normalizeViewRow = (row: Record<string, unknown>): PostComment => {
    const uname = row.username ? String(row.username) : 'friend';
    const avatar = row.avatar_url ? String(row.avatar_url) : null;
    return {
      id: String(row.id),
      post_id: String(row.post_id),
      user_id: String(row.user_id),
      parent_id: row.parent_id ? String(row.parent_id) : null,
      body: String(row.body ?? ''),
      created_at: String(row.created_at),
      username: uname,
      display_name: row.display_name ? String(row.display_name) : uname,
      avatar_url: avatar,
      is_verified: Boolean(row.is_verified),
      likes_count: Number(row.likes_count ?? 0),
      liked_by_me: Boolean(row.liked_by_me),
      profiles: {
        username: uname,
        avatar_url: avatar,
        is_verified: Boolean(row.is_verified),
      },
    };
  };

  const postId = post?.id ?? null;

  const fetchComments = useCallback(async () => {
    if (!postId) {
      setLoading(false);
      return;
    }
    if (!isSupabaseConfigured) {
      setComments(getSeedCommentsForPost(postId));
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('comments_view')
        .select(
          'id, post_id, user_id, parent_id, body, created_at, username, display_name, avatar_url, likes_count, liked_by_me'
        )
        .eq('post_id', postId)
        .order('created_at', { ascending: false });

      if (fetchErr) throw fetchErr;
      const rows = (data ?? []).map((r) => normalizeViewRow(r as Record<string, unknown>));

      // Fetch verified flags and cosmetic styles cleanly for comment authors
      const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
      if (userIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, is_verified, ring_style, custom_title')
          .in('id', userIds);
        const verifiedMap = new Map<string, boolean>();
        const styleEntries: Array<{
          id: string;
          ring_style?: string | null;
          custom_title?: string | null;
        }> = [];
        for (const p of (profs ?? []) as Array<Record<string, unknown>>) {
          const pid = String(p.id);
          verifiedMap.set(pid, Boolean(p.is_verified));
          styleEntries.push({
            id: pid,
            ring_style: p.ring_style ? String(p.ring_style) : null,
            custom_title: p.custom_title ? String(p.custom_title) : null,
          });
        }
        seedProfileStyles(styleEntries);
        for (const r of rows) {
          r.is_verified = verifiedMap.get(r.user_id) ?? false;
        }
      }

      const finalComments =
        rows.length > 0 ? rows : postId.startsWith('b0000000-') ? getSeedCommentsForPost(postId) : [];
      setComments(finalComments);

      // Auto-expand parent thread if deep-linking to a reply
      if (highlightCommentId) {
        const target = finalComments.find((c) => c.id === highlightCommentId);
        if (target?.parent_id) {
          setExpandedReplies((prev) => ({ ...prev, [target.parent_id!]: true }));
        }
      }
    } catch {
      const seedRows = postId.startsWith('b0000000-') ? getSeedCommentsForPost(postId) : [];
      if (seedRows.length > 0) {
        setComments(seedRows);
      } else {
        setError('Could not load comments right now.');
      }
    } finally {
      setLoading(false);
    }
  }, [highlightCommentId, postId]);

  useEffect(() => {
    if (!postId) return;
    fetchComments();

    if (!isSupabaseConfigured) return;

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(`comments-post-${postId}-${uniqueId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${postId}`,
        },
        async (payload) => {
          const insertedId = payload.new?.id ? String(payload.new.id) : null;
          if (!insertedId || commentsRef.current.some((c) => c.id === insertedId)) return;

          const { data } = await supabase
            .from('comments_view')
            .select(
              'id, post_id, user_id, parent_id, body, created_at, username, display_name, avatar_url, likes_count, liked_by_me'
            )
            .eq('id', insertedId)
            .maybeSingle();

          if (!data) return;
          const normalized = normalizeViewRow(data as Record<string, unknown>);
          setComments((prev) =>
            prev.some((c) => c.id === normalized.id) ? prev : [normalized, ...prev]
          );
          onCommentCountChangeRef.current?.(postId, 1);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${postId}`,
        },
        (payload) => {
          const deletedId = payload.old?.id ? String(payload.old.id) : null;
          if (!deletedId || !commentsRef.current.some((c) => c.id === deletedId)) return;
          setComments((prev) => prev.filter((c) => c.id !== deletedId));
          onCommentCountChangeRef.current?.(postId, -1);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchComments, postId]);

  // Scroll highlighted comment into view once loaded
  useEffect(() => {
    if (!highlightCommentId || loading) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`comment-${highlightCommentId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [highlightCommentId, loading]);

  const { topLevel, repliesByParent } = useMemo(() => {
    const tops: PostComment[] = [];
    const byParent: Record<string, PostComment[]> = {};

    for (const c of comments) {
      if (!c.parent_id) {
        tops.push(c);
      } else {
        if (!byParent[c.parent_id]) byParent[c.parent_id] = [];
        byParent[c.parent_id].push(c);
      }
    }

    // Top-level newest first, replies chronological oldest first
    tops.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    for (const key of Object.keys(byParent)) {
      byParent[key].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    }

    return { topLevel: tops, repliesByParent: byParent };
  }, [comments]);

  if (!post) return null;

  const handleReplyClick = (comment: PostComment) => {
    const uname = comment.username || comment.profiles?.username || 'friend';
    const topParentId = comment.parent_id ? comment.parent_id : comment.id;
    setReplyTarget({ parentId: topParentId, username: uname });
    setBody(`@${uname} `);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || !user || !isSupabaseConfigured || sending || post.comments_off) return;
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      showToast('Keep comments under 500 characters.', 'warning');
      return;
    }

    setSending(true);
    try {
      let {
        data: { session },
        error: sessionErr,
      } = await supabase.auth.getSession();

      const expiresSoon =
        typeof session?.expires_at === 'number' &&
        session.expires_at * 1000 <= Date.now() + 90_000;

      if (sessionErr || !session?.user || expiresSoon) {
        const refreshed = await supabase.auth.refreshSession();
        if (!refreshed.error && refreshed.data.session?.user) {
          session = refreshed.data.session;
          sessionErr = null;
        }
      }

      if (sessionErr || !session?.user) {
        showToast('Please log in again to comment.', 'error');
        return;
      }

      const { data, error: insertErr } = await supabase
        .from('comments')
        .insert({
          post_id: post.id,
          user_id: session.user.id,
          parent_id: replyTarget?.parentId ?? null,
          body: trimmed,
        })
        .select('id, post_id, user_id, parent_id, body, created_at')
        .single();

      if (insertErr) throw insertErr;

      const uname = profile?.username || user.user_metadata?.username || 'you';
      const newComment: PostComment = {
        id: String(data.id),
        post_id: String(data.post_id),
        user_id: String(data.user_id),
        parent_id: data.parent_id ? String(data.parent_id) : null,
        body: String(data.body),
        created_at: String(data.created_at),
        username: uname,
        display_name: profile?.display_name || uname,
        avatar_url: profile?.avatar_url ?? null,
        is_verified: profile?.is_verified ?? false,
        likes_count: 0,
        liked_by_me: false,
      };

      if (!commentsRef.current.some((c) => c.id === newComment.id)) {
        setComments((prev) =>
          prev.some((c) => c.id === newComment.id) ? prev : [newComment, ...prev]
        );
        onCommentCountChangeRef.current?.(post.id, 1);
      }

      if (replyTarget?.parentId) {
        setExpandedReplies((prev) => ({ ...prev, [replyTarget.parentId]: true }));
      }
      setBody('');
      setReplyTarget(null);
    } catch (err) {
      console.error('COMMENT_ERROR', err);
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      showToast(
        code === '42501'
          ? 'Could not post comment right now. Please try again shortly.'
          : 'Could not post your comment right now.',
        'error'
      );
    } finally {
      setSending(false);
    }
  };

  const handleToggleCommentLike = async (comment: PostComment) => {
    if (!user || !isSupabaseConfigured) return;
    const nextLiked = !comment.liked_by_me;
    const delta = nextLiked ? 1 : -1;

    setComments((prev) =>
      prev.map((c) =>
        c.id === comment.id
          ? {
              ...c,
              liked_by_me: nextLiked,
              likes_count: Math.max(0, (c.likes_count ?? 0) + delta),
            }
          : c
      )
    );

    try {
      if (nextLiked) {
        const { error: insErr } = await supabase
          .from('comment_likes')
          .insert({ comment_id: comment.id, user_id: user.id });
        if (insErr && !String(insErr.message).toLowerCase().includes('duplicate')) {
          throw insErr;
        }
      } else {
        const { error: delErr } = await supabase
          .from('comment_likes')
          .delete()
          .eq('comment_id', comment.id)
          .eq('user_id', user.id);
        if (delErr) throw delErr;
      }
    } catch {
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id
            ? { ...c, liked_by_me: comment.liked_by_me, likes_count: comment.likes_count }
            : c
        )
      );
      showToast('Could not update comment like.', 'error');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!user || !isSupabaseConfigured) return;
    const prev = comments;
    setComments((curr) => curr.filter((c) => c.id !== commentId && c.parent_id !== commentId));
    onCommentCountChange?.(post.id, -1);
    setDeleteTarget(null);

    try {
      const { error: delErr } = await supabase
        .from('comments')
        .delete()
        .eq('id', commentId)
        .eq('user_id', user.id);
      if (delErr) throw delErr;
    } catch {
      setComments(prev);
      onCommentCountChange?.(post.id, 1);
      showToast('Could not delete comment right now.', 'error');
    }
  };

  const startLongPress = (c: PostComment, e: PointerEvent<HTMLDivElement>) => {
    if (c.user_id !== user?.id) return;
    if ((e.target as HTMLElement).closest('button')) return;
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      setDeleteTarget(c);
    }, 520);
  };

  const clearLongPress = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const renderCommentRow = (c: PostComment, isReply = false) => {
    const isMine = user?.id === c.user_id;
    const uname = c.username || c.profiles?.username || 'friend';
    const isHighlighted = highlightCommentId === c.id;

    return (
      <div
        key={c.id}
        id={`comment-${c.id}`}
        onPointerDown={(e) => startLongPress(c, e)}
        onPointerUp={clearLongPress}
        onPointerCancel={clearLongPress}
        onPointerMove={clearLongPress}
        onContextMenu={(e) => {
          if (!isMine) return;
          e.preventDefault();
          setDeleteTarget(c);
        }}
        className={`flex items-start gap-2.5 rounded-2xl p-1.5 transition-colors ${
          isReply ? 'ml-10' : ''
        } ${isHighlighted ? 'bg-[#EC4899]/12 ring-1 ring-[#EC4899]/40' : ''}`}
      >
        <button
          type="button"
          onClick={() => {
            onClose();
            navigate(`/profile/${c.user_id}`);
          }}
          className="shrink-0 cursor-pointer"
        >
          <CommentAuthorAvatar
            userId={c.user_id}
            src={c.avatar_url || c.profiles?.avatar_url}
            name={uname}
          />
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/profile/${c.user_id}`);
              }}
              className="inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer"
            >
              <span>{uname}</span>
              {c.is_verified && <VerifiedBadge size={12} />}
            </button>
            <span className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
              {formatTimeAgo(c.created_at)}
            </span>
          </div>

          <p className="text-sm leading-snug text-[#111118] dark:text-[#E8E8F2] break-words">
            <RichText text={c.body} onNavigate={onClose} />
          </p>

          <div className="flex items-center gap-4 pt-0.5 text-[11px] font-semibold text-[#76768C] dark:text-[#9898B0]">
            {!post.comments_off && (
              <button
                type="button"
                onClick={() => handleReplyClick(c)}
                className="hover:text-[#111118] dark:hover:text-white cursor-pointer"
              >
                Reply
              </button>
            )}
            {(c.likes_count ?? 0) > 0 && (
              <span className="tabular-nums">
                {c.likes_count} {c.likes_count === 1 ? 'like' : 'likes'}
              </span>
            )}
            {isMine && (
              <button
                type="button"
                onClick={() => handleDeleteComment(c.id)}
                className="text-rose-500/80 hover:text-rose-500 cursor-pointer"
              >
                Delete
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleToggleCommentLike(c)}
          aria-label={c.liked_by_me ? 'Unlike comment' : 'Like comment'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <Heart
            size={15}
            className={c.liked_by_me ? 'fill-[#EC4899] text-[#EC4899]' : ''}
          />
        </button>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Comments"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[80dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="border-b border-black/6 dark:border-white/8 px-4 pt-2.5 pb-3">
          <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
          <div className="flex items-center justify-between">
            <div className="w-10" aria-hidden="true" />
            <h2 className="font-display text-sm font-bold">Comments</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comments"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#111118] dark:hover:text-white cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
          {loading ? (
            <div className="space-y-4 px-1">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3 animate-pulse">
                  <div className="h-9 w-9 rounded-full bg-black/8 dark:bg-white/10" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-28 rounded bg-black/8 dark:bg-white/10" />
                    <div className="h-3 w-3/4 rounded bg-black/6 dark:bg-white/8" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-rose-500">{error}</p>
              <button
                type="button"
                onClick={fetchComments}
                className="text-xs font-semibold text-[#EC4899] hover:underline"
              >
                Try again
              </button>
            </div>
          ) : topLevel.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <p className="text-sm font-semibold">No comments yet</p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                {post.comments_off
                  ? 'Comments are turned off for this post.'
                  : 'Start the conversation — drop the first vibe! 💬'}
              </p>
            </div>
          ) : (
            topLevel.map((c) => {
              const replies = repliesByParent[c.id] ?? [];
              const isExpanded = Boolean(expandedReplies[c.id]);

              return (
                <div key={c.id} className="space-y-1">
                  {renderCommentRow(c, false)}

                  {replies.length > 0 && (
                    <div className="ml-12">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedReplies((prev) => ({ ...prev, [c.id]: !isExpanded }))
                        }
                        className="flex items-center gap-2 py-1 text-xs font-semibold text-[#76768C] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white cursor-pointer"
                      >
                        <span className="h-px w-5 bg-black/20 dark:bg-white/25" />
                        <span>
                          {isExpanded
                            ? 'Hide replies'
                            : `View ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}
                        </span>
                      </button>
                    </div>
                  )}

                  {isExpanded && replies.map((r) => renderCommentRow(r, true))}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Comment Input or Comments Off banner */}
        {post.comments_off ? (
          <div className="border-t border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 py-4 pb-safe text-center text-xs font-medium text-[#76768C] dark:text-[#9898B0]">
            Comments are turned off for this post
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="border-t border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-4 py-2.5 pb-safe space-y-2"
          >
            {replyTarget && (
              <div className="flex items-center justify-between rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-1.5 text-xs">
                <span className="text-[#525266] dark:text-[#B4B4C7]">
                  Replying to <span className="font-bold">@{replyTarget.username}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  aria-label="Cancel reply"
                  className="text-[#76768C] hover:text-[#111118] dark:hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <CommentAuthorAvatar
                userId={user?.id || ''}
                src={profile?.avatar_url}
                name={profile?.display_name || user?.user_metadata?.display_name || 'You'}
              />
              <div className="relative flex-1">
                <MentionInput
                  value={body}
                  onChange={setBody}
                  maxLength={MAX_COMMENT_LENGTH}
                  dropdownPosition="above"
                  placeholder={
                    replyTarget
                      ? `Reply to @${replyTarget.username}...`
                      : `Comment as ${profile?.username || 'you'}...`
                  }
                  className="w-full min-h-[44px] rounded-full border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 pr-14 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none"
                />
                {body.length > 400 && (
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-medium text-[#76768C] tabular-nums">
                    {MAX_COMMENT_LENGTH - body.length}
                  </span>
                )}
              </div>
              <button
                type="submit"
                disabled={!body.trim() || sending}
                aria-label="Send comment"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow transition-opacity disabled:opacity-40 cursor-pointer"
              >
                {sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
              </button>
            </div>
          </form>
        )}

        {/* Long-press confirm delete modal */}
        {deleteTarget && (
          <div
            onClick={() => setDeleteTarget(null)}
            className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[320px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 text-center space-y-4 shadow-2xl"
            >
              <Trash2 size={24} className="mx-auto text-rose-500" />
              <p className="font-display text-base font-bold">Delete your comment?</p>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[44px] flex-1 rounded-full border border-black/12 dark:border-white/15 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteComment(deleteTarget.id)}
                  className="min-h-[44px] flex-1 rounded-full bg-rose-600 text-sm font-bold text-white"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
