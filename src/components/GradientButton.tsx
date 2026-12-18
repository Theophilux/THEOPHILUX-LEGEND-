import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface GradientButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  fullWidth?: boolean;
}

export function GradientButton({
  children,
  loading = false,
  variant = 'primary',
  fullWidth = true,
  disabled,
  className = '',
  type = 'button',
  ...props
}: GradientButtonProps) {
  const isDisabled = disabled || loading;

  const baseStyles =
    'inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-full font-semibold text-sm sm:text-[15px] whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B12] active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer';

  const variantStyles =
    variant === 'primary'
      ? 'bg-brand-gradient text-white shadow-brand-glow hover:brightness-110'
      : variant === 'secondary'
        ? 'bg-white dark:bg-[#15151F] text-[#111118] dark:text-[#F5F5FA] border border-black/10 dark:border-white/12 hover:bg-black/[0.03] dark:hover:bg-white/[0.06]'
        : 'bg-transparent text-[#525266] dark:text-[#B4B4C7] hover:text-[#111118] dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.05]';

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`${baseStyles} ${variantStyles} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}
