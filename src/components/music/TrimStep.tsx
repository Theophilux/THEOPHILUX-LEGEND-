import { ArrowLeft, Check, Music, Pause, Play, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  pauseCurrentMusic,
  setCurrentMusicVolume,
  startAudioSegment,
  stopAllMusic,
  subscribeAudioPlayback,
} from '../../lib/audioPreview';
import {
  formatMusicTime,
  type MusicSelectionDraft,
  type SoundstripeTrack,
} from '../../lib/music';

interface TrimStepProps {
  track: SoundstripeTrack;
  maxClipSec: number; // e.g. 15 for stories, 30 for photos, min(90, videoDur) for videos/reels
  hasOriginalAudio: boolean;
  initialStartSec?: number;
  initialMusicVolume?: number;
  initialOriginalVolume?: number;
  canRemove?: boolean;
  onBack: () => void;
  onRemove?: () => void;
  onConfirm: (selection: MusicSelectionDraft) => void;
}

export function TrimStep({
  track,
  maxClipSec,
  hasOriginalAudio,
  initialStartSec = 0,
  initialMusicVolume = 1,
  initialOriginalVolume = 0.5,
  canRemove = false,
  onBack,
  onRemove,
  onConfirm,
}: TrimStepProps) {
  const effectiveClipSec = useMemo(() => {
    const safeTrackDur = Math.max(1, Math.floor(track.durationSec || 30));
    const safeCap = Math.max(1, Math.round(maxClipSec || 30));
    return Math.min(safeTrackDur, safeCap);
  }, [maxClipSec, track.durationSec]);

  const maxStartSec = useMemo(() => {
    return Math.max(0, Math.floor((track.durationSec || 30) - effectiveClipSec));
  }, [effectiveClipSec, track.durationSec]);

  const [startSec, setStartSec] = useState(() =>
    Math.min(maxStartSec, Math.max(0, Math.floor(initialStartSec)))
  );
  const [musicVolume, setMusicVolume] = useState(initialMusicVolume);
  const [originalVolume, setOriginalVolume] = useState(initialOriginalVolume);
  const [playback, setPlayback] = useState({ playing: false, progress: 0 });

  const previewKey = `trim-${track.id}`;

  useEffect(() => {
    return subscribeAudioPlayback((st) => {
      if (st.activeKey === previewKey) {
        setPlayback({ playing: st.playing, progress: st.progress });
      } else {
        setPlayback({ playing: false, progress: 0 });
      }
    });
  }, [previewKey]);

  useEffect(() => {
    return () => {
      stopAllMusic();
    };
  }, []);

  const handleTogglePlay = () => {
    if (playback.playing) {
      pauseCurrentMusic();
      return;
    }
    void startAudioSegment({
      key: previewKey,
      previewUrl: track.previewUrl,
      songId: track.id,
      startSec,
      clipSec: effectiveClipSec,
      volume: musicVolume,
      muted: false,
      loop: true,
      maxPreviewSec: 90,
    });
  };

  const handleStartChange = (nextStart: number) => {
    const clamped = Math.min(maxStartSec, Math.max(0, nextStart));
    setStartSec(clamped);
    if (playback.playing) {
      void startAudioSegment({
        key: previewKey,
        previewUrl: track.previewUrl,
        songId: track.id,
        startSec: clamped,
        clipSec: effectiveClipSec,
        volume: musicVolume,
        muted: false,
        loop: true,
        maxPreviewSec: 90,
      });
    }
  };

  const handleMusicVolumeChange = (val: number) => {
    setMusicVolume(val);
    setCurrentMusicVolume(val, false);
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-5 py-4 space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            stopAllMusic();
            onBack();
          }}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-bold text-[#525266] dark:text-[#B4B4C7] hover:text-[#111118] dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft size={16} />
          <span>Change song</span>
        </button>

        <span className="rounded-full bg-[#EC4899]/15 px-3 py-1 text-xs font-bold text-[#EC4899] tabular-nums">
          {effectiveClipSec}s clip
        </span>
      </div>

      {/* Selected Track Summary */}
      <div className="flex items-center gap-3.5 rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3.5">
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-brand-gradient flex items-center justify-center text-white">
          {track.artwork ? (
            <img
              src={track.artwork}
              alt={track.artist}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <Music size={22} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-[#111118] dark:text-white">
            {track.title}
          </p>
          <p className="truncate text-xs text-[#525266] dark:text-[#B4B4C7]">{track.artist}</p>
        </div>
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={playback.playing ? 'Pause snippet' : 'Play snippet'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow cursor-pointer"
        >
          {playback.playing ? <Pause size={18} /> : <Play size={18} className="ml-0.5" />}
        </button>
      </div>

      {/* Start Time Slider */}
      <div className="space-y-2.5 rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-4">
        <div className="flex items-center justify-between text-xs font-bold">
          <span>Choose the part</span>
          <span className="text-[#EC4899] tabular-nums">
            {formatMusicTime(startSec)} – {formatMusicTime(startSec + effectiveClipSec)}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={Math.max(1, maxStartSec)}
          step={1}
          disabled={maxStartSec === 0}
          value={startSec}
          onChange={(e) => handleStartChange(Number(e.target.value))}
          aria-label="Clip start time"
          className="w-full accent-[#EC4899] cursor-pointer"
        />

        <div className="flex items-center justify-between text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
          <span>0:00</span>
          <span>Track length: {formatMusicTime(track.durationSec)}</span>
        </div>

        {playback.playing && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-brand-gradient transition-all duration-100"
              style={{ width: `${Math.round(playback.progress * 100)}%` }}
            />
          </div>
        )}
      </div>

      {/* Volume Mixing */}
      <div className="space-y-4 rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="flex items-center gap-1.5">
              <Music size={14} className="text-[#EC4899]" />
              <span>Music volume</span>
            </span>
            <span className="tabular-nums text-[#76768C] dark:text-[#9898B0]">
              {Math.round(musicVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={musicVolume}
            onChange={(e) => handleMusicVolumeChange(Number(e.target.value))}
            aria-label="Music volume"
            className="w-full accent-[#EC4899] cursor-pointer"
          />
        </div>

        {hasOriginalAudio && (
          <div className="space-y-1.5 pt-2 border-t border-black/6 dark:border-white/8">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5">
                {originalVolume === 0 ? (
                  <VolumeX size={14} className="text-[#76768C]" />
                ) : (
                  <Volume2 size={14} className="text-[#7C3AED]" />
                )}
                <span>Original sound</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOriginalVolume(originalVolume === 0 ? 0.5 : 0)}
                  className="rounded-full border border-black/10 dark:border-white/15 px-2.5 py-0.5 text-[11px] font-bold cursor-pointer"
                >
                  {originalVolume === 0 ? 'Unmute' : 'Mute'}
                </button>
                <span className="tabular-nums text-[#76768C] dark:text-[#9898B0]">
                  {Math.round(originalVolume * 100)}%
                </span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={originalVolume}
              onChange={(e) => setOriginalVolume(Number(e.target.value))}
              aria-label="Original sound volume"
              className="w-full accent-[#7C3AED] cursor-pointer"
            />
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-2.5 pt-1">
        <button
          type="button"
          onClick={() => {
            stopAllMusic();
            onConfirm({
              track,
              start_sec: startSec,
              clip_sec: effectiveClipSec,
              music_volume: musicVolume,
              original_volume: hasOriginalAudio ? originalVolume : 0,
            });
          }}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-brand-gradient px-5 text-sm font-bold text-white shadow-brand-glow cursor-pointer"
        >
          <Check size={16} />
          <span>Done</span>
        </button>

        {canRemove && onRemove && (
          <button
            type="button"
            onClick={() => {
              stopAllMusic();
              onRemove();
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 text-xs font-bold text-rose-500 hover:bg-rose-500/15 cursor-pointer"
          >
            <Trash2 size={14} />
            <span>Remove music</span>
          </button>
        )}
      </div>
    </div>
  );
}
