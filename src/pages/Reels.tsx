import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  ExternalLink,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { CommentsSheet } from '../components/CommentsSheet';
import { MobileShell } from '../components/MobileShell';
import { MusicChip } from '../components/music/MusicChip';
import { SoundSheet } from '../components/music/SoundSheet';
import { PostMenu } from '../components/PostMenu';
import { RichText } from '../components/RichText';
import { ShareSheet } from '../components/ShareSheet';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { useAuth } from '../hooks/useAuth';
import { usePostMusicMap } from '../hooks/useContentMusic';
import { useDataSaver } from '../hooks/useDataSaver';
import {
  cancelFollowRequestRpc,
  followUserRpc,
  getFriendlyFollowError,
  unfollowUser,
} from '../hooks/useFollow';
import { useToast } from '../hooks/useToast';
import {
  getGlobalMediaMuted,
  setGlobalMediaMuted,
  stopAllMusic,
  subscribeGlobalMediaMuted,
} from '../lib/audioPreview';
import { parseSocialEmbed } from '../lib/socialEmbeds';
import { deleteMedia } from '../lib/mediaDelete';
import {
  resolveSongs,
  type ContentMusicAttachment,
} from '../lib/music';
import { CURATED_REELS } from '../lib/reelsData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FeedPost, FollowRelationStatus } from '../lib/types';

interface ReelFeedEntry extends FeedPost {
  videoUrl: string;
  posterUrl?: string;
  audioTitle?: string;
  audioArtist?: string;
  audioCoverUrl?: string;
  audioUrl?: string;
  isFollowing?: boolean;
}

const REELS_PAGE_SIZE = 8;

const REEL_SELECT =
  'id, user_id, class_id, media_url, media, caption, location, is_reel, comments_off, hide_likes, pinned, is_verified, saved_by_me, created_at, username, display_name, avatar_url, county, likes_count, comments_count, liked_by_me';

function formatCount(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 10_000) return `${(num / 1_000).toFixed(0)}K`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toString();
}

function mapSeedReels(): ReelFeedEntry[] {
  let localReels: ReelFeedEntry[] = [];
  try {
    const raw = localStorage.getItem('theophilux_user_reels');
    if (raw) {
      const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
      localReels = parsed.map((r) => ({
        id: String(r.id),
        user_id: String(r.userId ?? 'local'),
        media_url: String(r.videoUrl ?? ''),
        videoUrl: String(r.videoUrl ?? ''),
        caption: String(r.caption ?? ''),
        location: r.county ? String(r.county) : null,
        is_reel: true,
        created_at: new Date().toISOString(),
        username: String(r.username ?? 'you'),
        display_name: String(r.displayName ?? 'You'),
        avatar_url: r.avatarUrl ? String(r.avatarUrl) : null,
        county: r.county ? String(r.county) : null,
        likes_count: Number(r.likesCount ?? 0),
        comments_count: Number(r.commentsCount ?? 0),
        liked_by_me: Boolean(r.likedByMe),
        saved_by_me: Boolean(r.savedByMe),
        audioTitle: r.audioTitle ? String(r.audioTitle) : 'Original Audio',
        audioArtist: r.audioArtist ? String(r.audioArtist) : 'You',
        audioCoverUrl: r.audioCoverUrl ? String(r.audioCoverUrl) : undefined,
      }));
    }
  } catch {}

  const curated: ReelFeedEntry[] = CURATED_REELS.map((r) => ({
    id: r.id,
    user_id: r.userId,
    media_url: r.posterUrl || r.videoUrl,
    videoUrl: r.videoUrl,
    posterUrl: r.posterUrl,
    caption: r.caption,
    location: r.county || 'Nairobi',
    is_reel: true,
    is_verified: r.isVerified,
    created_at: new Date().toISOString(),
    username: r.username,
    display_name: r.displayName,
    avatar_url: r.avatarUrl,
    county: r.county || null,
    likes_count: r.likesCount,
    comments_count: r.commentsCount,
    liked_by_me: r.likedByMe,
    saved_by_me: r.savedByMe,
    isFollowing: r.isFollowing,
    audioTitle: r.audioTitle,
    audioArtist: r.audioArtist,
    audioCoverUrl: r.audioCoverUrl,
    audioUrl: r.audioUrl,
  }));

  return [...localReels, ...curated];
}

function mapSupabaseReel(p: FeedPost): ReelFeedEntry {
  const firstVideo =
    Array.isArray(p.media) && p.media.length > 0
      ? p.media.find((m) => m.kind === 'video')?.url || p.media[0].url
      : p.media_url;

  return {
    ...p,
    videoUrl: firstVideo,
    posterUrl: p.media_url !== firstVideo ? p.media_url : undefined,
    audioTitle: `Original Audio · @${p.username}`,
    audioArtist: p.display_name || p.username,
    audioCoverUrl: p.avatar_url || undefined,
  };
}

function ReelSlide({
  reel,
  musicAttachment,
  isActive,
  isNextPreload,
  modalPaused,
  dataSaver,
  muted,
  followStatus,
  currentUserId,
  onToggleMute,
  onToggleLike,
  onToggleSave,
  onToggleFollow,
  onOpenComments,
  onOpenShare,
  onOpenMenu,
  onOpenSoundSheet,
}: {
  reel: ReelFeedEntry;
  musicAttachment?: ContentMusicAttachment | null;
  isActive: boolean;
  isNextPreload: boolean;
  modalPaused: boolean;
  dataSaver: boolean;
  muted: boolean;
  followStatus: FollowRelationStatus;
  currentUserId?: string;
  onToggleMute: () => void;
  onToggleLike: (id: string) => void;
  onToggleSave: (id: string) => void;
  onToggleFollow: (userId: string) => void;
  onOpenComments: (reel: ReelFeedEntry) => void;
  onOpenShare: (reel: ReelFeedEntry) => void;
  onOpenMenu: (reel: ReelFeedEntry) => void;
  onOpenSoundSheet: (attachment: ContentMusicAttachment) => void;
}) {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prevVidTimeRef = useRef(0);
  const retriedExpiredRef = useRef(false);

  const [pausedByUser, setPausedByUser] = useState(false);
  const [userStartedInDataSaver, setUserStartedInDataSaver] = useState(false);
  const [progress, setProgress] = useState(0);
  const [expandedCaption, setExpandedCaption] = useState(false);
  const [showPlayPauseIcon, setShowPlayPauseIcon] = useState<'play' | 'pause' | null>(null);
  const [heartAnim, setHeartAnim] = useState<{ x: number; y: number; id: number } | null>(null);
  const [resolvedAudioUrl, setResolvedAudioUrl] = useState<string | null>(null);
  const [musicUnavailable, setMusicUnavailable] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const lastTapRef = useRef(0);

  useEffect(() => {
    setVideoFailed(false);
  }, [reel.videoUrl]);

  const socialEmbed = useMemo(() => parseSocialEmbed(reel.videoUrl), [reel.videoUrl]);
  const shouldPlay =
    !socialEmbed && isActive && !modalPaused && !pausedByUser && (!dataSaver || userStartedInDataSaver);
  const hasSoundstripe = Boolean(musicAttachment && !musicUnavailable);
  const activeAudioSrc = hasSoundstripe ? resolvedAudioUrl : reel.audioUrl || null;

  useEffect(() => {
    setResolvedAudioUrl(null);
    setMusicUnavailable(false);
    retriedExpiredRef.current = false;
  }, [musicAttachment?.song_id]);

  // Resolve fresh Soundstripe previewUrl for active reel (and next reel if not Data Saver)
  useEffect(() => {
    if (!musicAttachment || musicUnavailable) return;
    const allowFetch = isActive || (isNextPreload && !dataSaver);
    if (!allowFetch) return;
    if (dataSaver && isActive && !userStartedInDataSaver && muted) return;

    let cancelled = false;
    resolveSongs([musicAttachment.song_id], false)
      .then(({ tracksById, missingIds }) => {
        if (cancelled) return;
        const found = tracksById[musicAttachment.song_id];
        if (!found?.previewUrl || missingIds.includes(musicAttachment.song_id)) {
          setMusicUnavailable(true);
          setResolvedAudioUrl(null);
          return;
        }
        setResolvedAudioUrl(found.previewUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setMusicUnavailable(true);
          setResolvedAudioUrl(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    dataSaver,
    isActive,
    isNextPreload,
    musicAttachment,
    musicUnavailable,
    muted,
    userStartedInDataSaver,
  ]);

  // Pause audio if page becomes hidden
  useEffect(() => {
    if (!isActive) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        audioRef.current?.pause();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [isActive]);

  // Autoplay when active (unless Data Saver pauses autoplay until tapped)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    if (shouldPlay) {
      vid.muted = muted;
      vid.volume = hasSoundstripe && musicAttachment ? musicAttachment.original_volume : 1.0;
      Promise.resolve(vid.play()).catch(() => {
        vid.muted = true;
        Promise.resolve(vid.play()).catch(() => {});
      });
    } else {
      vid.pause();
    }

    const aud = audioRef.current;
    if (aud && activeAudioSrc) {
      aud.muted = muted;
      aud.volume = hasSoundstripe && musicAttachment ? musicAttachment.music_volume : 1.0;
      if (shouldPlay && !muted) {
        if (hasSoundstripe && musicAttachment) {
          const clipEnd = musicAttachment.start_sec + musicAttachment.clip_sec;
          if (aud.currentTime < musicAttachment.start_sec || aud.currentTime >= clipEnd) {
            try {
              aud.currentTime = musicAttachment.start_sec;
            } catch {
              // metadata not loaded yet; onLoadedMetadata handles it
            }
          }
        }
        Promise.resolve(aud.play()).catch(() => {});
      } else {
        aud.pause();
      }
    }
  }, [activeAudioSrc, hasSoundstripe, musicAttachment, muted, shouldPlay]);

  useEffect(() => {
    if (!isActive) {
      setPausedByUser(false);
      setUserStartedInDataSaver(false);
      setExpandedCaption(false);
      if (audioRef.current) {
        audioRef.current.pause();
      }
    }
  }, [isActive]);

  const handleScreenTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      lastTapRef.current = 0;
      const rect = e.currentTarget.getBoundingClientRect();
      setHeartAnim({ x: e.clientX - rect.left, y: e.clientY - rect.top, id: now });
      window.setTimeout(() => setHeartAnim(null), 820);

      if (!reel.liked_by_me) {
        onToggleLike(reel.id);
      }

      confetti({
        particleCount: 20,
        spread: 42,
        origin: { x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight },
        colors: ['#EC4899', '#EF4444', '#7C3AED'],
      });
    } else {
      lastTapRef.current = now;
      window.setTimeout(() => {
        if (Date.now() - lastTapRef.current >= 280 && lastTapRef.current !== 0) {
          if (dataSaver && !userStartedInDataSaver) {
            setUserStartedInDataSaver(true);
            setPausedByUser(false);
            setShowPlayPauseIcon('play');
            window.setTimeout(() => setShowPlayPauseIcon(null), 550);
            return;
          }
          setPausedByUser((prev) => {
            const nextPaused = !prev;
            setShowPlayPauseIcon(nextPaused ? 'pause' : 'play');
            window.setTimeout(() => setShowPlayPauseIcon(null), 550);
            return nextPaused;
          });
        }
      }, 280);
    }
  };

  const isMine = currentUserId === reel.user_id;
  const preloadMode = dataSaver && !isActive && !isNextPreload ? 'none' : 'metadata';

  return (
    <section className="relative h-full w-full shrink-0 snap-start overflow-hidden bg-black">
      <div onClick={handleScreenTap} className="relative h-full w-full cursor-pointer">
        {socialEmbed ? (
          <div className="relative flex h-full w-full items-center justify-center bg-black pt-14 pb-28">
            <iframe
              src={socialEmbed.embedUrl}
              title={reel.caption || `${socialEmbed.label} Reel`}
              loading={isActive || isNextPreload ? 'eager' : 'lazy'}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
              referrerPolicy="strict-origin-when-cross-origin"
              className="h-full w-full max-w-[420px] rounded-2xl border-0 bg-black"
            />
            <a
              href={socialEmbed.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="absolute left-3 top-16 z-20 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[10.5px] font-bold text-white backdrop-blur-md hover:bg-black/85"
            >
              <ExternalLink size={11} />
              <span>{socialEmbed.label}</span>
            </a>
          </div>
        ) : videoFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#15151F] text-white/70">
            <Play size={30} className="opacity-60" />
            <span className="text-sm font-semibold">Video unavailable</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setVideoFailed(false);
              }}
              className="mt-1 rounded-full border border-white/20 px-4 py-1.5 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <video
            ref={videoRef}
            src={reel.videoUrl}
            poster={reel.posterUrl}
            preload={preloadMode}
            playsInline
            loop
            muted={muted}
            onError={() => {
              console.warn('REEL_VIDEO_FAILED', reel.videoUrl);
              setVideoFailed(true);
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration) setProgress((v.currentTime / v.duration) * 100);
              if (hasSoundstripe && musicAttachment && audioRef.current) {
                if (prevVidTimeRef.current > 2 && v.currentTime < 0.5) {
                  audioRef.current.currentTime = musicAttachment.start_sec;
                }
              }
              prevVidTimeRef.current = v.currentTime;
            }}
            className="h-full w-full object-cover"
          />
        )}

        {activeAudioSrc && (
          <audio
            ref={audioRef}
            src={activeAudioSrc}
            preload="none"
            controlsList="nodownload"
            playsInline
            loop={!hasSoundstripe}
            muted={muted}
            onLoadedMetadata={(e) => {
              if (hasSoundstripe && musicAttachment) {
                e.currentTarget.currentTime = musicAttachment.start_sec;
              }
            }}
            onTimeUpdate={(e) => {
              if (!hasSoundstripe || !musicAttachment) return;
              const endSec = musicAttachment.start_sec + musicAttachment.clip_sec;
              if (e.currentTarget.currentTime >= endSec - 0.08) {
                e.currentTarget.currentTime = musicAttachment.start_sec;
                Promise.resolve(e.currentTarget.play()).catch(() => {});
              }
            }}
            onEnded={(e) => {
              if (!hasSoundstripe || !musicAttachment) return;
              e.currentTarget.currentTime = musicAttachment.start_sec;
              Promise.resolve(e.currentTarget.play()).catch(() => {});
            }}
            onError={async () => {
              if (!hasSoundstripe || !musicAttachment) return;
              if (!retriedExpiredRef.current) {
                retriedExpiredRef.current = true;
                try {
                  const { tracksById } = await resolveSongs([musicAttachment.song_id], true);
                  const fresh = tracksById[musicAttachment.song_id]?.previewUrl;
                  if (fresh) {
                    setResolvedAudioUrl(fresh);
                    return;
                  }
                } catch {
                  // fall through
                }
              }
              setMusicUnavailable(true);
              setResolvedAudioUrl(null);
            }}
          />
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/85" />

        {!socialEmbed && dataSaver && !userStartedInDataSaver && isActive && (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/35">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md">
              <Play size={30} className="ml-0.5 fill-white" />
            </div>
            <span className="rounded-full bg-black/65 px-3 py-1 text-[11px] font-bold text-white/90">
              Data Saver · Tap to play
            </span>
          </div>
        )}

        {/* Play/Pause feedback */}
        <AnimatePresence>
          {showPlayPauseIcon && (
            <motion.div
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: 1.05, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              className="pointer-events-none absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md"
            >
              {showPlayPauseIcon === 'play' ? (
                <Play size={34} className="ml-1 fill-white" />
              ) : (
                <Pause size={34} className="fill-white" />
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Double-tap heart */}
        <AnimatePresence>
          {heartAnim && (
            <motion.div
              key={heartAnim.id}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0, 1.35, 1], opacity: [0, 1, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.8 }}
              style={{ left: heartAnim.x - 46, top: heartAnim.y - 46 }}
              className="pointer-events-none absolute z-30 text-rose-500 drop-shadow-2xl"
            >
              <Heart size={92} className="fill-current" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mute Pill */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          className="absolute right-4 top-16 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md border border-white/15 cursor-pointer"
        >
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} className="text-[#EC4899]" />}
        </button>

        {/* Bottom-left metadata */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-5 left-4 right-20 z-20 space-y-2 text-left text-white"
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(`/profile/${reel.user_id}`)}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Avatar
                src={reel.avatar_url}
                name={reel.display_name || reel.username}
                size="md"
                ring
              />
              <span className="flex items-center gap-1 font-display text-sm font-bold">
                <span>@{reel.username}</span>
                {reel.is_verified && <VerifiedBadge size={13} />}
              </span>
            </button>

            {!isMine && (
              <button
                type="button"
                onClick={() => onToggleFollow(reel.user_id)}
                className={`min-h-[30px] rounded-lg px-3 text-xs font-bold transition-colors cursor-pointer ${
                  followStatus === 'following' || followStatus === 'requested'
                    ? 'border border-white/35 bg-black/40 text-white/85'
                    : 'border border-white/80 bg-white/15 text-white hover:bg-white hover:text-black'
                }`}
              >
                {followStatus === 'requested'
                  ? 'Requested'
                  : followStatus === 'following'
                  ? 'Following'
                  : 'Follow'}
              </button>
            )}
          </div>

          {reel.caption && (
            <div className="text-sm leading-snug text-white/95">
              <p className={expandedCaption ? 'whitespace-pre-line' : 'line-clamp-2'}>
                <RichText text={reel.caption} />
              </p>
              {reel.caption.length > 80 && (
                <button
                  type="button"
                  onClick={() => setExpandedCaption((p) => !p)}
                  className="text-xs font-semibold text-white/70 hover:text-white cursor-pointer"
                >
                  {expandedCaption ? 'less' : 'more'}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-white/85">
            {reel.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} className="text-[#EC4899]" />
                <span>{reel.location}</span>
              </span>
            )}
            {hasSoundstripe && musicAttachment ? (
              <MusicChip
                title={musicAttachment.title}
                artist={musicAttachment.artist_name}
                playing={shouldPlay && !muted}
                showPlayButton={false}
                variant="overlay"
                onOpenSoundSheet={() => onOpenSoundSheet(musicAttachment)}
              />
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <Music size={12} className="text-[#EC4899]" />
                <span className="truncate max-w-[190px]">
                  {reel.audioTitle || `Original Audio · @${reel.username}`}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Right rail controls */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-3.5 text-white"
        >
          <button
            type="button"
            onClick={() => onToggleLike(reel.id)}
            aria-label="Like reel"
            className="flex flex-col items-center gap-0.5 cursor-pointer"
          >
            <motion.div whileTap={{ scale: 1.25 }} className="flex h-11 w-11 items-center justify-center">
              <Heart
                size={28}
                className={reel.liked_by_me ? 'fill-[#EC4899] text-[#EC4899]' : 'text-white'}
              />
            </motion.div>
            <span className="text-[11px] font-bold tabular-nums drop-shadow">
              {reel.hide_likes && !isMine ? 'Likes' : formatCount(reel.likes_count)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(reel)}
            aria-label="Comments"
            className="flex flex-col items-center gap-0.5 cursor-pointer"
          >
            <div className="flex h-11 w-11 items-center justify-center">
              <MessageCircle size={27} />
            </div>
            <span className="text-[11px] font-bold tabular-nums drop-shadow">
              {formatCount(reel.comments_count)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenShare(reel)}
            aria-label="Share reel"
            className="flex h-11 w-11 items-center justify-center cursor-pointer"
          >
            <Send size={25} />
          </button>

          <button
            type="button"
            onClick={() => onToggleSave(reel.id)}
            aria-label={reel.saved_by_me ? 'Unsave reel' : 'Save reel'}
            className="flex h-11 w-11 items-center justify-center cursor-pointer"
          >
            <Bookmark
              size={25}
              className={reel.saved_by_me ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-white'}
            />
          </button>

          <button
            type="button"
            onClick={() => onOpenMenu(reel)}
            aria-label="More options"
            className="flex h-11 w-11 items-center justify-center cursor-pointer"
          >
            <MoreHorizontal size={22} />
          </button>
        </div>

        {/* Thin bottom playback progress bar */}
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 h-[3px] bg-white/20">
          <div
            className="h-full bg-brand-gradient transition-all duration-100 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </section>
  );
}

export function Reels() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { showToast } = useToast();

  const [reels, setReels] = useState<ReelFeedEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const { dataSaver } = useDataSaver();
  const [muted, setMuted] = useState(() => getGlobalMediaMuted());

  const [followStateMap, setFollowStateMap] = useState<Record<string, FollowRelationStatus>>({});
  const [activeCommentsPost, setActiveCommentsPost] = useState<FeedPost | null>(null);
  const [sharePost, setSharePost] = useState<FeedPost | null>(null);
  const [menuPost, setMenuPost] = useState<FeedPost | null>(null);
  const [activeSound, setActiveSound] = useState<ContentMusicAttachment | null>(null);

  const reelIds = useMemo(() => reels.map((r) => r.id), [reels]);
  const { musicMap, refreshPostMusic, removePostMusicLocal } = usePostMusicMap(reelIds);

  useEffect(() => {
    const unsub = subscribeGlobalMediaMuted(setMuted);
    return () => {
      unsub();
      stopAllMusic();
    };
  }, []);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const skipRef = useRef(0);

  const fetchReelsPage = useCallback(
    async (skip: number, append: boolean) => {
      if (!isSupabaseConfigured) {
        setReels(mapSeedReels());
        setLoading(false);
        setHasMore(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const [{ data, error }, followsRes] = await Promise.all([
          supabase
            .from('feed_posts')
            .select(REEL_SELECT)
            .eq('is_reel', true)
            .order('created_at', { ascending: false })
            .range(skip, skip + REELS_PAGE_SIZE - 1),
          !append && userId
            ? supabase.from('follows').select('following_id').eq('follower_id', userId)
            : Promise.resolve({ data: null }),
        ]);

        if (error) throw error;

        if (!append && followsRes.data) {
          const map: Record<string, FollowRelationStatus> = {};
          for (const row of followsRes.data as Array<{ following_id: string }>) {
            map[String(row.following_id)] = 'following';
          }
          setFollowStateMap(map);
        }

        const remoteRows = ((data ?? []) as FeedPost[]).map(mapSupabaseReel);
        setHasMore(remoteRows.length === REELS_PAGE_SIZE);
        skipRef.current = skip + remoteRows.length;

        if (!append) {
          if (remoteRows.length > 0) {
            setReels(remoteRows);
          } else {
            setReels(mapSeedReels());
            setHasMore(false);
          }
        } else if (remoteRows.length > 0) {
          setReels((prev) => {
            const seen = new Set(prev.map((r) => r.id));
            return [...prev, ...remoteRows.filter((r) => !seen.has(r.id))];
          });
        }
      } catch {
        if (!append) setReels(mapSeedReels());
        setHasMore(false);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    fetchReelsPage(0, false);
  }, [fetchReelsPage]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < reels.length) {
      setActiveIndex(idx);
      if (idx >= reels.length - 2 && hasMore && !loadingMore) {
        fetchReelsPage(skipRef.current, true);
      }
    }
  };

  const handleToggleLike = async (reelId: string) => {
    const target = reels.find((r) => r.id === reelId);
    if (!target) return;
    const nextLiked = !target.liked_by_me;
    const delta = nextLiked ? 1 : -1;

    setReels((prev) =>
      prev.map((r) =>
        r.id === reelId
          ? { ...r, liked_by_me: nextLiked, likes_count: Math.max(0, r.likes_count + delta) }
          : r
      )
    );

    if (!user || !isSupabaseConfigured || reelId.startsWith('reel-') || reelId.startsWith('user-reel-')) {
      return;
    }

    try {
      if (nextLiked) {
        await supabase.from('post_likes').insert({ post_id: reelId, user_id: user.id });
      } else {
        await supabase.from('post_likes').delete().eq('post_id', reelId).eq('user_id', user.id);
      }
    } catch {}
  };

  const handleToggleSave = async (reelId: string) => {
    const target = reels.find((r) => r.id === reelId);
    if (!target) return;
    const nextSaved = !target.saved_by_me;

    setReels((prev) =>
      prev.map((r) => (r.id === reelId ? { ...r, saved_by_me: nextSaved } : r))
    );

    if (!user || !isSupabaseConfigured || reelId.startsWith('reel-') || reelId.startsWith('user-reel-')) {
      showToast(nextSaved ? 'Saved to bookmarks 🔖' : 'Removed from saved', 'info');
      return;
    }

    try {
      if (nextSaved) {
        await supabase.from('saved_posts').insert({ user_id: user.id, post_id: reelId });
        showToast('Saved to bookmarks 🔖', 'success');
      } else {
        await supabase.from('saved_posts').delete().eq('user_id', user.id).eq('post_id', reelId);
        showToast('Removed from saved', 'info');
      }
    } catch {
      setReels((prev) =>
        prev.map((r) => (r.id === reelId ? { ...r, saved_by_me: target.saved_by_me } : r))
      );
    }
  };

  const handleToggleFollow = async (targetUserId: string) => {
    const curr: FollowRelationStatus = followStateMap[targetUserId] ?? 'none';
    if (!user || !isSupabaseConfigured || targetUserId.startsWith('seed')) {
      setFollowStateMap((prev) => ({
        ...prev,
        [targetUserId]: curr === 'following' ? 'none' : 'following',
      }));
      return;
    }

    try {
      if (curr === 'requested') {
        setFollowStateMap((prev) => ({ ...prev, [targetUserId]: 'none' }));
        await cancelFollowRequestRpc(targetUserId);
      } else if (curr === 'following') {
        setFollowStateMap((prev) => ({ ...prev, [targetUserId]: 'none' }));
        await unfollowUser(user.id, targetUserId);
      } else {
        setFollowStateMap((prev) => ({ ...prev, [targetUserId]: 'following' }));
        const nextStatus = await followUserRpc(targetUserId);
        setFollowStateMap((prev) => ({ ...prev, [targetUserId]: nextStatus }));
      }
    } catch (err) {
      setFollowStateMap((prev) => ({ ...prev, [targetUserId]: curr }));
      showToast(getFriendlyFollowError(err), 'error');
    }
  };

  return (
    <MobileShell>
      <div className="relative h-dvh w-full overflow-hidden bg-black text-white">
        {/* Top Bar Overlay */}
        <header className="pointer-events-none absolute top-0 left-0 right-0 z-30 flex h-14 items-center justify-between px-4 bg-gradient-to-b from-black/75 via-black/30 to-transparent">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/home'))}
              aria-label="Back"
              className="flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="font-display text-lg font-extrabold tracking-tight">Reels</h1>
          </div>

          <button
            type="button"
            onClick={() => navigate('/add?type=reel')}
            aria-label="Create reel"
            className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-md text-white hover:bg-white/25 cursor-pointer"
          >
            <Camera size={19} />
          </button>
        </header>

        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#EC4899]" />
          </div>
        ) : (
          <div
            ref={containerRef}
            onScroll={handleScroll}
            className="no-scrollbar h-full w-full snap-y snap-mandatory overflow-y-auto"
          >
            {reels.map((reel, idx) => (
              <ReelSlide
                key={reel.id}
                reel={reel}
                musicAttachment={musicMap[reel.id] ?? null}
                isActive={idx === activeIndex}
                isNextPreload={idx === activeIndex + 1}
                modalPaused={Boolean(activeSound || menuPost || activeCommentsPost || sharePost)}
                dataSaver={dataSaver}
                muted={muted}
                followStatus={
                  followStateMap[reel.user_id] ?? (reel.isFollowing ? 'following' : 'none')
                }
                currentUserId={user?.id}
                onToggleMute={() => setGlobalMediaMuted(!muted)}
                onToggleLike={handleToggleLike}
                onToggleSave={handleToggleSave}
                onToggleFollow={handleToggleFollow}
                onOpenComments={(r) => setActiveCommentsPost(r)}
                onOpenShare={(r) => setSharePost(r)}
                onOpenMenu={(r) => setMenuPost(r)}
                onOpenSoundSheet={(att) => setActiveSound(att)}
              />
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {activeCommentsPost && (
          <CommentsSheet
            post={activeCommentsPost}
            onClose={() => setActiveCommentsPost(null)}
            onCommentCountChange={(postId, delta) =>
              setReels((prev) =>
                prev.map((r) =>
                  r.id === postId
                    ? { ...r, comments_count: Math.max(0, r.comments_count + delta) }
                    : r
                )
              )
            }
          />
        )}
      </AnimatePresence>

      {sharePost && <ShareSheet post={sharePost} onClose={() => setSharePost(null)} />}

      {menuPost && (
        <PostMenu
          post={menuPost}
          musicAttachment={musicMap[menuPost.id] ?? null}
          onMusicUpdated={refreshPostMusic}
          onMusicRemoved={removePostMusicLocal}
          onClose={() => setMenuPost(null)}
          onToggleSave={handleToggleSave}
          onPostUpdated={(id, patch) =>
            setReels((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
          }
          onDeletePost={async (id) => {
            const targetReel = reels.find((r) => r.id === id);
            setReels((prev) => prev.filter((r) => r.id !== id));
            if (user && isSupabaseConfigured && !id.startsWith('reel-')) {
              const { error: delErr } = await supabase
                .from('posts')
                .delete()
                .eq('id', id)
                .eq('user_id', user.id);
              if (!delErr) {
                if (targetReel) {
                  void deleteMedia([
                    targetReel.videoUrl,
                    targetReel.posterUrl,
                    targetReel.media_url,
                    ...(targetReel.media?.map((m) => m.url) ?? []),
                  ]);
                }
                showToast('Reel deleted', 'info');
              }
            }
          }}
          onUserBlocked={(blockedId) =>
            setReels((prev) => prev.filter((r) => r.user_id !== blockedId))
          }
          onNotInterested={(id) => setReels((prev) => prev.filter((r) => r.id !== id))}
        />
      )}

      {activeSound && (
        <SoundSheet
          songId={activeSound.song_id}
          initialTitle={activeSound.title}
          initialArtist={activeSound.artist_name}
          initialDurationSec={activeSound.duration_sec}
          onClose={() => setActiveSound(null)}
        />
      )}
    </MobileShell>
  );
}
