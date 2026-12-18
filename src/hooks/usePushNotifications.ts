import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getCurrentPushStatus,
  saveSubscriptionToServer,
  sendTestPushNotification,
  subscribeDeviceForPush,
  unsubscribeDeviceFromPush,
  type PushStatusSnapshot,
} from '../lib/pushNotifications';
import { useAuth } from './useAuth';
import { useToast } from './useToast';

export function usePushNotifications() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [status, setStatus] = useState<PushStatusSnapshot>({
    support: 'unsupported',
    permission: 'default',
    isSubscribed: false,
    endpoint: null,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const autoSubscribeAttemptedRef = useRef(false);

  const refreshStatus = useCallback(async () => {
    const next = await getCurrentPushStatus();
    setStatus(next);
    setLoading(false);
    return next;
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  // Re-check permission immediately when user returns from Chrome Site Settings
  useEffect(() => {
    const onFocusOrVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      autoSubscribeAttemptedRef.current = false;
      void refreshStatus();
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [refreshStatus]);

  // Auto-subscribe & sync to Supabase whenever site notifications are ALREADY allowed!
  useEffect(() => {
    if (!user?.id || loading) return;

    if (status.isSubscribed) {
      let cancelled = false;
      (async () => {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          const sub = reg ? await reg.pushManager.getSubscription() : null;
          if (sub && !cancelled) {
            await saveSubscriptionToServer(sub).catch(() => {});
          }
        } catch {
          // non-blocking sync
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    if (
      status.support === 'supported' &&
      status.permission === 'granted' &&
      !autoSubscribeAttemptedRef.current
    ) {
      autoSubscribeAttemptedRef.current = true;
      void subscribeDeviceForPush()
        .then((next) => setStatus(next))
        .catch(() => {
          // Wait for manual tap if network/backend fails
        });
    }
  }, [loading, status.isSubscribed, status.permission, status.support, user?.id]);

  // Handle browser push key rotation messages from sw.js
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'tc:push-resubscribe' && user?.id) {
        void subscribeDeviceForPush()
          .then((next) => setStatus(next))
          .catch(() => {});
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [user?.id]);

  const enablePush = useCallback(async () => {
    if (busy) return false;
    setBusy(true);
    try {
      const next = await subscribeDeviceForPush();
      setStatus(next);
      showToast('Background notifications enabled! You’ll get alerts even when closed 🔔', 'success');
      return true;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not enable push notifications right now.',
        'error'
      );
      void refreshStatus();
      return false;
    } finally {
      setBusy(false);
    }
  }, [busy, refreshStatus, showToast]);

  const disablePush = useCallback(async () => {
    if (busy) return false;
    setBusy(true);
    try {
      const next = await unsubscribeDeviceFromPush();
      setStatus(next);
      showToast('Push notifications turned off on this device.', 'info');
      return true;
    } finally {
      setBusy(false);
    }
  }, [busy, showToast]);

  const sendTest = useCallback(async () => {
    if (testing) return;
    setTesting(true);
    try {
      await sendTestPushNotification();
      showToast('Test notification sent! Check your phone notification bar 🔥', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not send test notification.',
        'error'
      );
    } finally {
      setTesting(false);
    }
  }, [showToast, testing]);

  return {
    ...status,
    loading,
    busy,
    testing,
    enablePush,
    disablePush,
    sendTest,
    refreshStatus,
  };
}
