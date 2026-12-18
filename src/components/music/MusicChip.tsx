import { Loader2, Music, Pause, Play } from 'lucide-react';

interface MusicChipProps {
  title: string;
  artist: string;
  playing?: boolean;
  loading?: boolean;
  showPlayButton?: boolean;
  variant?: 'surface' | 'overlay';
  onTogglePlay?: () => void;
  onOpenSoundSheet?: () => void;
}

export function MusicChip({
  title,
  artist,
  playing = false,
  loading = false,
  showPlayButton = true,
  variant = 'surface',
  onTogglePlay,
  onOpenSoundSheet,
}: MusicChipProps) {
  const isOverlay = variant === 'overlay';
  const combinedText = `♪ ${title} · ${artist}`;
  const isLong = combinedText.length > 34;

  return (
    <div
      className={`inline-flex max-w-full min-h-[36px] items-center gap-1.5 rounded-full border pl-1.5 pr-3 py-1 transition-colors ${
        isOverlay
          ? 'border-white/20 bg-black/55 text-white backdrop-blur-md'
          : 'border-black/8 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.06] text-[#111118] dark:text-[#F5F5FA]'
      }`}
    >
      {showPlayButton ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay?.();
          }}
          aria-label={playing ? `Pause ${title}` : `Play ${title}`}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full cursor-pointer ${
            playing
              ? 'bg-[#EC4899] text-white'
              : isOverlay
              ? 'bg-white/15 text-white hover:bg-white/25'
              : 'bg-black/8 dark:bg-white/10 text-[#111118] dark:text-white'
          }`}
        >
          {loading ? (
            <Loader2 size={13} className="animate-spin" />
          ) : playing ? (
            <Pause size={12} />
          ) : (
            <Play size={12} className="ml-0.5" />
          )}
        </button>
      ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#EC4899]">
          <Music size={13} />
        </span>
      )}

      {playing && (
        <span className="flex h-3 shrink-0 items-end gap-0.5" aria-hidden="true">
          <span className="w-0.5 h-full rounded-full bg-[#EC4899] music-eq-bar-1" />
          <span className="w-0.5 h-2/3 rounded-full bg-[#EC4899] music-eq-bar-2" />
          <span className="w-0.5 h-4/5 rounded-full bg-[#EC4899] music-eq-bar-3" />
        </span>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenSoundSheet?.();
        }}
        aria-label={`Open sound details for ${title} by ${artist}`}
        className="min-w-0 max-w-[215px] overflow-hidden text-left text-xs font-semibold cursor-pointer hover:underline"
      >
        {playing && isLong ? (
          <span className="music-marquee-track whitespace-nowrap">
            <span className="pr-8">
              ♪ {title} · {artist}
            </span>
            <span className="pr-8" aria-hidden="true">
              ♪ {title} · {artist}
            </span>
          </span>
        ) : (
          <span className="block truncate">
            ♪ {title} · {artist}
          </span>
        )}
      </button>
    </div>
  );
}
