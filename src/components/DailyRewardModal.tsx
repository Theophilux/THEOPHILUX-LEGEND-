import confetti from 'canvas-confetti';
import { Check, Gift, Loader2, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useWallet } from '../hooks/useWallet';
import type { ClaimDailyResult } from '../lib/types';
import { GradientButton } from './GradientButton';

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DailyRewardHost() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { wallet, claimDaily } = useWallet();

  const [open, setOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimedResult, setClaimedResult] = useState<ClaimDailyResult | null>(null);

  // Auto-open once per day when wallet says can_claim_daily
  useEffect(() => {
    if (!user || !wallet?.can_claim_daily) return;
    const storageKey = `tc_daily_prompt_${user.id}_${getTodayDateKey()}`;
    try {
      if (window.localStorage.getItem(storageKey)) return;
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // ignore storage quota
    }
    setClaimedResult(null);
    setOpen(true);
  }, [user, wallet?.can_claim_daily]);

  // Allow explicit trigger (e.g. Shop banner button)
  useEffect(() => {
    const onOpenManual = () => {
      if (!user) return;
      setClaimedResult(null);
      setOpen(true);
    };
    window.addEventListener('tc:open-daily-reward', onOpenManual);
    return () => window.removeEventListener('tc:open-daily-reward', onOpenManual);
  }, [user]);

  if (!user || !wallet) return null;

  // Cycle streak across 7-day display (1..7)
  const rawStreak = wallet.daily_streak;
  const currentCycleIndex = claimedResult
    ? ((claimedResult.streak - 1) % 7) + 1
    : wallet.can_claim_daily
    ? (rawStreak % 7) + 1
    : Math.max(1, ((rawStreak - 1) % 7) + 1);

  const handleClaim = async () => {
    if (claiming) return;
    setClaiming(true);
    try {
      const res = await claimDaily();
      if (res.already_claimed) {
        showToast("Today's daily reward was already claimed!", 'info');
        setOpen(false);
        return;
      }
      setClaimedResult(res);
      confetti({
        particleCount: res.streak % 7 === 0 ? 120 : 75,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#7C3AED', '#EC4899', '#F59E0B', '#10B981'],
      });
    } catch {
      showToast('Could not claim daily reward right now.', 'error');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Daily gems reward"
          onClick={() => {
            if (!claiming) setOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-5"
        >
          <motion.div
            initial={{ scale: 0.86, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[390px] rounded-3xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#15151F] p-6 text-center shadow-2xl space-y-5"
          >
            <button
              type="button"
              disabled={claiming}
              onClick={() => setOpen(false)}
              aria-label="Close daily reward"
              className="absolute right-3.5 top-3.5 flex h-10 w-10 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-gradient text-white shadow-brand-glow">
              <Gift size={30} />
            </div>

            {claimedResult ? (
              <div className="space-y-2">
                <p className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-widest text-emerald-500">
                  <Sparkles size={13} />
                  <span>Streak Day {claimedResult.streak}!</span>
                </p>
                <h2 className="font-display text-2xl font-extrabold text-[#111118] dark:text-white tabular-nums">
                  +{claimedResult.gems_gained} 💎 Claimed!
                </h2>
                <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
                  Come back tomorrow to keep your streak alive! Day 7 gives a big bonus 🎁
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#EC4899]">
                  Daily Check-in
                </p>
                <h2 className="font-display text-xl font-extrabold text-[#111118] dark:text-white">
                  Claim Your Daily Gems 💎
                </h2>
                <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
                  Day 7, 14, 21… unlock a big bonus gem drop!
                </p>
              </div>
            )}

            {/* 7-Day Streak Row */}
            <div className="grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
                const isToday = dayNum === currentCycleIndex;
                const isPast =
                  dayNum < currentCycleIndex || (Boolean(claimedResult) && isToday);
                const isBonus = dayNum === 7;

                return (
                  <div
                    key={dayNum}
                    className={`flex flex-col items-center justify-center rounded-2xl border py-2 px-1 text-center transition-all ${
                      isToday && !claimedResult
                        ? 'border-[#EC4899] bg-gradient-to-b from-[#7C3AED]/15 to-[#EC4899]/20 ring-2 ring-[#EC4899]/40'
                        : isPast
                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                        : isBonus
                        ? 'border-[#F59E0B]/45 bg-[#F59E0B]/10'
                        : 'border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12]'
                    }`}
                  >
                    <span className="text-[9.5px] font-bold uppercase text-[#76768C] dark:text-[#9898B0]">
                      D{dayNum}
                    </span>
                    <div className="mt-1 flex h-6 w-6 items-center justify-center text-sm">
                      {isPast ? (
                        <Check size={14} strokeWidth={3} className="text-emerald-500" />
                      ) : isBonus ? (
                        <span aria-label="Bonus day">🎁</span>
                      ) : (
                        <span>💎</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {claimedResult ? (
              <GradientButton onClick={() => setOpen(false)}>
                Sawa! Keep going 🔥
              </GradientButton>
            ) : (
              <button
                type="button"
                disabled={claiming}
                onClick={handleClaim}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-brand-gradient px-6 text-sm font-extrabold text-white shadow-brand-glow transition-transform active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {claiming ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Claiming...</span>
                  </>
                ) : (
                  <span>Claim daily reward 💎</span>
                )}
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
