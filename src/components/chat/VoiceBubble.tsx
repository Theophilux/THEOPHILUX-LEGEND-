import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatDurationSeconds } from '../../lib/timeUtils';

interface VoiceBubbleProps {
  audioUrl: string;
  durationSeconds?: number | null;
  isMine: boolean;
}

const WAVEFORM_BARS = [
  32, 56, 40, 78, 92, 62, 48, 86, 70, 38, 66, 95, 58, 44, 82, 68, 50, 88, 60, 42, 74, 52, 64, 36,
];

const SPEEDS = [1, 1.5, 2] as const;

export function VoiceBubble({ audioUrl, durationSeconds, isMine }: VoiceBubbleProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalTime, setTotalTime] = useState(durationSeconds ?? 0);
  const [speedIdx, setSpeedIdx] = useState(0);

  useEffect(() => {
    if (durationSeconds && durationSeconds > 0) {
      setTotalTime(durationSeconds);
    }
  }, [durationSeconds]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = SPEEDS[speedIdx];
  }, [speedIdx]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const cycleSpeed = () => {
    setSpeedIdx((i) => (i + 1) % SPEEDS.length);
  };

  const progress = totalTime > 0 ? Math.min(1, currentTime / totalTime) : 0;
  const speed = SPEEDS[speedIdx];

  return (
    <div className="flex min-w-[220px] max-w-[260px] items-center gap-2.5 py-0.5">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setTotalTime(d);
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
      />

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          togglePlay();
        }}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full cursor-pointer transition-transform active:scale-95 ${
          isMine
            ? 'bg-white text-[#EC4899]'
            : 'bg-brand-gradient text-white shadow-sm'
        }`}
      >
        {playing ? (
          <Pause size={16} className="fill-current" />
        ) : (
          <Play size={16} className="fill-current ml-0.5" />
        )}
      </button>

      <div className="min-w-0 flex-1 space-y-1">
        <div
          className="flex h-6 items-center gap-[2.5px] cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            const el = audioRef.current;
            if (!el || totalTime <= 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            el.currentTime = ratio * totalTime;
            setCurrentTime(el.currentTime);
          }}
        >
          {WAVEFORM_BARS.map((heightPct, idx) => {
            const barRatio = idx / WAVEFORM_BARS.length;
            const filled = barRatio <= progress;
            return (
              <span
                key={idx}
                style={{ height: `${Math.max(22, heightPct)}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  filled
                    ? isMine
                      ? 'bg-white'
                      : 'bg-[#EC4899]'
                    : isMine
                    ? 'bg-white/35'
                    : 'bg-black/20 dark:bg-white/25'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10.5px] font-semibold tabular-nums">
          <span className={isMine ? 'text-white/85' : 'text-[#76768C] dark:text-[#9898B0]'}>
            {formatDurationSeconds(playing || currentTime > 0 ? currentTime : totalTime)}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              cycleSpeed();
            }}
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold cursor-pointer ${
              isMine
                ? 'bg-white/20 text-white hover:bg-white/30'
                : 'bg-black/8 dark:bg-white/12 text-[#111118] dark:text-white'
            }`}
          >
            {speed}x
          </button>
        </div>
      </div>
    </div>
  );
}
