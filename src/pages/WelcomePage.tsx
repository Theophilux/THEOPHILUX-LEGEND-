import { AnimatePresence, motion } from 'motion/react';
import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GradientButton } from '../components/GradientButton';
import { Logo } from '../components/Logo';
import { MobileShell } from '../components/MobileShell';
import { useTheme } from '../hooks/useTheme';
import { savePendingReferral } from '../lib/config';

export function WelcomePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.sessionStorage.getItem('tc_splash_seen') !== '1';
  });

  const refParam =
    searchParams.get('ref') ||
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('ref')
      : null);

  useEffect(() => {
    if (refParam) {
      savePendingReferral(refParam);
    }
  }, [refParam]);

  useEffect(() => {
    if (!showSplash) return;
    const timer = window.setTimeout(() => {
      setShowSplash(false);
      window.sessionStorage.setItem('tc_splash_seen', '1');
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [showSplash]);

  return (
    <MobileShell>
      <AnimatePresence mode="wait">
        {showSplash ? (
          <motion.div
            key="splash"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.03 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center"
          >
            <motion.div
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              className="flex flex-col items-center gap-4"
            >
              <Logo size="lg" showText={false} />
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-brand-gradient">
                Theophilux Connect
              </h1>
            </motion.div>
            <p className="mt-3 text-sm font-medium text-[#525266] dark:text-[#9898B0]">
              Karibu. Loading the vibe...
            </p>
          </motion.div>
        ) : (
          <motion.main
            key="welcome"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-1 flex-col justify-between px-6 pt-5 pb-8"
          >
            {/* Top utility bar */}
            <div className="flex items-center justify-between">
              <Logo size="sm" />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7] transition-colors hover:text-[#111118] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
              >
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
            </div>

            {/* Hero centerpiece */}
            <div className="my-auto py-8">
              <div className="relative overflow-hidden rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-6">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 -right-20 h-48 w-48 rounded-full bg-brand-gradient opacity-20 blur-3xl"
                />
                <div className="relative space-y-4">
                  <p className="text-sm font-semibold text-[#EC4899]">Karibu! 👋</p>
                  <h1 className="font-display text-3xl leading-[1.15] font-extrabold tracking-tight text-balance text-[#111118] dark:text-white">
                    Where Gen Z connects, vibes and levels up 🔥
                  </h1>
                  <p className="text-[15px] leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                    Your inner circle across all 47 counties. Real friends, daily challenges, and
                    zero noise.
                  </p>

                  {/* Clean typographic highlights without pill clutter */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs font-medium text-[#76768C] dark:text-[#9898B0]">
                    <span>47 Counties</span>
                    <span aria-hidden="true">·</span>
                    <span>Private by default</span>
                    <span aria-hidden="true">·</span>
                    <span>Built for squad vibes</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Thumb-zone primary actions */}
            <div className="space-y-3">
              <GradientButton onClick={() => navigate('/signup')}>Create account</GradientButton>
              <GradientButton variant="secondary" onClick={() => navigate('/login')}>
                Log in
              </GradientButton>
              <p className="pt-1 text-center text-xs text-[#76768C] dark:text-[#9898B0]">
                13+ only · Made for friends in Kenya 🇰🇪
              </p>
            </div>
          </motion.main>
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
