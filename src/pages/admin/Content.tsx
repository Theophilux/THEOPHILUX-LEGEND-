import {
  Clock,
  Crown,
  Edit3,
  ExternalLink,
  Film,
  Gamepad2,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  MessageSquareOff,
  Pin,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SocialReelImporter } from '../../components/admin/SocialReelImporter';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { useToast } from '../../hooks/useToast';
import { deleteMedia } from '../../lib/mediaDelete';
import { isSocialEmbedUrl } from '../../lib/socialEmbeds';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { formatTimeAgo } from '../../lib/timeUtils';
import type { AdminPostItem, AdminStoryItem } from '../../lib/types';

type ContentSection = 'posts' | 'stories' | 'games';
type PostFilter = 'all' | 'reels' | 'pinned';

type PendingContentAction =
  | { type: 'delete_post'; post: AdminPostItem }
  | { type: 'edit_caption'; post: AdminPostItem }
  | { type: 'delete_story'; story: AdminStoryItem };

function getErrorMessage(err: unknown): string {
  const raw =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : '';
  if (raw.toLowerCase().includes('forbidden_founder_only')) {
    return 'Founder verification required in Supabase.';
  }
  if (raw.toLowerCase().includes('does not exist') || raw.toLowerCase().includes('could not find')) {
    return 'Run the Founder Super-Admin SQL in Stats tab first.';
  }
  return 'Could not complete content action right now.';
}

export function AdminContent() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [section, setSection] = useState<ContentSection>('posts');
  const [postFilter, setPostFilter] = useState<PostFilter>('all');
  const [query, setQuery] = useState('');

  const [posts, setPosts] = useState<AdminPostItem[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);

  const [stories, setStories] = useState<AdminStoryItem[]>([]);
  const [storiesLoading, setStoriesLoading] = useState(false);

  const [pending, setPending] = useState<PendingContentAction | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');
  const [note, setNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  const loadPosts = useCallback(async (q: string) => {
    if (!isSupabaseConfigured) {
      setPostsLoading(false);
      return;
    }
    setPostsLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_posts', {
        q: q.trim(),
        lim: 80,
      });

      if (!error && Array.isArray(data)) {
        setPosts(
          (data as Array<Record<string, unknown>>).map((row) => ({
            id: String(row.id ?? ''),
            user_id: String(row.user_id ?? ''),
            username: String(row.username ?? 'user'),
            display_name: String(row.display_name ?? 'Member'),
            avatar_url: row.avatar_url ? String(row.avatar_url) : null,
            media_url: String(row.media_url ?? ''),
            caption: row.caption ? String(row.caption) : null,
            is_reel: Boolean(row.is_reel),
            pinned: Boolean(row.pinned),
            comments_off: Boolean(row.comments_off),
            is_boosted: Boolean(row.is_boosted),
            likes_count: Number(row.likes_count ?? 0),
            comments_count: Number(row.comments_count ?? 0),
            created_at: String(row.created_at ?? new Date().toISOString()),
          }))
        );
        return;
      }

      // Fallback read from feed_posts if SQL RPC hasn't been installed yet
      let fbQuery = supabase
        .from('feed_posts')
        .select(
          'id, user_id, username, display_name, avatar_url, media_url, caption, is_reel, pinned, comments_off, likes_count, comments_count, created_at'
        )
        .order('created_at', { ascending: false })
        .limit(60);

      const cleanQ = q.trim();
      if (cleanQ) {
        fbQuery = fbQuery.or(`caption.ilike.%${cleanQ}%,username.ilike.%${cleanQ}%`);
      }

      const { data: fbData, error: fbErr } = await fbQuery;
      if (fbErr) throw fbErr;

      setPosts(
        ((fbData ?? []) as Array<Record<string, unknown>>).map((row) => ({
          id: String(row.id ?? ''),
          user_id: String(row.user_id ?? ''),
          username: String(row.username ?? 'user'),
          display_name: String(row.display_name ?? 'Member'),
          avatar_url: row.avatar_url ? String(row.avatar_url) : null,
          media_url: String(row.media_url ?? ''),
          caption: row.caption ? String(row.caption) : null,
          is_reel: Boolean(row.is_reel),
          pinned: Boolean(row.pinned),
          comments_off: Boolean(row.comments_off),
          is_boosted: false,
          likes_count: Number(row.likes_count ?? 0),
          comments_count: Number(row.comments_count ?? 0),
          created_at: String(row.created_at ?? new Date().toISOString()),
        }))
      );
    } catch {
      showToast('Could not load posts.', 'error');
    } finally {
      setPostsLoading(false);
    }
  }, [showToast]);

  const loadStories = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setStoriesLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_stories', { lim: 60 });
      if (!error && Array.isArray(data)) {
        setStories(
          (data as Array<Record<string, unknown>>).map((row) => ({
            id: String(row.id ?? ''),
            user_id: String(row.user_id ?? ''),
            username: String(row.username ?? 'user'),
            display_name: String(row.display_name ?? 'Member'),
            avatar_url: row.avatar_url ? String(row.avatar_url) : null,
            media_url: String(row.media_url ?? ''),
            caption: row.caption ? String(row.caption) : null,
            audience: String(row.audience ?? 'everyone'),
            created_at: String(row.created_at ?? new Date().toISOString()),
            expires_at: String(row.expires_at ?? new Date().toISOString()),
          }))
        );
        return;
      }

      const { data: fbData, error: fbErr } = await supabase
        .from('stories')
        .select('id, user_id, media_url, caption, audience, created_at, expires_at')
        .order('created_at', { ascending: false })
        .limit(40);
      if (fbErr) throw fbErr;

      setStories(
        ((fbData ?? []) as Array<Record<string, unknown>>).map((row) => ({
          id: String(row.id ?? ''),
          user_id: String(row.user_id ?? ''),
          username: String(row.user_id ?? '').slice(0, 8),
          display_name: 'Member',
          avatar_url: null,
          media_url: String(row.media_url ?? ''),
          caption: row.caption ? String(row.caption) : null,
          audience: String(row.audience ?? 'everyone'),
          created_at: String(row.created_at ?? new Date().toISOString()),
          expires_at: String(row.expires_at ?? new Date().toISOString()),
        }))
      );
    } catch {
      showToast('Could not load stories.', 'error');
    } finally {
      setStoriesLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (section !== 'posts') return;
    const timer = window.setTimeout(() => {
      void loadPosts(query);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [loadPosts, query, section]);

  useEffect(() => {
    if (section === 'stories') {
      void loadStories();
    }
  }, [loadStories, section]);

  const filteredPosts = useMemo(() => {
    if (postFilter === 'reels') return posts.filter((p) => p.is_reel);
    if (postFilter === 'pinned') return posts.filter((p) => p.pinned);
    return posts;
  }, [postFilter, posts]);

  const handleTogglePin = async (post: AdminPostItem) => {
    if (busyId) return;
    setBusyId(post.id);
    try {
      const next = !post.pinned;
      const { error } = await supabase.rpc('admin_pin_post', { pid: post.id, p: next });
      if (error) throw error;
      setPosts((prev) => prev.map((x) => (x.id === post.id ? { ...x, pinned: next } : x)));
      showToast(next ? 'Post pinned 📌' : 'Post unpinned', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleComments = async (post: AdminPostItem) => {
    if (busyId) return;
    setBusyId(post.id);
    try {
      const next = !post.comments_off;
      const { error } = await supabase.rpc('admin_toggle_post_comments', {
        pid: post.id,
        off: next,
      });
      if (error) throw error;
      setPosts((prev) => prev.map((x) => (x.id === post.id ? { ...x, comments_off: next } : x)));
      showToast(next ? 'Comments disabled' : 'Comments enabled', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmModal = async () => {
    if (!pending || modalBusy) return;
    setModalBusy(true);
    try {
      if (pending.type === 'delete_post') {
        const { error } = await supabase.rpc('admin_delete_post', {
          pid: pending.post.id,
          note: note.trim() || null,
        });
        if (error) throw error;
        if (pending.post.media_url) {
          void deleteMedia([pending.post.media_url]);
        }
        setPosts((prev) => prev.filter((x) => x.id !== pending.post.id));
        showToast('Post deleted permanently', 'success');
      } else if (pending.type === 'edit_caption') {
        const { error } = await supabase.rpc('admin_edit_post_caption', {
          pid: pending.post.id,
          new_caption: captionDraft.trim(),
        });
        if (error) throw error;
        setPosts((prev) =>
          prev.map((x) =>
            x.id === pending.post.id ? { ...x, caption: captionDraft.trim() || null } : x
          )
        );
        showToast('Caption updated ✨', 'success');
      } else if (pending.type === 'delete_story') {
        const { error } = await supabase.rpc('admin_delete_story', {
          sid: pending.story.id,
          note: note.trim() || null,
        });
        if (error) throw error;
        setStories((prev) => prev.filter((x) => x.id !== pending.story.id));
        showToast('Story removed', 'success');
      }
      setPending(null);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setModalBusy(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void loadPosts(query);
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-1">
        {(
          [
            { id: 'posts', label: 'Posts & Reels' },
            { id: 'stories', label: 'Stories' },
            { id: 'games', label: 'Games Studio' },
          ] as const
        ).map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-brand-gradient text-white shadow-sm'
                  : 'text-[#525266] dark:text-[#9898B0]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {section === 'posts' && (
        <div className="space-y-3">
          <SocialReelImporter onImported={() => void loadPosts(query)} />
          <div className="flex items-center gap-2">
            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-1 items-center rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]"
            >
              <Search size={15} className="shrink-0 text-[#76768C]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search posts by caption or @username…"
                aria-label="Search posts"
                className="w-full min-h-[42px] bg-transparent px-2 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
              />
            </form>
            <button
              type="button"
              onClick={() => void loadPosts(query)}
              aria-label="Refresh posts"
              className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <RefreshCw size={15} className={postsLoading ? 'animate-spin' : ''} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'all', label: `All (${posts.length})` },
                { id: 'reels', label: `Reels (${posts.filter((p) => p.is_reel).length})` },
                { id: 'pinned', label: `Pinned (${posts.filter((p) => p.pinned).length})` },
              ] as const
            ).map((f) => {
              const active = postFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPostFilter(f.id)}
                  className={`min-h-[34px] rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD] border border-[#7C3AED]/40'
                      : 'border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] text-[#76768C]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {postsLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8" />
              ))}
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-10 text-center space-y-2">
              <ImageIcon size={24} className="mx-auto text-[#EC4899]" />
              <p className="font-display text-sm font-bold">No posts found</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPosts.map((post) => {
                const isVideo =
                  post.is_reel ||
                  isSocialEmbedUrl(post.media_url) ||
                  /\.(mp4|webm|mov)(\?|$)/i.test(post.media_url || '');
                return (
                  <article
                    key={post.id}
                    className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <Link
                        to={`/post/${post.id}`}
                        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-black/10 dark:bg-white/10"
                      >
                        {isVideo ? (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#7C3AED]/30 to-[#EC4899]/30 text-[#EC4899]">
                            <Film size={22} />
                          </div>
                        ) : (
                          <img
                            src={post.media_url}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        )}
                        {post.is_reel && (
                          <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 py-0.5 text-[9px] font-bold text-white">
                            REEL
                          </span>
                        )}
                      </Link>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/profile/${post.user_id}`}
                            className="truncate text-xs font-bold hover:underline"
                          >
                            @{post.username}
                          </Link>
                          <span className="shrink-0 text-[10.5px] text-[#76768C] dark:text-[#9898B0]">
                            {formatTimeAgo(post.created_at)}
                          </span>
                        </div>

                        <p className="line-clamp-2 text-xs text-[#525266] dark:text-[#C8C8DA]">
                          {post.caption || <span className="italic opacity-70">No caption</span>}
                        </p>

                        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Heart size={11} className="text-rose-500" />
                            {post.likes_count}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle size={11} className="text-sky-500" />
                            {post.comments_count}
                          </span>
                          {post.pinned && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                              Pinned
                            </span>
                          )}
                          {post.comments_off && (
                            <span className="rounded bg-black/8 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-bold">
                              Comments off
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <Link
                        to={`/post/${post.id}`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-black/10 dark:border-white/12 px-2.5 text-[11px] font-bold hover:bg-black/5 dark:hover:bg-white/8"
                      >
                        <ExternalLink size={11} />
                        <span>View</span>
                      </Link>

                      <button
                        type="button"
                        disabled={busyId === post.id}
                        onClick={() => void handleTogglePin(post)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-500 cursor-pointer disabled:opacity-50"
                      >
                        <Pin size={11} />
                        <span>{post.pinned ? 'Unpin' : 'Pin'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === post.id}
                        onClick={() => void handleToggleComments(post)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-black/10 dark:border-white/12 px-2.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <MessageSquareOff size={11} />
                        <span>{post.comments_off ? 'Enable comments' : 'Disable comments'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCaptionDraft(post.caption ?? '');
                          setPending({ type: 'edit_caption', post });
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 text-[11px] font-bold text-sky-500 cursor-pointer"
                      >
                        <Edit3 size={11} />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setNote('');
                          setPending({ type: 'delete_post', post });
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500 cursor-pointer"
                      >
                        <Trash2 size={11} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'stories' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
              Recent stories ({stories.length})
            </p>
            <button
              type="button"
              onClick={() => void loadStories()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 text-xs font-bold cursor-pointer"
            >
              <RefreshCw size={12} className={storiesLoading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>

          {storiesLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8" />
              ))}
            </div>
          ) : stories.length === 0 ? (
            <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-10 text-center space-y-2">
              <Clock size={24} className="mx-auto text-[#7C3AED]" />
              <p className="font-display text-sm font-bold">No stories found</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {stories.map((st) => {
                const isActive = new Date(st.expires_at).getTime() > Date.now();
                return (
                  <div
                    key={st.id}
                    className="flex items-center gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3"
                  >
                    <img
                      src={st.media_url}
                      alt=""
                      loading="lazy"
                      className="h-14 w-12 shrink-0 rounded-xl object-cover bg-black/10"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Avatar src={st.avatar_url} name={st.display_name || st.username} size="sm" />
                        <Link
                          to={`/profile/${st.user_id}`}
                          className="truncate text-xs font-bold hover:underline"
                        >
                          @{st.username}
                        </Link>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-black/8 dark:bg-white/10 text-[#76768C]'
                          }`}
                        >
                          {isActive ? 'Live' : 'Archived'}
                        </span>
                      </div>
                      <p className="truncate text-xs text-[#525266] dark:text-[#C8C8DA]">
                        {st.caption || 'No caption'}
                      </p>
                      <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0]">
                        {formatTimeAgo(st.created_at)} · Audience: {st.audience}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNote('');
                        setPending({ type: 'delete_story', story: st });
                      }}
                      aria-label="Delete story"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'games' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => navigate('/games/caption-this?tab=admin')}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#F59E0B]/40 bg-gradient-to-r from-[#0D1B38] via-[#13264D] to-[#0D1B38] p-4 text-left text-white cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F59E0B] text-[#061024]">
                <Crown size={20} />
              </span>
              <div>
                <p className="font-display text-sm font-bold">Caption This! Admin Studio</p>
                <p className="text-xs text-[#FBBF24]">
                  Create competitions, finalize winners, adjust game points &amp; moderate entries
                </p>
              </div>
            </div>
            <ExternalLink size={16} className="shrink-0 text-[#FBBF24]" />
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { label: 'Guess Footballer', route: '/games/guess-footballer', emoji: '⚽' },
                { label: 'Emoji Guess', route: '/games/emoji-guess', emoji: '🧩' },
                { label: 'Sheng Quiz', route: '/games/sheng-quiz', emoji: '🇰🇪' },
                { label: 'Trivia Master', route: '/games/trivia-master', emoji: '🧠' },
                { label: 'Truth or Dare', route: '/games/truth-or-dare', emoji: '🔥' },
                { label: 'Tap Battle', route: '/games/tap-battle', emoji: '⚡' },
              ] as const
            ).map((g) => (
              <button
                key={g.route}
                type="button"
                onClick={() => navigate(g.route)}
                className="flex items-center gap-2.5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5 text-left hover:border-[#EC4899]/40 cursor-pointer"
              >
                <span className="text-xl">{g.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold">{g.label}</p>
                  <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0] flex items-center gap-1">
                    <Gamepad2 size={10} /> Open game
                  </p>
                </div>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => navigate('/add')}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-gradient px-4 text-xs font-bold text-white shadow-brand-glow cursor-pointer"
          >
            <Sparkles size={15} />
            <span>Create New Post or Reel</span>
          </button>
        </div>
      )}

      {/* Action Modal */}
      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !modalBusy && setPending(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {pending.type === 'delete_post'
                  ? 'Delete post permanently?'
                  : pending.type === 'edit_caption'
                  ? 'Edit post caption'
                  : 'Remove story?'}
              </h3>
              <button
                type="button"
                onClick={() => !modalBusy && setPending(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            {pending.type === 'edit_caption' ? (
              <textarea
                rows={4}
                maxLength={500}
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Write updated caption..."
                className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
              />
            ) : (
              <textarea
                rows={2}
                maxLength={240}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Audit log note (optional)..."
                className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
              />
            )}

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setPending(null)}>
                Cancel
              </GradientButton>
              <GradientButton loading={modalBusy} onClick={handleConfirmModal}>
                Confirm
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
