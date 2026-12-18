import { Share, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { INSTALL_DISMISSED_KEY, recordAppVisitAndGetCount } from '../lib/config';
import { GradientButton } from './GradientButton';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function checkIsIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
  return isIos && isSafari;
}

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [isIosSafari] = useState(() => checkIsIosSafari());
  const [isStandalone, setIsStandalone] = useState(() => checkIsStandalone());

  useEffect(() => {
    if (isStandalone) return;

    const visitCount = recordAppVisitAndGetCount();
    const dismissed =
      typeof window !== 'undefined' && window.localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (visitCount >= 2 && !dismissed) {
        setVisible(true);
      }
    };

    const onOpenManual = () => {
      setIsStandalone(checkIsStandalone());
      setVisible(true);
    };

    const onInstalled = () => {
      setIsStandalone(true);
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('tc:open-install-prompt', onOpenManual);
    window.addEventListener('appinstalled', onInstalled);

    // On iOS Safari (no beforeinstallprompt event), show guide after 2nd visit if not dismissed
    if (isIosSafari && visitCount >= 2 && !dismissed) {
      const t = window.setTimeout(() => setVisible(true), 2500);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
        window.removeEventListener('tc:open-install-prompt', onOpenManual);
        window.removeEventListener('appinstalled', onInstalled);
      };
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('tc:open-install-prompt', onOpenManual);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [isIosSafari, isStandalone]);

  if (isStandalone || !visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      dismiss();
      return;
    }
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setVisible(false);
      } else {
        dismiss();
      }
      setDeferredPrompt(null);
    } catch {
      dismiss();
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Install Theophilux Connect"
      className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-24px)] max-w-[448px] -translate-x-1/2 rounded-3xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#15151F] p-4 shadow-2xl"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
          <Smartphone size={20} />
        </span>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#111118] dark:text-white">
              Install Theophilux Connect 📲
            </h3>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss install prompt"
              className="flex h-8 w-8 -mt-1 -mr-1 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {isIosSafari && !deferredPrompt ? (
            <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              Tap <Share size={13} className="inline -mt-0.5 text-[#EC4899]" />{' '}
              <span className="font-semibold">Share</span>, then{' '}
              <span className="font-semibold">Add to Home Screen</span> for full-screen vibes.
            </p>
          ) : deferredPrompt ? (
            <div className="space-y-2.5">
              <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                Add to your home screen for faster loading and instant access.
              </p>
              <GradientButton onClick={handleInstallClick}>Add to Home Screen</GradientButton>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              Open your browser menu (⋮ or Share) and choose{' '}
              <span className="font-semibold">Add to Home screen</span> to install.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
