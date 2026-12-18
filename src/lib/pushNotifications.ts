import { isSupabaseConfigured, supabase } from './supabase';

export type PushSupportState =
  | 'supported'
  | 'embedded-iframe'
  | 'needs-ios-install'
  | 'unsupported';

export interface PushStatusSnapshot {
  support: PushSupportState;
  permission: NotificationPermission;
  isSubscribed: boolean;
  endpoint: string | null;
}

const PUSH_DISMISSED_KEY = 'tc_push_banner_dismissed_at';
const DISMISS_TTL_MS = 3 * 24 * 60 * 60 * 1000;
export const PUSH_LOGIN_PROMPT_DISMISSED_KEY = 'tc_push_login_prompt_dismissed';

export function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function clearPushLoginPromptDismissed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PUSH_LOGIN_PROMPT_DISMISSED_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isPushLoginPromptDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(PUSH_LOGIN_PROMPT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markPushLoginPromptDismissed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PUSH_LOGIN_PROMPT_DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

async function readEffectiveNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'denied';
  let perm: NotificationPermission = Notification.permission;

  // Cross-check Permissions API (on some Android Chrome builds Notification.permission can lag behind site settings)
  if (perm !== 'granted' && 'permissions' in navigator && typeof navigator.permissions.query === 'function') {
    try {
      const status = await navigator.permissions.query({ name: 'notifications' as PermissionName });
      if (status.state === 'granted') {
        perm = 'granted';
      }
    } catch {
      // ignore unsupported permission queries
    }
  }
  return perm;
}

export function getPushSupportState(effectivePermission?: NotificationPermission): PushSupportState {
  if (typeof window === 'undefined') return 'unsupported';
  const hasSw = 'serviceWorker' in navigator;
  const hasNotif = 'Notification' in window;
  const hasPush = 'PushManager' in window;

  if (isIosDevice() && !isStandalonePwa()) {
    // iOS 16.4+ only enables Web Push after the user adds the app to their Home Screen
    return 'needs-ios-install';
  }

  // Cross-origin iframes (like AI Studio preview) force Notification.permission = 'denied'
  // even when the user already allowed notifications in Chrome Site Settings.
  if (isEmbeddedIframe() && effectivePermission !== 'granted') {
    return 'embedded-iframe';
  }

  if (hasSw && hasNotif && hasPush) return 'supported';
  return 'unsupported';
}

export function isPushBannerDismissed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(PUSH_DISMISSED_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function dismissPushBanner(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PUSH_DISMISSED_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function getPushServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service workers are not supported in this browser.');
  }

  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) {
    return navigator.serviceWorker.ready;
  }

  const swUrl = import.meta.env.PROD ? '/sw.js' : '/sw.js?mode=push';
  await navigator.serviceWorker.register(swUrl, { scope: '/' });
  return navigator.serviceWorker.ready;
}

export async function fetchVapidPublicKey(): Promise<string> {
  const envKey = String(import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim();
  if (envKey) return envKey;

  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured yet.');
  }

  const { data, error } = await supabase.functions.invoke('push-notify', {
    body: { action: 'public_key' },
  });

  if (error) {
    throw new Error(
      'Push notifications backend ("push-notify") is not deployed yet. Deploy the Edge Function and add VAPID keys.'
    );
  }

  const key = String((data as { publicKey?: string } | null)?.publicKey ?? '').trim();
  if (!key) {
    throw new Error('VAPID public key is missing in Supabase Edge Function secrets.');
  }
  return key;
}

export async function getCurrentPushStatus(): Promise<PushStatusSnapshot> {
  const permission = await readEffectiveNotificationPermission();
  const support = getPushSupportState(permission);

  if (support !== 'supported') {
    return { support, permission, isSubscribed: false, endpoint: null };
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return {
      support,
      permission,
      isSubscribed: Boolean(sub),
      endpoint: sub?.endpoint ?? null,
    };
  } catch {
    return { support, permission, isSubscribed: false, endpoint: null };
  }
}

export async function saveSubscriptionToServer(sub: PushSubscription): Promise<void> {
  if (!isSupabaseConfigured) return;

  const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'));
  const auth = arrayBufferToBase64Url(sub.getKey('auth'));
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 280) : '';

  const { error: rpcErr } = await supabase.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint,
    p_p256dh: p256dh,
    p_auth: auth,
    p_user_agent: userAgent,
  });

  if (rpcErr) {
    throw new Error(
      rpcErr.message.includes('save_push_subscription')
        ? 'Run the Push Notifications SQL migration in Supabase first.'
        : 'Could not save this device for push notifications.'
    );
  }
}

export async function requestBrowserNotificationPermissionOnly(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'denied';
  const current = await readEffectiveNotificationPermission();
  if (current === 'granted') return 'granted';
  return Notification.requestPermission();
}

export async function subscribeDeviceForPush(options?: {
  skipServerSave?: boolean;
}): Promise<PushStatusSnapshot> {
  const currentPerm = await readEffectiveNotificationPermission();
  const support = getPushSupportState(currentPerm);

  if (support === 'embedded-iframe') {
    throw new Error(
      'Open the app in a full browser tab (not the preview frame) to enable notifications.'
    );
  }
  if (support === 'needs-ios-install') {
    throw new Error('On iPhone/iPad, tap Share → Add to Home Screen first, then enable notifications.');
  }
  if (support !== 'supported') {
    throw new Error('This browser does not support background push notifications.');
  }

  let permission = currentPerm;
  if (permission !== 'granted') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Notifications are blocked in your browser. Open Site Settings → Notifications → Allow, then tap Check again.'
        : 'Notification permission was dismissed.'
    );
  }

  const vapidPublicKey = await fetchVapidPublicKey();
  const registration = await getPushServiceWorkerRegistration();

  let sub = await registration.pushManager.getSubscription();
  if (!sub) {
    sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  if (!options?.skipServerSave) {
    await saveSubscriptionToServer(sub);
  }

  return {
    support: 'supported',
    permission: 'granted',
    isSubscribed: true,
    endpoint: sub.endpoint,
  };
}

export async function unsubscribeDeviceFromPush(): Promise<PushStatusSnapshot> {
  const permission = await readEffectiveNotificationPermission();
  const support = getPushSupportState(permission);

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      if (isSupabaseConfigured) {
        try {
          await supabase.rpc('remove_push_subscription', { p_endpoint: endpoint });
        } catch {
          // ignore server cleanup failure
        }
      }
    }
  } catch {
    // ignore cleanup failures
  }

  return { support, permission, isSubscribed: false, endpoint: null };
}

export async function sendTestPushNotification(): Promise<{ sent: number }> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured yet.');
  }

  const { data, error } = await supabase.functions.invoke('push-notify', {
    body: { action: 'test' },
  });

  if (error) {
    throw new Error('Could not send test notification. Check your push-notify Edge Function.');
  }

  const sent = Number((data as { sent?: number } | null)?.sent ?? 0);
  if (sent === 0) {
    throw new Error('No active device subscription found. Toggle notifications off and back on.');
  }
  return { sent };
}
