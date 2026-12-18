import { Lock } from 'lucide-react';

interface ChipProps {
  emoji: string;
  label: string;
  selected?: boolean;
  disabled?: boolean;
  lockedNote?: string;
  onClick?: () => void;
  colorIndex?: number;
}

const ACCENT_TINTS = [
  'from-violet-500/15 to-fuchsia-500/15',
  'from-pink-500/15 to-amber-500/15',
  'from-amber-500/15 to-orange-500/15',
  'from-indigo-500/15 to-purple-500/15',
];

export function Chip({
  emoji,
  label,
  selected = false,
  disabled = false,
  lockedNote,
  onClick,
  colorIndex = 0,
}: ChipProps) {
  const tint = ACCENT_TINTS[colorIndex % ACCENT_TINTS.length];

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={selected}
      className={`group relative flex min-h-[54px] w-full items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] ${
        disabled
          ? 'cursor-not-allowed border-black/5 dark:border-white/6 bg-black/[0.02] dark:bg-white/[0.02] opacity-55'
          : selected
            ? 'cursor-pointer border-[#EC4899] bg-brand-gradient text-white shadow-brand-glow scale-[1.01]'
            : `cursor-pointer border-black/10 dark:border-white/10 bg-gradient-to-br ${tint} bg-white dark:bg-[#15151F] text-[#111118] dark:text-[#F5F5FA] hover:border-[#EC4899]/60 active:scale-[0.98]`
      }`}
    >
      <span className="text-lg leading-none shrink-0" aria-hidden="true">
        {emoji}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold leading-tight">{label}</p>
        {disabled && lockedNote && (
          <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-[#76768C] dark:text-[#9898B0]">
            <Lock size={10} aria-hidden="true" />
            <span>{lockedNote}</span>
          </p>
        )}
      </div>

      {disabled && !lockedNote && (
        <Lock size={14} className="shrink-0 text-[#76768C]" aria-hidden="true" />
      )}
    </button>
  );
}
