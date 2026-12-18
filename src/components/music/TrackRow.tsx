import { Loader2, Music, Pause, Play } from 'lucide-react';
import { formatMusicTime, type SoundstripeEnergy, type SoundstripeTrack } from '../../lib/music';

interface TrackRowProps {
  track: SoundstripeTrack;
  isActive: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  progress: number; // 0..1
  onTogglePreview: (track: SoundstripeTrack) => void;
  onSelectTrack: (track: SoundstripeTrack) => void;
}

function formatEnergyLabel(energy: SoundstripeEnergy | null): string | null {
  if (!energy) return null;
  if (energy === 'very_low') return 'Chill';
  if (energy === 'low') return 'Low';
  if (energy === 'medium') return 'Med';
  if (energy === 'high') return 'High';
  return null;
}

export function TrackRow({
  track,
  isActive,
  isPlaying,
  isLoading,
  progress,
  onTogglePreview,
  onSelectTrack,
}: TrackRowProps) {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - (isActive ? Math.min(1, Math.max(0, progress)) : 0));
  const energyLabel = formatEnergyLabel(track.energy);

  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border p-2.5 transition-colors ${
        isActive
          ? 'border-[#EC4899]/55 bg-[#EC4899]/8'
          : 'border-black/6 dark:border-white/8 bg-[#F6F6FA]/70 dark:bg-[#0B0B12]/70'
      }`}
    >
      {/* Artwork */}
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-brand-gradient flex items-center justify-center text-white">
        {track.artwork ? (
          <img
            src={track.artwork}
            alt={track.artist}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <Music size={20} />
        )}
      </div>

      {/* Exact unmodified title & artist + metadata */}
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <p className="truncate text-sm font-bold text-[#111118] dark:text-[#F5F5FA]">
            {track.title}
          </p>
          {track.explicit && (
            <span
              title="Explicit"
              className="inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded bg-black/15 dark:bg-white/15 px-1 text-[9px] font-extrabold text-[#111118] dark:text-white"
            >
              E
            </span>
          )}
        </div>

        <p className="truncate text-xs text-[#525266] dark:text-[#B4B4C7]">{track.artist}</p>

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-semibold text-[#76768C] dark:text-[#9898B0]">
          <span className="tabular-nums">{formatMusicTime(track.durationSec)}</span>
          {typeof track.bpm === 'number' && track.bpm > 0 && (
            <span className="rounded bg-black/6 dark:bg-white/8 px-1.5 py-0.5 tabular-nums">
              {Math.round(track.bpm)} BPM
            </span>
          )}
          {energyLabel && (
            <span className="rounded bg-black/6 dark:bg-white/8 px-1.5 py-0.5">
              {energyLabel}
            </span>
          )}
        </div>
      </div>

      {/* Play/Pause with circular progress ring */}
      <button
        type="button"
        onClick={() => onTogglePreview(track)}
        aria-label={isPlaying ? `Pause ${track.title}` : `Preview ${track.title}`}
        className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
      >
        <svg className="absolute inset-0 h-11 w-11 -rotate-90" viewBox="0 0 40 40">
          <circle
            cx="20"
            cy="20"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="text-black/10 dark:text-white/15"
          />
          {isActive && (
            <circle
              cx="20"
              cy="20"
              r={radius}
              fill="none"
              stroke="#EC4899"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          )}
        </svg>
        {isLoading ? (
          <Loader2 size={15} className="animate-spin text-[#EC4899]" />
        ) : isPlaying ? (
          <Pause size={15} className="text-[#EC4899]" />
        ) : (
          <Play size={15} className="ml-0.5 text-[#111118] dark:text-white" />
        )}
      </button>

      {/* Use Button */}
      <button
        type="button"
        onClick={() => onSelectTrack(track)}
        className="flex min-h-[40px] shrink-0 items-center justify-center rounded-full bg-brand-gradient px-3.5 text-xs font-bold text-white shadow-sm hover:brightness-105 active:scale-95 cursor-pointer"
      >
        Use
      </button>
    </div>
  );
}
