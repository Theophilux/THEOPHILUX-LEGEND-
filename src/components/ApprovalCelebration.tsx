import confetti from 'canvas-confetti';
import { Sparkles, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect } from 'react';
import type { CelebrationPayload } from '../hooks/useAssignments';
import { notifyWalletRefresh } from '../hooks/useWallet';
import { GradientButton } from './GradientButton';

interface ApprovalCelebrationProps {
  payload: CelebrationPayload;
  onClose: () => void;
}

export function ApprovalCelebration({ payload, onClose }: ApprovalCelebrationProps) {
  useEffect(() => {
    notifyWalletRefresh();
    confetti({
      particleCount: payload.leveledUp ? 130 : 85,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#7C3AED', '#EC4899', '#F59E0B', '#10B981'],
    });
  }, [payload]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Dare approved celebration"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-6"
    >
      <motion.div
        initial={{ scale: 0.82, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-[390px] rounded-3xl border border-white/15 bg-[#15151F] p-7 text-center text-white shadow-2xl space-y-5"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close celebration"
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full text-[#B4B4C7] hover:bg-white/10 cursor-pointer"
        >
          <X size={19} />
        </button>

        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-brand-gradient text-4xl shadow-brand-glow">
          {payload.leveledUp && payload.newLevelEmoji ? payload.newLevelEmoji : '🎉'}
        </div>

        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-[#F59E0B]">
            <Sparkles size={13} />
            <span>{payload.leveledUp ? 'Approved + Level Up' : 'Proof Approved'}</span>
          </p>

          <h2 className="font-display text-2xl font-extrabold leading-tight">
            {payload.fromName} approved your dare! 🎉
          </h2>

          <p className="text-sm text-[#B4B4C7] line-clamp-2">{payload.title}</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5 space-y-1">
          <p className="font-display text-lg font-extrabold text-brand-gradient tabular-nums">
            +{payload.challengeXp}+5 XP · +{payload.challengeXp}+5 💎
          </p>
          <p className="text-xs text-[#9898B0] tabular-nums">
            Total earned: +{payload.totalXp} XP and +{payload.totalGems} gems
          </p>
        </div>

        {payload.leveledUp && payload.newLevel && (
          <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-4 py-3 space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#F59E0B]">
              LEVEL UP 🎉
            </p>
            <p className="font-display text-base font-bold text-white">
              Level {payload.newLevel} · {payload.newLevelName} {payload.newLevelEmoji}
            </p>
            <p className="text-xs text-[#E8E8F2]">
              Fire! Keep crushing dares with the squad.
            </p>
          </div>
        )}

        <GradientButton onClick={onClose}>Sawa! Keep going 🔥</GradientButton>
      </motion.div>
    </motion.div>
  );
}
