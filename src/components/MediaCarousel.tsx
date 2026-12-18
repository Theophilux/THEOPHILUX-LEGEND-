import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  ImageOff,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDataSaver } from '../hooks/useDataSaver';
import {
  getGlobalMediaMuted,
  setGlobalMediaMuted,
  subscribeGlobalMediaMuted,
} from '../lib/audioPreview';
import { parseSocialEmbed } from '../lib/socialEmbeds';
import type { PostMediaItem } from '../lib/types';

interface MediaCarouselProps {
  media?: PostMediaItem[] | null;
  fallbackUrl: string;
  fallbackType?: 'image' | 'video';
  altText?: string;
  onDoubleTapLike?: () => void;
  videoOriginalVolume?: number;
  onVideoPlayStateChange?: (playing: boolean) => void;
  onVideoLoopRestart?: () => void;
  onMuteStateChange?: (muted: boolean) => void;
  onUserDataSaverStart?: () => void;
}

function isLikelyVideoUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.mov') ||
    lower.includes('video')
  );
}

function VideoSlide({
  url,
  posterUrl,
  isActive,
  onTapVideo,
  videoOriginalVolume = 1,
  onVideoPlayStateChange,
  onVideoLoopRestart,
  onMuteStateChange,
  onUserDataSaverStart,
}: {
  url: string;
  posterUrl?: string;
  isActive: boolean;
  onTapVideo: () => void;
  videoOriginalVolume?: number;
  onVideoPlayStateChange?: (playing: boolean) => void;
  onVideoLoopRestart?: () => void;
  onMuteStateChange?: (muted: boolean) => void;
  onUserDataSaverStart?: () => void;
}) {
  const { dataSaver } = useDataSaver();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const prevTimeRef = useRef(0);
  const [muted, setMuted] = useState(() => getGlobalMediaMuted());
  const [paused, setPaused] = useState(() => dataSaver);
  const [userStarted, setUserStarted] = useState(false);
  const [visibleEnough, setVisibleEnough] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    setVideoFailed(false);
  }, [url]);

  useEffect(() => {
    return subscribeGlobalMediaMuted((nextMuted) => {
      setMuted(nextMuted);
    });
  }, []);

  useEffect(() => {
    if (dataSaver && !userStarted) {
      setPaused(true);
    }
  }, [dataSaver, userStarted]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const ratio = entries[0]?.intersectionRatio ?? 0;
        setVisibleEnough(ratio >= 0.6);
      },
      { threshold: [0, 0.3, 0.6, 0.9] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const clampedVol = Math.min(1, Math.max(0, videoOriginalVolume));
    el.volume = clampedVol;
    el.muted = muted;

    const allowAuto = !dataSaver || userStarted;
    if (isActive && visibleEnough && !paused && allowAuto) {
      Promise.resolve(el.play())
        .then(() => onVideoPlayStateChange?.(true))
        .catch(() => {});
    } else {
      el.pause();
      onVideoPlayStateChange?.(false);
    }
  }, [
    isActive,
    visibleEnough,
    paused,
    muted,
    dataSaver,
    userStarted,
    videoOriginalVolume,
    onVideoPlayStateChange,
  ]);

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (!userStarted) {
      setUserStarted(true);
      onUserDataSaverStart?.();
    }
    if (el.paused) {
      setPaused(false);
      el.volume = Math.min(1, Math.max(0, videoOriginalVolume));
      el.muted = muted;
      Promise.resolve(el.play())
        .then(() => onVideoPlayStateChange?.(true))
        .catch(() => {});
    } else {
      setPaused(true);
      el.pause();
      onVideoPlayStateChange?.(false);
    }
  };

  if (videoFailed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#15151F] text-[#76768C]">
        <ImageOff size={28} />
        <span className="text-xs">Video unavailable</span>
        <button
          type="button"
          onClick={() => setVideoFailed(false)}
          className="mt-1 rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold text-white/85 hover:bg-white/10 cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={() => {
        onTapVideo();
        handleTogglePlay();
      }}
      className="relative h-full w-full bg-black cursor-pointer"
    >
      <video
        ref={videoRef}
        src={url}
        poster={posterUrl}
        preload="metadata"
        playsInline
        loop
        muted={muted}
        onError={() => {
          console.warn('MEDIA_LOAD_FAILED', url);
          setVideoFailed(true);
        }}
        onTimeUpdate={(e) => {
          const curr = e.currentTarget.currentTime;
          if (prevTimeRef.current > 2 && curr < 0.5) {
            onVideoLoopRestart?.();
          }
          prevTimeRef.current = curr;
        }}
        className="h-full w-full object-cover"
      />

      {paused && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/25">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md">
            <Play size={26} className="ml-0.5 fill-white" />
          </div>
          {dataSaver && !userStarted && (
            <span className="rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-bold text-white/90">
              Data Saver · Tap to play
            </span>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          const next = !muted;
          setGlobalMediaMuted(next);
          setMuted(next);
          if (videoRef.current) {
            videoRef.current.muted = next;
          }
          onMuteStateChange?.(next);
        }}
        aria-label={muted ? 'Unmute video' : 'Mute video'}
        className="absolute right-3 bottom-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md transition-transform active:scale-95 cursor-pointer"
      >
        {muted ? <VolumeX size={16} /> : <Volume2 size={16} className="text-[#EC4899]" />}
      </button>

      <div className="pointer-events-none absolute left-3 bottom-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white/90">
        {paused ? <Play size={12} /> : <Pause size={12} />}
      </div>
    </div>
  );
}

export function MediaCarousel({
  media,
  fallbackUrl,
  fallbackType,
  altText = 'Post media',
  onDoubleTapLike,
  videoOriginalVolume = 1,
  onVideoPlayStateChange,
  onVideoLoopRestart,
  onMuteStateChange,
  onUserDataSaverStart,
}: MediaCarouselProps) {
  const slides = useMemo<PostMediaItem[]>(() => {
    if (Array.isArray(media) && media.length > 0) {
      return [...media].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    }
    const kind: 'image' | 'video' =
      fallbackType === 'video' || isLikelyVideoUrl(fallbackUrl) ? 'video' : 'image';
    return [{ url: fallbackUrl, kind, position: 0 }];
  }, [fallbackType, fallbackUrl, media]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showBigHeart, setShowBigHeart] = useState(false);
  const [brokenSlides, setBrokenSlides] = useState<Record<number, boolean>>({});
  const lastTapRef = useRef(0);
  const heartTimerRef = useRef<number | null>(null);

  const triggerHeart = () => {
    setShowBigHeart(true);
    if (heartTimerRef.current) window.clearTimeout(heartTimerRef.current);
    heartTimerRef.current = window.setTimeout(() => setShowBigHeart(false), 680);
  };

  const handleSlideTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      lastTapRef.current = 0;
      triggerHeart();
      onDoubleTapLike?.();
    } else {
      lastTapRef.current = now;
    }
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIndex && idx >= 0 && idx < slides.length) {
      setActiveIndex(idx);
    }
  };

  const scrollToSlide = (idx: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(slides.length - 1, idx));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    setActiveIndex(clamped);
  };

  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#15151F] select-none">
      {/* Slide counter pill e.g. 1/5 */}
      {slides.length > 1 && (
        <div className="pointer-events-none absolute right-3 top-3 z-20 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md tabular-nums">
          {activeIndex + 1}/{slides.length}
        </div>
      )}

      {/* Horizontal snap track */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="no-scrollbar flex h-full w-full snap-x snap-mandatory overflow-x-auto"
      >
        {slides.map((item, idx) => {
          const socialEmbed = parseSocialEmbed(item.url);
          return (
            <div
              key={`${item.url}-${idx}`}
              onClick={!socialEmbed && item.kind === 'image' ? handleSlideTap : undefined}
              className="relative h-full w-full shrink-0 snap-center cursor-pointer"
            >
              {socialEmbed ? (
                <div className="relative h-full w-full bg-black">
                  <iframe
                    src={socialEmbed.embedUrl}
                    title={altText || `${socialEmbed.label} Video`}
                    loading="lazy"
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                    sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="h-full w-full border-0 bg-black"
                  />
                  <a
                    href={socialEmbed.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[10.5px] font-bold text-white backdrop-blur-md hover:bg-black/90"
                  >
                    <ExternalLink size={11} />
                    <span>{socialEmbed.label}</span>
                  </a>
                </div>
              ) : item.kind === 'video' ? (
                <VideoSlide
                  url={item.url}
                  posterUrl={
                    fallbackUrl && !isLikelyVideoUrl(fallbackUrl) && fallbackUrl !== item.url
                      ? fallbackUrl
                      : undefined
                  }
                  isActive={idx === activeIndex}
                  onTapVideo={handleSlideTap}
                  videoOriginalVolume={videoOriginalVolume}
                  onVideoPlayStateChange={onVideoPlayStateChange}
                  onVideoLoopRestart={onVideoLoopRestart}
                  onMuteStateChange={onMuteStateChange}
                  onUserDataSaverStart={onUserDataSaverStart}
                />
              ) : !brokenSlides[idx] ? (
                <img
                  src={item.url}
                  alt={altText}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() => {
                    console.warn('MEDIA_LOAD_FAILED', item.url);
                    setBrokenSlides((prev) => ({ ...prev, [idx]: true }));
                  }}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#76768C]">
                  <ImageOff size={28} />
                  <span className="text-xs">Image unavailable</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Desktop Left/Right Nav Arrows */}
      {slides.length > 1 && activeIndex > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            scrollToSlide(activeIndex - 1);
          }}
          aria-label="Previous media"
          className="absolute left-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/75 cursor-pointer"
        >
          <ChevronLeft size={18} />
        </button>
      )}
      {slides.length > 1 && activeIndex < slides.length - 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            scrollToSlide(activeIndex + 1);
          }}
          aria-label="Next media"
          className="absolute right-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/75 cursor-pointer"
        >
          <ChevronRight size={18} />
        </button>
      )}

      {/* Slide Dots */}
      {slides.length > 1 && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/40 px-2 py-1 backdrop-blur-sm">
          {slides.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === activeIndex ? 'w-3 bg-[#EC4899]' : 'w-1.5 bg-white/55'
              }`}
            />
          ))}
        </div>
      )}

      {/* Double-tap heart burst */}
      <AnimatePresence>
        {showBigHeart && (
          <motion.div
            initial={{ opacity: 0, scale: 0.45 }}
            animate={{ opacity: 1, scale: 1.15 }}
            exit={{ opacity: 0, scale: 1.35 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
          >
            <Heart
              size={88}
              className="fill-[#EC4899] text-[#EC4899] drop-shadow-[0_10px_24px_rgba(236,72,153,0.65)]"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
