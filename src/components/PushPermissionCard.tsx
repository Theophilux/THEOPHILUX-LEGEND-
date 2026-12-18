import {
  Bell,
  BellOff,
  BellRing,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
  Share,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { dismissPushBanner, isPushBannerDismissed } from '../lib/pushNotifications';

interface PushPermissionCardProps {
  variant?: 'settings' | 'banner';
}

export function PushPermissionCard({ variant = 'settings' }: PushPermissionCardProps) {
  const {
    support,
    permission,
    isSubscribed,
    loading,
    busy,
    testing,
    enablePush,
    disablePush,
    sendTest,
    refreshStatus,
  } = usePushNotifications();

  const [dismissed, setDismissed] = useState(() =>
    variant === 'banner' ? isPushBannerDismissed() : false
  );

  if (loading) return null;

  const fullTabUrl = typeof window !== 'undefined' ? window.location.href : '/';

  // Compact banner in Notifications & Chats hides once enabled, unsupported, or dismissed
  if (variant === 'banner') {
    if (isSubscribed || dismissed || support === 'unsupported' || permission === 'denied') {
      return null;
    }

    return (
      <div className="mx-4 mt-3 flex items-start gap-3 rounded-2xl border border-[#EC4899]/30 bg-gradient-to-r from-[#7C3AED]/10 via-[#EC4899]/10 to-[#F59E0B]/10 p-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-sm">
          <BellRing size={18} />
        </span>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#111118] dark:text-white">
                {support === 'embedded-iframe'
                  ? 'Open full window for notifications'
                  : 'Get alerts even when the app is closed'}
              </p>
              <p className="text-[11px] leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                {support === 'embedded-iframe' ? (
                  'Your browser pauses alerts inside the preview frame. Open the app in its own tab to activate them.'
                ) : support === 'needs-ios-install' ? (
                  <>
                    Tap <Share size={11} className="inline -mt-0.5 text-[#EC4899]" /> Share → Add to
                    Home Screen on iPhone first.
                  </>
                ) : (
                  'Instant alerts for texts, likes, comments, follows, matches & tournaments.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                dismissPushBanner();
                setDismissed(true);
              }}
              aria-label="Dismiss notification prompt"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          {support === 'embedded-iframe' ? (
            <a
              href={fullTabUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-brand-gradient px-4 text-xs font-bold text-white shadow-sm"
            >
              <ExternalLink size={13} />
              <span>Open full app tab</span>
            </a>
          ) : support === 'supported' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void enablePush()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-brand-gradient px-4 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Bell size={13} />}
              <span>{busy ? 'Enabling…' : 'Turn on push alerts'}</span>
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  // Full Settings Card
  const isIframeBlocked = support === 'embedded-iframe';

  return (
    <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3">
      <div className="flex items-start gap-3">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${
            isSubscribed
              ? 'bg-emerald-500'
              : isIframeBlocked
                ? 'bg-amber-500'
                : permission === 'denied'
                  ? 'bg-rose-500'
                  : 'bg-brand-gradient'
          }`}
        >
          {isSubscribed ? (
            <BellRing size={20} />
          ) : isIframeBlocked ? (
            <ExternalLink size={20} />
          ) : permission === 'denied' ? (
            <BellOff size={20} />
          ) : (
            <Bell size={20} />
          )}
        </span>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#111118] dark:text-white">
              Background Push Alerts
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                isSubscribed
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  : isIframeBlocked
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    : permission === 'denied'
                      ? 'bg-rose-500/15 text-rose-500'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
              }`}
            >
              {isSubscribed
                ? 'Active'
                : isIframeBlocked
                  ? 'Preview Mode'
                  : permission === 'denied'
                    ? 'Blocked'
                    : 'Off'}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[#76768C] dark:text-[#9898B0]">
            {isIframeBlocked
              ? 'You are inside the AI Studio preview frame, where browsers hide notification permissions even if you allowed them in Site Settings. Open the app in its own browser tab to connect your device.'
              : support === 'needs-ios-install'
                ? 'On iPhone/iPad, tap Share → Add to Home Screen, then open the installed app to turn on alerts when closed.'
                : support === 'unsupported'
                  ? 'This browser does not support background push notifications. Try Chrome, Edge, or Safari (installed).'
                  : permission === 'denied'
                    ? 'Notifications are currently blocked in your browser settings. Open Site Settings → Notifications → Allow, then tap Check again.'
                    : isSubscribed
                      ? 'You will receive alerts for messages, likes, comments, follows, matches & tournaments even when you leave the app.'
                      : 'Turn this on to get instant phone alerts even when Theophilux Connect is closed.'}
          </p>
        </div>
      </div>

      {isIframeBlocked && (
        <a
          href={fullTabUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-gradient px-4 text-xs font-bold text-white shadow-brand-glow"
        >
          <ExternalLink size={15} />
          <span>Open full app tab to enable alerts</span>
        </a>
      )}

      {support === 'supported' && permission === 'denied' && (
        <button
          type="button"
          onClick={() => void refreshStatus()}
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl border border-black/12 dark:border-white/15 px-4 text-xs font-bold text-[#111118] dark:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
        >
          <RefreshCw size={14} />
          <span>I allowed it — check again</span>
        </button>
      )}

      {support === 'supported' && permission !== 'denied' && (
        <div className="flex flex-wrap gap-2">
          {isSubscribed ? (
            <>
              <button
                type="button"
                disabled={testing}
                onClick={() => void sendTest()}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-brand-gradient px-4 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
              >
                {testing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>{testing ? 'Sending…' : 'Send test alert'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void disablePush()}
                className="min-h-[42px] rounded-2xl border border-black/12 dark:border-white/15 px-4 text-xs font-bold text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer disabled:opacity-60"
              >
                {busy ? '…' : 'Turn off'}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void enablePush()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-gradient px-4 text-xs font-bold text-white shadow-brand-glow cursor-pointer disabled:opacity-60"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <BellRing size={15} />}
              <span>{busy ? 'Enabling alerts…' : 'Enable push notifications'}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
