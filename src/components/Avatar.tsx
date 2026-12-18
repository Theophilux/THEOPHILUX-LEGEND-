import { useState } from 'react';
import { getInitials } from '../lib/imageUtils';

interface AvatarProps {
  src?: string | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  ring?: boolean;
  isActive?: boolean;
  className?: string;
}

export function Avatar({
  src,
  name = 'Friend',
  size = 'md',
  ring = false,
  isActive = false,
  className = '',
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  const sizeMap = {
    sm: 'h-9 w-9 text-xs',
    md: 'h-12 w-12 text-sm',
    lg: 'h-20 w-20 text-xl',
    xl: 'h-28 w-28 text-2xl',
  };

  const dotSizeMap = {
    sm: 'h-2.5 w-2.5 right-0 bottom-0',
    md: 'h-3 w-3 right-0 bottom-0',
    lg: 'h-3.5 w-3.5 right-1 bottom-1',
    xl: 'h-4 w-4 right-1.5 bottom-1.5',
  };

  const showImage = Boolean(src) && !imgError;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${
        ring ? 'bg-brand-gradient p-[2.5px] shadow-brand-glow' : ''
      } ${className}`}
    >
      <div
        className={`${sizeMap[size]} flex items-center justify-center overflow-hidden rounded-full bg-brand-gradient font-display font-bold text-white select-none ${
          ring ? 'ring-2 ring-[#F6F6FA] dark:ring-[#0B0B12]' : ''
        }`}
      >
        {showImage ? (
          <img
            src={src ?? undefined}
            alt={`${name}'s avatar`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {isActive && (
        <span
          aria-label="Active now"
          className={`absolute ${dotSizeMap[size]} rounded-full border-2 border-[#F6F6FA] dark:border-[#0B0B12] bg-emerald-500`}
        />
      )}
    </div>
  );
}
