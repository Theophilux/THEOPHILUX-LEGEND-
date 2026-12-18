import { MessageCircle } from 'lucide-react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

export function Logo({ size = 'md', showText = true, className = '' }: LogoProps) {
  const iconBox =
    size === 'lg'
      ? 'h-16 w-16 rounded-2xl'
      : size === 'sm'
        ? 'h-9 w-9 rounded-xl'
        : 'h-11 w-11 rounded-2xl';

  const iconSize = size === 'lg' ? 30 : size === 'sm' ? 18 : 22;

  const textSize =
    size === 'lg'
      ? 'text-2xl sm:text-3xl'
      : size === 'sm'
        ? 'text-lg'
        : 'text-xl';

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <div
        className={`${iconBox} bg-brand-gradient shadow-brand-glow flex shrink-0 items-center justify-center text-white`}
        aria-hidden="true"
      >
        <MessageCircle size={iconSize} strokeWidth={2.4} className="fill-white/20" />
      </div>
      {showText && (
        <span
          className={`font-display ${textSize} text-brand-gradient font-extrabold tracking-tight whitespace-nowrap`}
        >
          Theophilux Connect
        </span>
      )}
    </div>
  );
}
