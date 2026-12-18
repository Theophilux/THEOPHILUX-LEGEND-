import {
  Bell,
  BellOff,
  BellRing,
  ExternalLink,
  Loader2,
  RefreshCw,
  Share,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { usePushNotifications } from '../hooks/usePushNotifications';
import {
  isPushLoginPromptDismissed,
  markPushLoginPromptDismissed,
} from '../lib/pushNotifications';
import { GradientButton } from './GradientButton';

export function NotificationGateModal() {
  const location = useLocation();
  const {
    support,
    permission,
    isSubscribed,
    loading,
    busy,
    enablePush,
    refreshStatus,
  } = usePushNotifications();

  const [dismissed, setDismissed] = useState(() => isPushLoginPromptDismissed());

  // Re-evaluate whenever user logs out and logs back in
  useEffect(() => {
    const onReset = () => setDismissed(isPushLoginPromptDismissed());
    window.addEventListener('tc:push-login-gate-reset', onReset);
    return () => window.removeEventListener('tc:push-login-gate-reset', onReset);
  }, []);

  if (
    loading ||
    dismissed ||
    isSubscribed ||
    permission === 'granted' ||
    support === 'unsupported' ||
    location.pathname === '/signup' ||
    location.pathname === '/login'
  ) {
    return null;
  }

  const handleDismiss = () => {
    markPushLoginPromptDismissed();
    setDismissed(true);
  };

  const handleAllow = async () => {
    const ok = await enablePush();
    if (ok) {
      setDismissed(true);
    }
  };

  const isIframe = support === 'embedded-iframe';
  const isIosInstall = support === 'needs-ios-install';
  const isDenied = support === 'supported' && permission === 'denied';
  const fullTabUrl = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Enable notifications"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-[400px] rounded-3xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#15151F] p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-brand-glow ${
                isIframe
                  ? 'bg-amber-500'
                  : isDenied
                    ? 'bg-rose-500'
                    : 'bg-brand-gradient'
              }`}
            >
              {isIframe ? (
                <ExternalLink size={22} />
              ) : isDenied ? (
                <BellOff size={22} />
              ) : (
                <BellRing size={22} />
              )}
            </span>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#111118] dark:text-white">
                {isIframe
                  ? 'Open full window for alerts'
                  : isIosInstall
                    ? 'Enable iPhone Alerts'
                    : isDenied
                      ? 'Notifications are blocked'
                      : 'Allow Notifications 🔔'}
              </h2>
              <p className="text-[11px] font-medium text-[#76768C] dark:text-[#9898B0]">
                Stay updated even when the app is closed
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Not now"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs sm:text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
          {isIframe
            ? 'Browsers pause notification prompts inside preview frames even if you allowed them in Site Settings. Open the full app tab to activate lock-screen alerts.'
            : isIosInstall
              ? 'On iPhone/iPad, tap Share → Add to Home Screen, then open the installed app to receive lock-screen alerts.'
              : isDenied
                ? 'Notifications are blocked for this site in your browser settings. Tap the tune/lock icon beside the address bar → Permissions → Notifications → Allow, then tap Check again.'
                : 'Get instant alerts when someone texts you, sends a voice note, likes or comments on your post, follows you, matches with you, or starts a Super Tournament.'}
        </p>

        <div className="space-y-2">
          {isIframe ? (
            <a
              href={fullTabUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleDismiss}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-brand-gradient px-5 text-sm font-bold text-white shadow-brand-glow"
            >
              <ExternalLink size={16} />
              <span>Open full app tab to allow</span>
            </a>
          ) : isIosInstall ? (
            <div className="flex items-center gap-2 rounded-2xl bg-black/4 dark:bg-white/6 px-3.5 py-2.5 text-xs font-semibold text-[#111118] dark:text-white">
              <Share size={15} className="shrink-0 text-[#EC4899]" />
              <span>Tap Share → Add to Home Screen</span>
            </div>
          ) : isDenied ? (
            <GradientButton onClick={() => void refreshStatus()}>
              <span className="inline-flex items-center gap-2">
                <RefreshCw size={15} />
                <span>I allowed it — check again</span>
              </span>
            </GradientButton>
          ) : (
            <GradientButton loading={busy} onClick={() => void handleAllow()}>
              <span className="inline-flex items-center gap-2">
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Bell size={16} />}
                <span>{busy ? 'Enabling alerts…' : 'Allow Notifications'}</span>
              </span>
            </GradientButton>
          )}

          <button
            type="button"
            onClick={handleDismiss}
            className="min-h-[42px] w-full rounded-full text-xs font-semibold text-[#76768C] hover:text-[#111118] dark:hover:text-white cursor-pointer"
          >
            {isIframe ? 'Continue in preview' : isIosInstall ? 'Got it' : 'Not now'}
          </button>
        </div>
      </div>
    </div>
  );
}
