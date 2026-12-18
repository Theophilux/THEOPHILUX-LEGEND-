import { Loader2, Music, Pause, Play, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMusicStatus } from '../../hooks/useMusicStatus';
import { useToast } from '../../hooks/useToast';
import {
  pauseCurrentMusic,
  startAudioSegment,
  stopAllMusic,
  subscribeAudioPlayback,
} from '../../lib/audioPreview';
import {
  formatMusicTime,
  resolveSongs,
  type SoundstripeTrack,
} from '../../lib/music';

interface SoundSheetProps {
  songId: string;
  initialTitle: string;
  initialArtist: string;
  initialDurationSec?: number;
  initialArtwork?: string | null;
  onUseSound?: (songId: string, resolvedTrack?: SoundstripeTrack | null) => void;
  onClose: () => void;
}

export function SoundSheet({
  songId,
  initialTitle,
  initialArtist,
  initialDurationSec = 30,
  initialArtwork = null,
  onUseSound,
  onClose,
}: SoundSheetProps) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { attribution } = useMusicStatus();

  const [track, setTrack] = useState<SoundstripeTrack | null>(null);
  const [loadingTrack, setLoadingTrack] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [playback, setPlayback] = useState({
    activeKey: null as string | null,
    playing: false,
    progress: 0,
    loadingKey: null as string | null,
  });

  const sheetKey = `sound-sheet-${songId}`;

  useEffect(() => {
    return subscribeAudioPlayback(setPlayback);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingTrack(true);
    setUnavailable(false);

    resolveSongs([songId], false)
      .then(({ tracksById, missingIds }) => {
        if (cancelled) return;
        const found = tracksById[songId] ?? null;
        setTrack(found);
        if (!found || missingIds.includes(songId)) {
          setUnavailable(true);
        }
      })
      .catch(() => {
        if (!cancelled) setTrack(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingTrack(false);
      });

    return () => {
      cancelled = true;
    };
  }, [songId]);

  const title = track?.title ?? initialTitle;
  const artist = track?.artist ?? initialArtist;
  const durationSec = track?.durationSec ?? initialDurationSec;
  const artwork = track?.artwork ?? initialArtwork;

  const isPlaying = playback.activeKey === sheetKey && playback.playing;
  const isAudioLoading = playback.loadingKey === sheetKey;

  const handleTogglePlay = async () => {
    if (isPlaying) {
      pauseCurrentMusic();
      return;
    }
    const ok = await startAudioSegment({
      key: sheetKey,
      previewUrl: track?.previewUrl ?? null,
      songId,
      startSec: 0,
      clipSec: Math.min(30, Math.max(1, durationSec)),
      volume: 1,
      muted: false,
      loop: false,
      maxPreviewSec: 30,
      onError: () => showToast('Could not play this sound right now.', 'error'),
    });
    if (!ok) {
      setUnavailable(true);
    }
  };

  const handleUseSound = () => {
    stopAllMusic();
    onClose();
    if (onUseSound) {
      onUseSound(songId, track);
    } else {
      navigate(`/add?songId=${encodeURIComponent(songId)}`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sound details"
      onClick={() => {
        stopAllMusic();
        onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-t-[32px] sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-[#111118] dark:text-[#F5F5FA] shadow-2xl overflow-hidden pb-safe"
      >
        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-5 py-4">
          <h3 className="font-display text-base font-bold">Sound</h3>
          <button
            type="button"
            onClick={() => {
              stopAllMusic();
              onClose();
            }}
            aria-label="Close sound details"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-brand-gradient flex items-center justify-center text-white shadow-md">
              {artwork ? (
                <img
                  src={artwork}
                  alt={artist}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Music size={30} />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-base font-extrabold leading-snug break-words">{title}</p>
              <p className="text-sm font-medium text-[#525266] dark:text-[#B4B4C7] break-words">
                {artist}
              </p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                {formatMusicTime(durationSec)}
              </p>
            </div>

            <button
              type="button"
              disabled={loadingTrack || unavailable}
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause sound' : 'Play sound'}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-black/12 dark:border-white/15 bg-[#F6F6FA] dark:bg-[#0B0B12] hover:border-[#EC4899] disabled:opacity-45 cursor-pointer"
            >
              {loadingTrack || isAudioLoading ? (
                <Loader2 size={18} className="animate-spin text-[#EC4899]" />
              ) : isPlaying ? (
                <Pause size={18} className="text-[#EC4899]" />
              ) : (
                <Play size={18} className="ml-0.5" />
              )}
            </button>
          </div>

          {unavailable ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-center text-xs font-semibold text-amber-600 dark:text-amber-300">
              This song is currently unavailable.
            </div>
          ) : (
            <button
              type="button"
              onClick={handleUseSound}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-brand-gradient px-5 text-sm font-bold text-white shadow-brand-glow cursor-pointer"
            >
              <Sparkles size={16} />
              <span>Use this sound</span>
            </button>
          )}
        </div>

        {attribution.showCredit && attribution.creditText && (
          <div className="border-t border-black/6 dark:border-white/8 px-5 py-2.5 text-center text-[11px] text-[#76768C] dark:text-[#9898B0]">
            {attribution.creditText}
          </div>
        )}
      </div>
    </div>
  );
}
