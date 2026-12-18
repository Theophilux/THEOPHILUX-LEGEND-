export const SUPPORT_EMAIL = 'support@theophiluxconnect.ke';
export const BUSINESS_NAME_PLACEHOLDER = '[YOUR NAME OR BUSINESS]';
export const LEGAL_EMAIL_PLACEHOLDER = '[YOUR EMAIL]';
export const LEGAL_DATE_PLACEHOLDER = '[DATE]';

export const APP_VERSION = '2.0.0';

export interface ChangelogRelease {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const CHANGELOG: ChangelogRelease[] = [
  {
    version: '2.0.0',
    date: 'Major Release',
    title: 'Welcome to Theophilux Connect v2.0 🇰🇪✨',
    highlights: [
      'Real-time Push Alerts 🔔 — get notified on your device for new DMs, likes, matches & live tournaments even when the app is closed.',
      'Super Tournament 2.0 🏆 — live Home Cup Ticker, visual Knockout Bracket tree, and Gem prize pools (+40 💎 Champion, +20 💎 Finalist, +10 💎 Semi-Final).',
      'Dating Chat Icebreakers 💘 — launch rapid Would You Rather, Vibe Check & Two Truths games right inside match chats.',
      'Stories Studio 2.0 🎨 — fresh Kenyan gradients, new stickers & instant Super Story Frame badge overlays.',
    ],
  },
  {
    version: '1.0.0',
    date: 'Launch Release',
    title: 'Welcome to Theophilux Connect v1.0 🇰🇪',
    highlights: [
      'Private accounts & follow requests 🔒 — control who sees your posts and stories.',
      'Data Saver mode 📶 — pause video autoplay & shrink photo uploads for Safaricom/Airtel bundles.',
      'Installable App (PWA) 📲 — add to your home screen with offline fallback.',
      'Download my data 📥 & full Kenyan Data Protection Act, 2019 privacy controls.',
      'Referral rewards 🎯 — earn +25 XP when your invited friend finishes their first approved challenge.',
    ],
  },
];

// Storage keys
export const DATA_SAVER_KEY = 'tc_data_saver_v1';
export const VISIT_COUNT_KEY = 'tc_visit_count_v1';
export const VISIT_SESSION_KEY = 'tc_visit_counted_session_v1';
export const INSTALL_DISMISSED_KEY = 'tc_install_prompt_dismissed_v1';
export const PENDING_REFERRAL_KEY = 'tc_pending_referral_v1';
export const WELCOME_TOUR_PENDING_KEY = 'tc_welcome_tour_pending_v1';
export const WELCOME_TOUR_DONE_KEY = 'tc_welcome_tour_done_v1';
export const LAST_SEEN_VERSION_KEY = 'tc_last_seen_version_v1';

// Reactive Data Saver preference
const dataSaverListeners = new Set<(enabled: boolean) => void>();

export function getDataSaverEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DATA_SAVER_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDataSaverEnabled(enabled: boolean): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DATA_SAVER_KEY, enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }
  dataSaverListeners.forEach((fn) => fn(enabled));
}

export function subscribeDataSaver(listener: (enabled: boolean) => void): () => void {
  dataSaverListeners.add(listener);
  return () => {
    dataSaverListeners.delete(listener);
  };
}

// Visit counter for PWA install prompt (shows after 2nd visit)
export function recordAppVisitAndGetCount(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(VISIT_COUNT_KEY);
    let count = raw ? Number(raw) : 0;
    if (!Number.isFinite(count) || count < 0) count = 0;

    if (window.sessionStorage.getItem(VISIT_SESSION_KEY) !== '1') {
      count += 1;
      window.localStorage.setItem(VISIT_COUNT_KEY, String(count));
      window.sessionStorage.setItem(VISIT_SESSION_KEY, '1');
    }
    return count;
  } catch {
    return 1;
  }
}

// Pending referral username helpers
export function savePendingReferral(username: string): void {
  if (typeof window === 'undefined') return;
  const clean = username.trim().replace(/^@/, '').toLowerCase();
  if (!clean) return;
  try {
    window.localStorage.setItem(PENDING_REFERRAL_KEY, clean);
  } catch {
    // ignore storage errors
  }
}

export function getPendingReferral(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(PENDING_REFERRAL_KEY);
    return val ? val.trim() : null;
  } catch {
    return null;
  }
}

export function clearPendingReferral(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_REFERRAL_KEY);
  } catch {
    // ignore storage errors
  }
}
