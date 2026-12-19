interface AffinityRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  darkSurface?: boolean;
}

export function AffinityRing({
  score,
  size = 42,
  strokeWidth = 2.6,
  darkSurface = false,
}: AffinityRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const gradId = `affinity-grad-${size}-${darkSurface ? 'd' : 'l'}`;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={`${clamped}% affinity`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#E11D48" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={darkSurface ? 'rgba(255,255,255,0.18)' : 'rgba(124,124,150,0.22)'}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-500"
        />
      </svg>
      <span
        className={`absolute font-sans text-[10px] font-bold tabular-nums leading-none ${
          darkSurface ? 'text-white' : 'text-[#111118] dark:text-[#F5F5FA]'
        }`}
      >
        {clamped}%
      </span>
    </div>
  );
}
