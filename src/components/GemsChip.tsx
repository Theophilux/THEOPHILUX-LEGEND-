import { useNavigate } from 'react-router-dom';
import { useWallet } from '../hooks/useWallet';

interface GemsChipProps {
  gems?: number;
  className?: string;
  onAfterNavigate?: () => void;
}

export function GemsChip({ gems, className = '', onAfterNavigate }: GemsChipProps) {
  const navigate = useNavigate();
  const { wallet } = useWallet();

  const amount = gems !== undefined ? gems : wallet?.gems ?? 0;

  const handleClick = () => {
    onAfterNavigate?.();
    navigate('/shop');
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`Gems wallet: ${amount} gems. Open Shop`}
      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border border-[#7C3AED]/30 bg-gradient-to-r from-[#7C3AED]/12 via-[#EC4899]/12 to-[#F59E0B]/12 px-3 py-1 text-xs font-extrabold text-[#111118] dark:text-white shadow-sm transition-transform active:scale-95 hover:border-[#EC4899]/60 cursor-pointer tabular-nums ${className}`}
    >
      <span aria-hidden="true">💎</span>
      <span>{amount.toLocaleString()}</span>
    </button>
  );
}
