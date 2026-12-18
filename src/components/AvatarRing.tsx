import type { RingStyle } from '../lib/types';
import { Avatar } from './Avatar';

interface AvatarRingProps {
  src?: string | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  ringStyle?: RingStyle | null;
  fallbackBrandRing?: boolean;
  isActive?: boolean;
  className?: string;
}

const RING_CLASS_MAP: Record<RingStyle, string> = {
  gold: 'ring-style-gold',
  fire: 'ring-style-fire',
  neon: 'ring-style-neon',
  rainbow: 'ring-style-rainbow',
};

const PADDING_MAP = {
  sm: 'p-[2.5px]',
  md: 'p-[3px]',
  lg: 'p-[3.5px]',
  xl: 'p-[4px]',
};

export function AvatarRing({
  src,
  name = 'Friend',
  size = 'md',
  ringStyle,
  fallbackBrandRing = false,
  isActive = false,
  className = '',
}: AvatarRingProps) {
  const hasCosmetic = Boolean(ringStyle && RING_CLASS_MAP[ringStyle]);
  const showAnyRing = hasCosmetic || fallbackBrandRing;

  if (!showAnyRing) {
    return (
      <Avatar
        src={src}
        name={name}
        size={size}
        isActive={isActive}
        className={className}
      />
    );
  }

  const ringClass = hasCosmetic
    ? RING_CLASS_MAP[ringStyle as RingStyle]
    : 'bg-brand-gradient shadow-brand-glow';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${PADDING_MAP[size]} ${className}`}
    >
      {/* Animated gradient halo ring stays behind avatar so image does not rotate */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 rounded-full ${ringClass}`}
      />
      <div className="relative z-10 rounded-full ring-2 ring-[#F6F6FA] dark:ring-[#0B0B12]">
        <Avatar src={src} name={name} size={size} isActive={isActive} />
      </div>
    </div>
  );
}
