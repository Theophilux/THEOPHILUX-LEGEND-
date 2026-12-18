interface TypingIndicatorProps {
  names: string[];
  isGroup: boolean;
}

export function TypingIndicator({ names, isGroup }: TypingIndicatorProps) {
  if (names.length === 0) return null;

  const label = !isGroup
    ? 'typing'
    : names.length === 1
    ? `${names[0]} is typing`
    : `${names.length} people are typing`;

  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EC4899]">
      <span className="truncate max-w-[160px]">{label}</span>
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        <span className="h-1 w-1 rounded-full bg-[#EC4899] animate-bounce [animation-delay:0ms]" />
        <span className="h-1 w-1 rounded-full bg-[#EC4899] animate-bounce [animation-delay:150ms]" />
        <span className="h-1 w-1 rounded-full bg-[#EC4899] animate-bounce [animation-delay:300ms]" />
      </span>
    </span>
  );
}
