import { Sparkles } from 'lucide-react';

interface TitleChipProps {
  title?: string | null;
  className?: string;
}

export function TitleChip({ title, className = '' }: TitleChipProps) {
  const trimmed = title?.trim();
  if (!trimmed) return null;

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-full border border-[#EC4899]/35 bg-gradient-to-r from-[#7C3AED]/14 via-[#EC4899]/14 to-[#F59E0B]/14 px-2.5 py-0.5 text-[11px] font-bold text-[#7C3AED] dark:text-[#F59E0B] ${className}`}
    >
      <Sparkles size={10} className="shrink-0 text-[#EC4899]" />
      <span className="truncate">{trimmed}</span>
    </span>
  );
}
