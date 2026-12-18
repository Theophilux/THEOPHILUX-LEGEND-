import { ArrowRight, ShieldCheck, Sparkles, Target, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useIsAdultUser } from '../hooks/useDating';
import {
  APP_VERSION,
  LAST_SEEN_VERSION_KEY,
  WELCOME_TOUR_DONE_KEY,
  WELCOME_TOUR_PENDING_KEY,
} from '../lib/config';
import { GradientButton } from './GradientButton';

export function WelcomeTour() {
  const { ready: adultReady, isAdult } = useIsAdultUser();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!adultReady || typeof window === 'undefined') return;
    try {
      const pending = window.localStorage.getItem(WELCOME_TOUR_PENDING_KEY) === '1';
      const done = window.localStorage.getItem(WELCOME_TOUR_DONE_KEY) === '1';
      if (pending && !done) {
        setOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [adultReady]);

  if (!open || !adultReady) return null;

  const finishTour = () => {
    setOpen(false);
    try {
      window.localStorage.removeItem(WELCOME_TOUR_PENDING_KEY);
      window.localStorage.setItem(WELCOME_TOUR_DONE_KEY, '1');
      window.localStorage.setItem(LAST_SEEN_VERSION_KEY, APP_VERSION);
    } catch {
      // ignore storage errors
    }
  };

  const slides = [
    {
      emoji: '🔥',
      Icon: Sparkles,
      title: 'Welcome to Theophilux Connect',
      body: 'Share posts, Stories, and Reels with your inner circle across all 47 counties. Tap More ☰ anytime to explore every feature.',
    },
    {
      emoji: '🎯',
      Icon: Target,
      title: 'Dares, Games & Gems',
      body: 'Challenge friends to real-world dares, earn XP & Gems after friend approval, play Sheng Quiz & Trivia, and unlock custom rings in the Shop.',
    },
    {
      emoji: '🔒',
      Icon: ShieldCheck,
      title: 'Your Vibe, Your Rules',
      body: isAdult
        ? 'Switch on Private Account or Data Saver in Settings, manage Close Friends stories, and explore 18+ Dating safely when you are ready.'
        : 'Switch on Private Account or Data Saver anytime in Settings, share stories with Close Friends only, and control who sees your WhatsApp.',
    },
  ];

  const active = slides[step];
  const Icon = active.Icon;
  const isLast = step === slides.length - 1;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        role="dialog"
        aria-modal="true"
        aria-label="Welcome tour"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      >
        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="w-full max-w-[390px] rounded-3xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#15151F] p-6 space-y-5 shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#EC4899] tabular-nums">
              {step + 1} / {slides.length}
            </span>
            <button
              type="button"
              onClick={finishTour}
              aria-label="Skip welcome tour"
              className="inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <span>Skip</span>
              <X size={15} />
            </button>
          </div>

          <div className="flex flex-col items-center text-center space-y-3 py-2">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-gradient text-white shadow-brand-glow">
              <Icon size={28} />
            </div>
            <h2 className="font-display text-xl font-extrabold text-[#111118] dark:text-white">
              {active.title} {active.emoji}
            </h2>
            <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              {active.body}
            </p>
          </div>

          <div className="flex justify-center gap-1.5">
            {slides.map((s, idx) => (
              <span
                key={s.title}
                className={`h-1.5 rounded-full transition-all ${
                  idx === step ? 'w-6 bg-brand-gradient' : 'w-1.5 bg-black/15 dark:bg-white/20'
                }`}
              />
            ))}
          </div>

          <GradientButton
            onClick={() => {
              if (isLast) finishTour();
              else setStep((s) => s + 1);
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <span>{isLast ? "Let's go!" : 'Next'}</span>
              {!isLast && <ArrowRight size={16} />}
            </span>
          </GradientButton>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
