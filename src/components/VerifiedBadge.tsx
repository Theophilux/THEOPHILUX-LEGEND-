interface VerifiedBadgeProps {
  size?: number;
  className?: string;
}

export function VerifiedBadge({ size = 14, className = '' }: VerifiedBadgeProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-label="Verified account"
      role="img"
      className={`inline-block shrink-0 align-middle ${className}`}
    >
      <circle cx="12" cy="12" r="10" fill="#3897F0" />
      <path
        d="M8.5 12.3L10.8 14.6L15.8 9.6"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
