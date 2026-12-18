import {
  Ban,
  Bookmark,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  MapPin,
  MessageSquareOff,
  MessageSquarePlus,
  Music,
  Pin,
  PinOff,
  ThumbsDown,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useMusicStatus } from '../hooks/useMusicStatus';
import { useToast } from '../hooks/useToast';
import { buildAppShareUrl } from '../lib/cache';
import {
  deletePostMusic,
  resolveSongs,
  upsertPostMusic,
  type ContentMusicAttachment,
  type MusicSelectionDraft,
} from '../lib/music';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FeedPost } from '../lib/types';
import { GradientButton } from './GradientButton';
import { MusicPicker } from './music/MusicPicker';

const REPORT_REASONS = [
  'Spam or misleading',
  'Harassment or bullying',
  'Inappropriate content',
  'Impersonation',
  'Something else',
] as const;

interface PostMenuProps {
  post: FeedPost;
  musicAttachment?: ContentMusicAttachment | null;
  onMusicUpdated?: (postId: string) => void;
  onMusicRemoved?: (postId: string) => void;
  onClose: () => void;
  onToggleSave?: (postId: string) => void;
  onPostUpdated?: (postId: string, patch: Partial<FeedPost>) => void;
  onDeletePost?: (postId: string) => void;
  onUserBlocked?: (blockedUserId: string) => void;
  onNotInterested?: (postId: string) => void;
}

export function PostMenu({
  post,
  musicAttachment = null,
  onMusicUpdated,
  onMusicRemoved,
  onClose,
  onToggleSave,
  onPostUpdated,
  onDeletePost,
  onUserBlocked,
  onNotInterested,
}: PostMenuProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { enabled: musicEnabled } = useMusicStatus();

  const isMine = Boolean(user && user.id === post.user_id);

  const [mode, setMode] = useState<'menu' | 'edit' | 'confirmDelete' | 'report' | 'music'>('menu');
  const [busy, setBusy] = useState(false);
  const [initialMusicDraft, setInitialMusicDraft] = useState<MusicSelectionDraft | null>(null);

  const hasVideoSlide = Boolean(
    post.is_reel ||
      post.media_type === 'video' ||
      (Array.isArray(post.media) && post.media.some((m) => m.kind === 'video'))
  );

  useEffect(() => {
    if (mode !== 'music' || !musicAttachment?.song_id) return;
    let cancelled = false;
    resolveSongs([musicAttachment.song_id], false)
      .then(({ tracksById }) => {
        if (cancelled) return;
        const track = tracksById[musicAttachment.song_id];
        if (!track) return;
        setInitialMusicDraft({
          track,
          start_sec: musicAttachment.start_sec,
          clip_sec: musicAttachment.clip_sec,
          music_volume: musicAttachment.music_volume,
          original_volume: musicAttachment.original_volume,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, musicAttachment]);

  // Edit fields
  const cleanCaption = post.caption
    ? post.caption.replace(/\[audio:(.*?)\|(.*?)\|(.*?)\]/, '').trim()
    : '';
  const audioTag = post.caption?.match(/\[audio:(.*?)\|(.*?)\|(.*?)\]/)?.[0] || '';
  const [editCaption, setEditCaption] = useState(cleanCaption);
  const [editLocation, setEditLocation] = useState(post.location || '');

  // Report field
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REASONS[0]);

  const handleCopyLink = async () => {
    const url = buildAppShareUrl(`/post/${post.id}`);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Post link copied! 🔗', 'success');
      onClose();
    } catch {
      showToast('Could not copy link.', 'error');
    }
  };

  const handleTogglePin = async () => {
    if (!user || !isSupabaseConfigured || busy) return;
    setBusy(true);
    try {
      const nextPinned = !post.pinned;
      if (nextPinned) {
        const { count } = await supabase
          .from('posts')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('pinned', true);

        if ((count ?? 0) >= 3) {
          showToast('You can pin up to 3 posts on your profile 📌', 'warning');
          setBusy(false);
          return;
        }
      }

      const { error } = await supabase
        .from('posts')
        .update({ pinned: nextPinned })
        .eq('id', post.id)
        .eq('user_id', user.id);

      if (error) throw error;
      onPostUpdated?.(post.id, { pinned: nextPinned });
      showToast(nextPinned ? 'Pinned to your profile 📌' : 'Unpinned from profile', 'success');
      onClose();
    } catch {
      showToast('Could not update pin status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleHideLikes = async () => {
    if (!user || !isSupabaseConfigured || busy) return;
    setBusy(true);
    try {
      const nextVal = !post.hide_likes;
      const { error } = await supabase
        .from('posts')
        .update({ hide_likes: nextVal })
        .eq('id', post.id)
        .eq('user_id', user.id);
      if (error) throw error;
      onPostUpdated?.(post.id, { hide_likes: nextVal });
      showToast(nextVal ? 'Like count hidden' : 'Like count visible', 'info');
      onClose();
    } catch {
      showToast('Could not update like visibility.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCommentsOff = async () => {
    if (!user || !isSupabaseConfigured || busy) return;
    setBusy(true);
    try {
      const nextVal = !post.comments_off;
      const { error } = await supabase
        .from('posts')
        .update({ comments_off: nextVal })
        .eq('id', post.id)
        .eq('user_id', user.id);
      if (error) throw error;
      onPostUpdated?.(post.id, { comments_off: nextVal });
      showToast(nextVal ? 'Comments turned off' : 'Comments turned on', 'info');
      onClose();
    } catch {
      showToast('Could not update commenting setting.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!user || !isSupabaseConfigured || busy) return;
    setBusy(true);
    try {
      const finalCaption = `${editCaption.trim()} ${audioTag}`.trim() || null;
      const finalLocation = editLocation.trim().slice(0, 60) || null;
      const { error } = await supabase
        .from('posts')
        .update({
          caption: finalCaption,
          location: finalLocation,
        })
        .eq('id', post.id)
        .eq('user_id', user.id);

      if (error) throw error;
      onPostUpdated?.(post.id, { caption: finalCaption, location: finalLocation });
      showToast('Post updated ✨', 'success');
      onClose();
    } catch {
      showToast('Could not update post right now.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBlockUser = async () => {
    if (!user || !isSupabaseConfigured || isMine || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('blocks').insert({
        blocker_id: user.id,
        blocked_id: post.user_id,
      });
      if (error && !String(error.message).toLowerCase().includes('duplicate')) {
        throw error;
      }
      onUserBlocked?.(post.user_id);
      showToast(`Blocked @${post.username}`, 'info');
      onClose();
    } catch {
      showToast('Could not block user right now.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!user || !isSupabaseConfigured || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: post.user_id,
        target_post_id: post.id,
        reason: selectedReason,
      });
      if (error) throw error;
      showToast('Thanks for the heads up. Report sent.', 'success');
      onClose();
    } catch {
      showToast('Could not submit report right now.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMusic = async () => {
    if (!isMine || !isSupabaseConfigured || busy) return;
    setBusy(true);
    try {
      await deletePostMusic(post.id);
      onMusicRemoved?.(post.id);
      showToast('Music removed', 'info');
      onClose();
    } catch {
      showToast('Could not remove music right now.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'music' && musicEnabled) {
    return (
      <MusicPicker
        maxClipSec={hasVideoSlide ? 90 : 30}
        hasOriginalAudio={hasVideoSlide}
        initialSelection={initialMusicDraft}
        onConfirm={async (sel) => {
          setBusy(true);
          try {
            await upsertPostMusic(post.id, sel);
            onMusicUpdated?.(post.id);
            showToast(`Updated music to "${sel.track.title}" 🎵`, 'success');
            onClose();
          } catch {
            showToast('Could not update music right now.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onRemove={musicAttachment ? handleRemoveMusic : undefined}
        onClose={onClose}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Post options"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-4 pb-safe shadow-2xl space-y-3"
      >
        <div className="mx-auto h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        {mode === 'menu' && (
          <div className="space-y-1.5 py-1">
            {isMine ? (
              <>
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  <Edit3 size={18} />
                  <span>Edit caption &amp; location</span>
                </button>
                {musicEnabled && !post.id.startsWith('local-') && !post.id.startsWith('seed-') && !post.id.startsWith('reel-') && (
                  <>
                    <button
                      type="button"
                      onClick={() => setMode('music')}
                      className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <Music size={18} className="text-[#EC4899]" />
                      <span>{musicAttachment ? 'Change music' : 'Add music'}</span>
                    </button>
                    {musicAttachment && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleRemoveMusic}
                        className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 size={18} />
                        <span>Remove music</span>
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleTogglePin}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  {post.pinned ? <PinOff size={18} /> : <Pin size={18} />}
                  <span>{post.pinned ? 'Unpin from profile' : 'Pin to my profile'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleToggleHideLikes}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  {post.hide_likes ? <Eye size={18} /> : <EyeOff size={18} />}
                  <span>{post.hide_likes ? 'Unhide like count' : 'Hide like count'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleToggleCommentsOff}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  {post.comments_off ? (
                    <MessageSquarePlus size={18} />
                  ) : (
                    <MessageSquareOff size={18} />
                  )}
                  <span>{post.comments_off ? 'Turn on commenting' : 'Turn off commenting'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  <Copy size={18} />
                  <span>Copy link</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('confirmDelete')}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 size={18} />
                  <span>Delete post</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onToggleSave?.(post.id);
                    onClose();
                  }}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  <Bookmark
                    size={18}
                    className={post.saved_by_me ? 'fill-[#EC4899] text-[#EC4899]' : ''}
                  />
                  <span>{post.saved_by_me ? 'Remove from Saved' : 'Save post'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  <Copy size={18} />
                  <span>Copy link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNotInterested?.(post.id);
                    showToast('Got it — we will show fewer posts like this', 'info');
                    onClose();
                  }}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  <ThumbsDown size={18} />
                  <span>Not interested</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('report')}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  <Flag size={18} className="text-amber-500" />
                  <span>Report</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleBlockUser}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Ban size={18} />
                  <span>Block @{post.username}</span>
                </button>
              </>
            )}
          </div>
        )}

        {mode === 'edit' && (
          <div className="space-y-4 py-1">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Edit post</h3>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-post-loc" className="flex items-center gap-1.5 text-xs font-semibold">
                <MapPin size={13} className="text-[#EC4899]" />
                <span>Location</span>
              </label>
              <input
                id="edit-post-loc"
                type="text"
                maxLength={60}
                placeholder="Add location (e.g. Westlands, Nairobi)"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 text-sm focus:border-[#EC4899] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-post-cap" className="block text-xs font-semibold">
                Caption
              </label>
              <textarea
                id="edit-post-cap"
                rows={4}
                maxLength={500}
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 py-2.5 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
              />
            </div>

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setMode('menu')}>
                Back
              </GradientButton>
              <GradientButton onClick={handleSaveEdit} loading={busy}>
                Save changes
              </GradientButton>
            </div>
          </div>
        )}

        {mode === 'confirmDelete' && (
          <div className="space-y-4 py-1">
            <h3 className="font-display text-base font-bold">Delete this post?</h3>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              This will permanently remove the post and its comments.
            </p>
            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setMode('menu')}>
                Cancel
              </GradientButton>
              <button
                type="button"
                onClick={() => {
                  onDeletePost?.(post.id);
                  onClose();
                }}
                className="flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-rose-600 px-5 text-sm font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {mode === 'report' && (
          <div className="space-y-4 py-1">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Report post</h3>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              Why are you reporting @{post.username}&apos;s post?
            </p>

            <div className="space-y-2">
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setSelectedReason(reason)}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-2xl border px-4 text-sm font-medium transition-colors cursor-pointer ${
                    selectedReason === reason
                      ? 'border-[#EC4899] bg-[#EC4899]/10 text-[#EC4899]'
                      : 'border-black/10 dark:border-white/10 text-[#111118] dark:text-[#E8E8F2]'
                  }`}
                >
                  <span>{reason}</span>
                </button>
              ))}
            </div>

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setMode('menu')}>
                Back
              </GradientButton>
              <GradientButton onClick={handleSubmitReport} loading={busy}>
                Submit report
              </GradientButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
