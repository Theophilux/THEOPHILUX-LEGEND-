import { getLevelInfo } from '../lib/levels';

interface LevelBadgeProps {
  xp: number | null | undefined;
  size?: 'sm' | 'md';
}

export function LevelBadge({ xp, size = 'md' }: LevelBadgeProps) {
  const info = getLevelInfo(xp);

  if (size === 'sm') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#EC4899] whitespace-nowrap shrink-0">
        <span>Lv {info.level}</span>
        <span>{info.name}</span>
        <span aria-hidden="true">{info.emoji}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-gradient px-3 py-1 text-xs font-bold text-white shadow-sm whitespace-nowrap shrink-0">
      <span>{info.label}</span>
    </span>
  );
}
