import confetti from 'canvas-confetti';
import { MessageCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect } from 'react';
import type { DatingCandidate } from '../lib/types';
import { Avatar } from './Avatar';
import { GradientButton } from './GradientButton';

interface MatchModalProps {
  myAvatarUrl?: string | null;
  myName: string;
  matchedCandidate: DatingCandidate;
  onSendMessage: () => void;
  onKeepSwiping: () => void;
}

export function MatchModal({
  myAvatarUrl,
  myName,
  matchedCandidate,
  onSendMessage,
  onKeepSwiping,
}: MatchModalProps) {
  useEffect(() => {
    confetti({
      particleCount: 110,
      spread: 80,
      origin: { y: 0.55 },
      colors: ['#7C3AED', '#EC4899', '#F59E0B', '#10B981'],
    });
  }, []);

  const theirPhoto = matchedCandidate.photos[0] || matchedCandidate.avatar_url;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="It's a Match"
      className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-[#7C3AED]/95 via-[#EC4899]/95 to-[#F59E0B]/95 p-6 backdrop-blur-md"
    >
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[380px] rounded-3xl border border-white/25 bg-[#0B0B12]/75 p-7 text-center text-white shadow-2xl backdrop-blur-lg space-y-6"
      >
        <div className="space-y-1">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#F59E0B]">
            Boom! Vibes aligned ✨
          </p>
          <h2 className="font-display text-3xl font-extrabold">It&apos;s a Match! 💘</h2>
          <p className="text-sm text-white/85">
            You and {matchedCandidate.display_name} liked each other.
          </p>
        </div>

        <div className="flex items-center justify-center -space-x-4 py-2">
          <div className="rounded-full border-4 border-white/80 shadow-xl">
            <Avatar src={myAvatarUrl} name={myName} size="xl" />
          </div>
          <div className="rounded-full border-4 border-white/80 shadow-xl">
            <Avatar
              src={theirPhoto}
              name={matchedCandidate.display_name}
              size="xl"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <GradientButton onClick={onSendMessage}>
            <span className="inline-flex items-center gap-2">
              <MessageCircle size={18} />
              <span>Send a message</span>
            </span>
          </GradientButton>

          <button
            type="button"
            onClick={onKeepSwiping}
            className="min-h-[48px] w-full rounded-full border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            Keep swiping
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
