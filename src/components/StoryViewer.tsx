import {
  BookmarkPlus,
  Download,
  Eye,
  Lock,
  MoreVertical,
  Music,
  Send,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { isFounderIdentity, useSuperProgress } from '../hooks/useSuperPerks';
import { getSuperPerkById } from '../lib/superPerks';
import { useStoryMusicMap } from '../hooks/useContentMusic';
import { notifyInboxRefresh } from '../hooks/useConversations';
import { useDataSaver } from '../hooks/useDataSaver';
import { useMusicStatus } from '../hooks/useMusicStatus';
import { useToast } from '../hooks/useToast';
import {
  getAudioPlaybackState,
  getGlobalMediaMuted,
  pauseCurrentMusic,
  setGlobalMediaMuted,
  startAudioSegment,
  stopAllMusic,
  subscribeAudioPlayback,
  subscribeGlobalMediaMuted,
} from '../lib/audioPreview';
import {
  deleteStoryMusic,
  resolveSongs,
  upsertStoryMusic,
  type MusicSelectionDraft,
} from '../lib/music';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatTimeAgo } from '../lib/timeUtils';
import type { StoryGroup } from '../lib/types';
import { Avatar } from './Avatar';
import { MusicChip } from './music/MusicChip';
import { MusicPicker } from './music/MusicPicker';
import { SoundSheet } from './music/SoundSheet';
import { markStoryAsViewed } from './StoriesRow';
import { HighlightEditor } from './stories/HighlightEditor';
import { PollSticker } from './stories/PollSticker';
import { ViewersSheet } from './stories/ViewersSheet';
import { VerifiedBadge } from './VerifiedBadge';

interface StoryViewerProps {
  groups: StoryGroup[];
  initialGroupIndex: number;
  highlightTitle?: string;
  onClose: () => void;
  onStoryViewed?: (storyId: string) => void;
  onStoryDeleted?: () => void;
}

const STORY_DURATION_MS = 5500;
const QUICK_REACTIONS = ['❤️', '🔥', '😂', '😮', '😢', '👏'] as const;

export function StoryViewer({
  groups,
  initialGroupIndex,
  highlightTitle,
  onClose,
  onStoryViewed,
  onStoryDeleted,
}: StoryViewerProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { dataSaver } = useDataSaver();
  const { enabled: musicEnabled } = useMusicStatus();

  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dragY, setDragY] = useState(0);

  const [viewersOpen, setViewersOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [highlightEditorOpen, setHighlightEditorOpen] = useState(false);
  const [soundSheetOpen, setSoundSheetOpen] = useState(false);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [initialMusicDraft, setInitialMusicDraft] = useState<MusicSelectionDraft | null>(null);

  const [globalMuted, setGlobalMuted] = useState(() => getGlobalMediaMuted());
  const [audioPlayback, setAudioPlayback] = useState(() => getAudioPlaybackState());
  const [storyAudioUnavailable, setStoryAudioUnavailable] = useState(false);
  const [userStartedStoryAudio, setUserStartedStoryAudio] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [myReaction, setMyReaction] = useState<string | null>(null);
  const [floatingEmojis, setFloatingEmojis] = useState<Array<{ id: string; emoji: string }>>([]);

  const elapsedRef = useRef(0);
  const lastTickRef = useRef<number | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const onStoryViewedRef = useRef(onStoryViewed);
  onStoryViewedRef.current = onStoryViewed;

  const isHighlightMode = Boolean(highlightTitle);
  const currentGroup = groups[groupIdx];
  const currentStory = currentGroup?.stories[storyIdx];
  const currentStoryId = currentStory?.id ?? null;
  const authorSuper = useSuperProgress(currentGroup?.user_id, {
    isFounder: isFounderIdentity({ username: currentGroup?.username }),
  });
  const activeStoryFrame = getSuperPerkById(authorSuper?.active_story_frame);

  const groupStoryIds = useMemo(
    () => (currentGroup?.stories ?? []).map((s) => s.id),
    [currentGroup]
  );
  const {
    musicMap: storyMusicMap,
    refreshStoryMusic,
    removeStoryMusicLocal,
  } = useStoryMusicMap(groupStoryIds);
  const currentMusic = currentStoryId ? storyMusicMap[currentStoryId] ?? null : null;
  const activeMusicAttachment = storyAudioUnavailable ? null : currentMusic;

  useEffect(() => {
    const unsubMute = subscribeGlobalMediaMuted(setGlobalMuted);
    const unsubAudio = subscribeAudioPlayback(setAudioPlayback);
    return () => {
      unsubMute();
      unsubAudio();
      stopAllMusic();
    };
  }, []);

  // Sync myReaction when story changes
  useEffect(() => {
    setMyReaction(currentStory?.my_reaction ?? null);
    setMenuOpen(false);
    setStoryAudioUnavailable(false);
    setUserStartedStoryAudio(false);
  }, [currentStoryId, currentStory?.my_reaction]);

  // Mark story viewed in DB (story_views) & local cache whenever it becomes active
  useEffect(() => {
    if (!currentStoryId || isHighlightMode) return;
    markStoryAsViewed(currentStoryId);
    onStoryViewedRef.current?.(currentStoryId);

    if (user && currentGroup && currentGroup.user_id !== user.id && isSupabaseConfigured) {
      supabase
        .from('story_views')
        .upsert(
          { story_id: currentStoryId, viewer_id: user.id },
          { onConflict: 'story_id,viewer_id', ignoreDuplicates: true }
        )
        .then(() => {});
    }
  }, [currentGroup, currentStoryId, isHighlightMode, user]);

  // Preload only the next 1 story item to save data
  useEffect(() => {
    if (!currentGroup) return;
    const nextInGroup = currentGroup.stories[storyIdx + 1];
    const nextFromNextGroup =
      !nextInGroup && groupIdx < groups.length - 1 ? groups[groupIdx + 1]?.stories[0] : undefined;
    const nextUrl = nextInGroup?.media_url ?? nextFromNextGroup?.media_url;
    if (!nextUrl) return;
    const img = new Image();
    img.src = nextUrl;
  }, [currentGroup, groupIdx, groups, storyIdx]);

  const goNext = useCallback(() => {
    if (!currentGroup) {
      onClose();
      return;
    }
    if (storyIdx < currentGroup.stories.length - 1) {
      setStoryIdx((i) => i + 1);
      elapsedRef.current = 0;
      setProgress(0);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
      elapsedRef.current = 0;
      setProgress(0);
    } else {
      onClose();
    }
  }, [currentGroup, groupIdx, groups.length, onClose, storyIdx]);

  const goPrev = useCallback(() => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
      elapsedRef.current = 0;
      setProgress(0);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
      elapsedRef.current = 0;
      setProgress(0);
    } else {
      elapsedRef.current = 0;
      setProgress(0);
    }
  }, [groupIdx, groups, storyIdx]);

  const isOverlayPaused =
    paused || viewersOpen || menuOpen || highlightEditorOpen || soundSheetOpen || musicPickerOpen;

  // Sync attached Soundstripe music with the active story
  useEffect(() => {
    if (!currentStoryId) return;
    const storyKey = `story-${currentStoryId}`;

    // Let SoundSheet / MusicPicker manage preview playback while open
    if (soundSheetOpen || musicPickerOpen) {
      if (getAudioPlaybackState().activeKey === storyKey) {
        pauseCurrentMusic();
      }
      return;
    }

    const dataSaverHold = dataSaver && !userStartedStoryAudio;
    if (!activeMusicAttachment || isOverlayPaused || globalMuted || dataSaverHold) {
      if (getAudioPlaybackState().activeKey === storyKey) {
        pauseCurrentMusic();
      }
      return;
    }

    void startAudioSegment({
      key: storyKey,
      previewUrl: null,
      songId: activeMusicAttachment.song_id,
      startSec: activeMusicAttachment.start_sec,
      clipSec: activeMusicAttachment.clip_sec,
      volume: activeMusicAttachment.music_volume,
      muted: false,
      loop: true,
      maxPreviewSec: 15,
      onError: () => setStoryAudioUnavailable(true),
    });
  }, [
    activeMusicAttachment,
    currentStoryId,
    dataSaver,
    globalMuted,
    isOverlayPaused,
    musicPickerOpen,
    soundSheetOpen,
    userStartedStoryAudio,
  ]);

  // Auto-advance timer
  useEffect(() => {
    if (!currentStory || isOverlayPaused) {
      lastTickRef.current = null;
      return;
    }

    lastTickRef.current = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const delta = lastTickRef.current ? now - lastTickRef.current : 0;
      lastTickRef.current = now;
      elapsedRef.current += delta;

      const pct = Math.min(100, (elapsedRef.current / STORY_DURATION_MS) * 100);
      setProgress(pct);

      if (elapsedRef.current >= STORY_DURATION_MS) {
        goNext();
      }
    }, 40);

    return () => window.clearInterval(interval);
  }, [currentStory, goNext, isOverlayPaused]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (soundSheetOpen) setSoundSheetOpen(false);
        else if (musicPickerOpen) setMusicPickerOpen(false);
        else if (viewersOpen) setViewersOpen(false);
        else if (highlightEditorOpen) setHighlightEditorOpen(false);
        else onClose();
      }
      if (e.key === 'ArrowRight' && !isOverlayPaused) goNext();
      if (e.key === 'ArrowLeft' && !isOverlayPaused) goPrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    goNext,
    goPrev,
    highlightEditorOpen,
    isOverlayPaused,
    musicPickerOpen,
    onClose,
    soundSheetOpen,
    viewersOpen,
  ]);

  if (!currentGroup || !currentStory) return null;

  const isMine = user?.id === currentGroup.user_id;

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    setPaused(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current) return;
    const dy = e.clientY - pointerStartRef.current.y;
    if (dy > 0) {
      setDragY(Math.min(180, dy));
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    setPaused(false);

    if (!start) {
      setDragY(0);
      return;
    }

    const dy = e.clientY - start.y;
    const dx = Math.abs(e.clientX - start.x);
    const duration = Date.now() - start.time;

    // Swipe down to close
    if (dy > 85 && dy > dx) {
      setDragY(0);
      onClose();
      return;
    }

    // Swipe up on own story -> open viewers sheet
    if (isMine && !isHighlightMode && dy < -65 && Math.abs(dy) > dx) {
      setDragY(0);
      setViewersOpen(true);
      return;
    }

    setDragY(0);

    // Quick tap left/right
    if (duration < 280 && Math.abs(dy) < 20 && dx < 20) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relativeX = (e.clientX - rect.left) / rect.width;
      if (relativeX < 0.35) {
        goPrev();
      } else {
        goNext();
      }
    }
  };

  const handleDeleteStory = async () => {
    if (!isMine || !user || isHighlightMode) return;
    setMenuOpen(false);
    setPaused(true);
    try {
      const { error } = await supabase
        .from('stories')
        .delete()
        .eq('id', currentStory.id)
        .eq('user_id', user.id);
      if (error) throw error;
      showToast('Story deleted', 'info');
      onStoryDeleted?.();
      onClose();
    } catch {
      showToast('Could not delete story right now.', 'error');
      setPaused(false);
    }
  };

  const handleSavePhoto = async () => {
    setMenuOpen(false);
    if (currentMusic) {
      showToast("Stories with music can't be saved.", 'info');
      return;
    }
    try {
      const res = await fetch(currentStory.media_url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `theophilux-story-${currentStory.id.slice(0, 6)}.jpg`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
      showToast('Photo saved!', 'success');
    } catch {
      showToast('Long-press the photo to save it.', 'info');
    }
  };

  const handleOpenMusicPicker = async () => {
    setMenuOpen(false);
    setInitialMusicDraft(null);
    setMusicPickerOpen(true);
    if (currentMusic?.song_id) {
      try {
        const { tracksById } = await resolveSongs([currentMusic.song_id], false);
        const track = tracksById[currentMusic.song_id];
        if (track) {
          setInitialMusicDraft({
            track,
            start_sec: currentMusic.start_sec,
            clip_sec: currentMusic.clip_sec,
            music_volume: currentMusic.music_volume,
            original_volume: currentMusic.original_volume,
          });
        }
      } catch {
        // user can still pick a fresh song
      }
    }
  };

  const handleRemoveStoryMusic = async () => {
    if (!isMine || !isSupabaseConfigured || isHighlightMode) return;
    setMenuOpen(false);
    try {
      await deleteStoryMusic(currentStory.id);
      removeStoryMusicLocal(currentStory.id);
      stopAllMusic();
      showToast('Music removed', 'info');
    } catch {
      showToast('Could not remove music right now.', 'error');
    }
  };

  const spawnFloatingEmoji = (emoji: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setFloatingEmojis((prev) => [...prev, { id, emoji }]);
    window.setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((item) => item.id !== id));
    }, 1100);
  };

  const handleReactStory = async (emoji: string) => {
    if (!user || isMine || isHighlightMode || !isSupabaseConfigured) return;

    const prev = myReaction;
    const removing = prev === emoji;
    setMyReaction(removing ? null : emoji);
    if (!removing) spawnFloatingEmoji(emoji);

    try {
      if (removing) {
        const { error } = await supabase
          .from('story_reactions')
          .delete()
          .eq('story_id', currentStory.id)
          .eq('user_id', user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('story_reactions')
          .upsert(
            { story_id: currentStory.id, user_id: user.id, emoji },
            { onConflict: 'story_id,user_id' }
          );
        if (error) throw error;
      }
    } catch {
      setMyReaction(prev);
      showToast('Could not send reaction right now.', 'error');
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || !user || isMine || isHighlightMode || !isSupabaseConfigured || sendingReply) return;

    setSendingReply(true);
    try {
      const { data: cid, error: dmErr } = await supabase.rpc('get_or_create_dm', {
        other: currentGroup.user_id,
      });
      if (dmErr) throw dmErr;

      const { error: msgErr } = await supabase.from('messages').insert({
        conversation_id: String(cid),
        sender_id: user.id,
        body: text,
        story_id: currentStory.id,
      });
      if (msgErr) throw msgErr;

      setReplyText('');
      setPaused(false);
      notifyInboxRefresh();
      showToast('Sent', 'success');
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message).toLowerCase()
          : '';
      if (msg.includes('not_allowed')) {
        showToast('Follow each other to reply via DM 💛', 'info');
      } else {
        showToast('Could not send reply right now.', 'error');
      }
    } finally {
      setSendingReply(false);
    }
  };

  const hasPoll =
    !isHighlightMode &&
    Boolean(currentStory.poll_question && currentStory.poll_a && currentStory.poll_b);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${currentGroup.username}'s story`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black select-none touch-none"
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStartRef.current = null;
          setPaused(false);
          setDragY(0);
        }}
        style={{ transform: `translateY(${dragY}px)` }}
        className="relative flex h-full w-full max-w-[480px] flex-col justify-between overflow-hidden bg-[#0B0B12] transition-transform duration-150"
      >
        {/* Story Image */}
        <img
          src={currentStory.media_url}
          alt={currentStory.caption || `${currentGroup.username}'s story`}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />

        {/* Super Story Animated Frame Glow */}
        {activeStoryFrame?.storyFrameClass && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-10 ${activeStoryFrame.storyFrameClass}`}
          />
        )}

        {/* Floating Reaction Animations */}
        <div className="pointer-events-none fixed inset-x-0 bottom-28 z-30 flex justify-center">
          <AnimatePresence>
            {floatingEmojis.map((item) => (
              <motion.span
                key={item.id}
                initial={{ opacity: 0, y: 10, scale: 0.6 }}
                animate={{ opacity: [0, 1, 1, 0], y: -140, scale: [0.8, 1.4, 1.1] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.05, ease: 'easeOut' }}
                className="absolute text-4xl drop-shadow-lg"
              >
                {item.emoji}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>

        {/* Top scrim & controls */}
        <div className="relative z-20 bg-gradient-to-b from-black/75 via-black/35 to-transparent px-3 pt-3 pb-8">
          {/* Progress bars */}
          <div className="flex gap-1.5 pb-3">
            {currentGroup.stories.map((st, idx) => {
              const barPct = idx < storyIdx ? 100 : idx === storyIdx ? progress : 0;
              return (
                <div
                  key={st.id}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
                >
                  <div
                    className="h-full rounded-full bg-white transition-none"
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* Author & actions */}
          <div
            className="flex items-center justify-between gap-2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/profile/${currentGroup.user_id}`);
              }}
              className="flex min-h-[44px] min-w-0 items-center gap-2.5 text-left cursor-pointer"
            >
              <Avatar
                src={currentGroup.avatar_url}
                name={currentGroup.display_name || currentGroup.username}
                size="sm"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-bold text-white leading-tight">
                    {highlightTitle || currentGroup.username}
                  </p>
                  {!highlightTitle && currentGroup.is_verified && <VerifiedBadge size={13} />}
                  {currentStory.audience === 'close_friends' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                      <Star size={9} className="fill-white" />
                      <span>Close Friends</span>
                    </span>
                  )}
                  {activeStoryFrame && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white shadow-md"
                      style={{ backgroundImage: activeStoryFrame.previewGradient }}
                    >
                      <span>{activeStoryFrame.emoji}</span>
                      <span>{activeStoryFrame.name}</span>
                    </span>
                  )}
                </div>
                {!highlightTitle && (
                  <p className="text-xs text-white/75 tabular-nums">
                    {formatTimeAgo(currentStory.created_at)}
                  </p>
                )}
              </div>
            </button>

            <div className="relative flex items-center gap-1">
              {activeMusicAttachment && (
                <button
                  type="button"
                  onClick={() => {
                    if (dataSaver && !userStartedStoryAudio && !globalMuted) {
                      setUserStartedStoryAudio(true);
                      return;
                    }
                    const nextMuted = !globalMuted;
                    if (!nextMuted) {
                      setUserStartedStoryAudio(true);
                    }
                    setGlobalMediaMuted(nextMuted);
                    setGlobalMuted(nextMuted);
                  }}
                  aria-label={
                    globalMuted || (dataSaver && !userStartedStoryAudio)
                      ? 'Unmute story music'
                      : 'Mute story music'
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white/90 hover:bg-white/15 cursor-pointer"
                >
                  {globalMuted || (dataSaver && !userStartedStoryAudio) ? (
                    <VolumeX size={18} />
                  ) : (
                    <Volume2 size={18} className="text-[#EC4899]" />
                  )}
                </button>
              )}

              {isMine && !isHighlightMode && (
                <>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((p) => !p)}
                    aria-label="Story options"
                    className="flex h-11 w-11 items-center justify-center rounded-full text-white/90 hover:bg-white/15 cursor-pointer"
                  >
                    <MoreVertical size={20} />
                  </button>

                  {menuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setMenuOpen(false)}
                        aria-hidden="true"
                      />
                      <div className="absolute right-0 top-12 z-30 w-52 overflow-hidden rounded-2xl border border-white/15 bg-[#15151F] text-white shadow-2xl py-1">
                        {musicEnabled &&
                          !currentStory.id.startsWith('seed-') &&
                          !currentStory.id.startsWith('local-') && (
                            <>
                              <button
                                type="button"
                                onClick={handleOpenMusicPicker}
                                className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-white/10 cursor-pointer"
                              >
                                <Music size={16} className="text-[#EC4899]" />
                                <span>{currentMusic ? 'Change music' : 'Add music'}</span>
                              </button>
                              {currentMusic && (
                                <button
                                  type="button"
                                  onClick={handleRemoveStoryMusic}
                                  className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                                >
                                  <Trash2 size={16} />
                                  <span>Remove music</span>
                                </button>
                              )}
                            </>
                          )}
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setHighlightEditorOpen(true);
                          }}
                          className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-white/10 cursor-pointer"
                        >
                          <BookmarkPlus size={16} className="text-[#EC4899]" />
                          <span>Save to Highlights</span>
                        </button>
                        {currentMusic ? (
                          <div className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-xs font-medium text-white/50">
                            <Lock size={14} className="shrink-0" />
                            <span>Music can&apos;t be saved</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSavePhoto}
                            className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-white/10 cursor-pointer"
                          >
                            <Download size={16} className="text-sky-400" />
                            <span>Save photo</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleDeleteStory}
                          className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 size={16} />
                          <span>Delete story</span>
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="flex h-11 w-11 items-center justify-center rounded-full text-white/90 hover:bg-white/15 cursor-pointer"
              >
                <X size={22} />
              </button>
            </div>
          </div>

          {activeMusicAttachment && (
            <div className="mt-2" onPointerDown={(e) => e.stopPropagation()}>
              <MusicChip
                title={activeMusicAttachment.title}
                artist={activeMusicAttachment.artist_name}
                playing={
                  audioPlayback.activeKey === `story-${currentStory.id}` &&
                  audioPlayback.playing &&
                  !globalMuted
                }
                loading={audioPlayback.loadingKey === `story-${currentStory.id}`}
                showPlayButton={false}
                variant="overlay"
                onOpenSoundSheet={() => setSoundSheetOpen(true)}
              />
            </div>
          )}
        </div>

        {/* Center Interactive Poll Sticker */}
        {hasPoll && (
          <div className="relative z-20 px-4">
            <PollSticker
              storyId={currentStory.id}
              question={currentStory.poll_question!}
              optionA={currentStory.poll_a!}
              optionB={currentStory.poll_b!}
              isOwner={isMine}
              onInteractStart={() => setPaused(true)}
              onInteractEnd={() => setPaused(false)}
            />
          </div>
        )}

        {/* Bottom Scrim + Reply / Viewers Bar */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="relative z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-10 pb-5 pb-safe space-y-3"
        >
          {currentStory.caption && (
            <p className="text-center text-sm font-medium leading-relaxed text-white drop-shadow">
              {currentStory.caption}
            </p>
          )}

          {isHighlightMode ? (
            <p className="text-center text-[11px] text-white/55">
              Tap sides to skip · Hold to pause · Swipe down to close
            </p>
          ) : isMine ? (
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setViewersOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white/12 px-4 text-xs font-bold text-white backdrop-blur-md hover:bg-white/20 cursor-pointer tabular-nums"
              >
                <Eye size={15} />
                <span>{currentStory.views_count ?? 0} viewers</span>
              </button>
              <span className="text-[11px] text-white/55">Swipe up for viewers</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Quick Reactions Row */}
              <div className="flex items-center justify-center gap-2">
                {QUICK_REACTIONS.map((emoji) => {
                  const active = myReaction === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleReactStory(emoji)}
                      aria-label={`React with ${emoji}`}
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-xl transition-transform active:scale-125 cursor-pointer ${
                        active
                          ? 'bg-brand-gradient ring-2 ring-white shadow-brand-glow scale-110'
                          : 'bg-white/12 hover:bg-white/22'
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>

              {/* Send Message Input */}
              <form onSubmit={handleSendReply} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={300}
                  placeholder={`Send message to @${currentGroup.username}...`}
                  value={replyText}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-full border border-white/25 bg-black/45 px-4 text-sm text-white placeholder:text-white/60 backdrop-blur-md focus:border-[#EC4899] focus:outline-none"
                />
                {replyText.trim() && (
                  <button
                    type="submit"
                    disabled={sendingReply}
                    aria-label="Send story reply"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow cursor-pointer disabled:opacity-50"
                  >
                    <Send size={17} />
                  </button>
                )}
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Viewers Sheet (owner) */}
      <AnimatePresence>
        {viewersOpen && isMine && !isHighlightMode && (
          <ViewersSheet
            storyId={currentStory.id}
            open={viewersOpen}
            onClose={() => setViewersOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Save to Highlights Modal */}
      {highlightEditorOpen && isMine && !isHighlightMode && (
        <HighlightEditor
          open={highlightEditorOpen}
          preselectedStory={currentStory}
          onClose={() => setHighlightEditorOpen(false)}
        />
      )}

      {/* Sound Details Modal */}
      {soundSheetOpen && activeMusicAttachment && (
        <SoundSheet
          songId={activeMusicAttachment.song_id}
          initialTitle={activeMusicAttachment.title}
          initialArtist={activeMusicAttachment.artist_name}
          initialDurationSec={activeMusicAttachment.duration_sec}
          onUseSound={(songId) => {
            setSoundSheetOpen(false);
            onClose();
            navigate(`/add?songId=${encodeURIComponent(songId)}`);
          }}
          onClose={() => setSoundSheetOpen(false)}
        />
      )}

      {/* Owner Change/Add Story Music Picker */}
      {musicPickerOpen && isMine && !isHighlightMode && musicEnabled && (
        <MusicPicker
          maxClipSec={15}
          hasOriginalAudio={false}
          initialSelection={initialMusicDraft}
          onConfirm={async (sel) => {
            try {
              await upsertStoryMusic(currentStory.id, sel);
              await refreshStoryMusic(currentStory.id);
              showToast(`Updated story music to "${sel.track.title}" 🎵`, 'success');
              setMusicPickerOpen(false);
            } catch {
              showToast('Could not update story music right now.', 'error');
            }
          }}
          onRemove={currentMusic ? handleRemoveStoryMusic : undefined}
          onClose={() => setMusicPickerOpen(false)}
        />
      )}
    </div>
  );
}
