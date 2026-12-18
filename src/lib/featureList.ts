export type FeatureGroupId = 'People' | 'Fun' | 'Social' | 'Love' | 'Account' | 'Share';

export type FeatureActionId = 'close_friends' | 'invite_friends' | 'create_story';

export interface FeatureTileDefinition {
  id: string;
  label: string;
  emoji: string;
  group: FeatureGroupId;
  route?: string;
  action?: FeatureActionId;
  exists: boolean;
  adultOnly?: boolean;
  adminOnly?: boolean;
  badgeKey?: 'notifications' | 'dares' | 'followRequests';
  keywords?: string[];
}

export const FEATURE_GROUPS_ORDER: FeatureGroupId[] = [
  'People',
  'Fun',
  'Social',
  'Love',
  'Account',
  'Share',
];

export const FEATURE_LIST: FeatureTileDefinition[] = [
  // People
  {
    id: 'profile',
    label: 'Profile',
    emoji: '👤',
    group: 'People',
    route: '/profile',
    exists: true,
    keywords: ['me', 'account', 'bio', 'posts'],
  },
  {
    id: 'explore',
    label: 'Explore',
    emoji: '🔍',
    group: 'People',
    route: '/explore',
    exists: true,
    keywords: ['search', 'discover', 'trending', 'hashtags', 'users'],
  },
  {
    id: 'people',
    label: 'People',
    emoji: '🌟',
    group: 'People',
    route: '/people',
    exists: true,
    keywords: ['friends', 'directory', 'spotlight', 'discover'],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    emoji: '🔔',
    group: 'People',
    route: '/notifications',
    exists: true,
    badgeKey: 'notifications',
    keywords: ['alerts', 'activity', 'likes', 'mentions'],
  },
  {
    id: 'reels',
    label: 'Reels',
    emoji: '🎬',
    group: 'People',
    route: '/reels',
    exists: true,
    keywords: ['videos', 'shorts', 'watch', 'clips'],
  },

  // Fun
  {
    id: 'shop',
    label: 'Shop',
    emoji: '🛍️',
    group: 'Fun',
    route: '/shop',
    exists: true,
    keywords: ['gems', 'wallet', 'boosts', 'rings', 'titles', 'store'],
  },
  {
    id: 'games',
    label: 'Games',
    emoji: '🎮',
    group: 'Fun',
    route: '/challenges?tab=games',
    exists: true,
    keywords: ['trivia', 'sheng', 'caption', 'truth or dare', 'play'],
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    emoji: '🏆',
    group: 'Fun',
    route: '/challenges?tab=leaderboard',
    exists: true,
    keywords: ['ranks', 'xp', 'top', 'winners'],
  },
  {
    id: 'dares_for_me',
    label: 'Dares for me',
    emoji: '📥',
    group: 'Fun',
    route: '/challenges?filter=for_me',
    exists: true,
    badgeKey: 'dares',
    keywords: ['challenges', 'assigned', 'received'],
  },
  {
    id: 'dares_sent',
    label: 'Dares I sent',
    emoji: '📤',
    group: 'Fun',
    exists: false,
    keywords: ['sent', 'assigned', 'outgoing'],
  },

  // Social
  {
    id: 'classes',
    label: 'Classes',
    emoji: '🏫',
    group: 'Social',
    route: '/classes',
    exists: true,
    keywords: ['groups', 'school', 'campus', 'study', 'clubs'],
  },
  {
    id: 'close_friends',
    label: 'Close Friends',
    emoji: '💚',
    group: 'Social',
    action: 'close_friends',
    exists: true,
    keywords: ['stories', 'green', 'inner circle'],
  },
  {
    id: 'saved',
    label: 'Saved',
    emoji: '🔖',
    group: 'Social',
    route: '/profile?tab=saved',
    exists: true,
    keywords: ['bookmarks', 'saved posts'],
  },
  {
    id: 'story_archive',
    label: 'Story archive',
    emoji: '🗂️',
    group: 'Social',
    route: '/story-archive',
    exists: true,
    keywords: ['past stories', 'history', 'memories'],
  },
  {
    id: 'highlights',
    label: 'Highlights',
    emoji: '⭐',
    group: 'Social',
    route: '/profile?section=highlights',
    exists: true,
    keywords: ['pinned stories', 'profile'],
  },

  // Love (strictly 18+ only)
  {
    id: 'dating',
    label: 'Dating',
    emoji: '💘',
    group: 'Love',
    route: '/dating',
    exists: true,
    adultOnly: true,
    keywords: ['matches', 'swipe', 'love', '18+'],
  },

  // Account
  {
    id: 'follow_requests',
    label: 'Follow requests',
    emoji: '🙋',
    group: 'Account',
    route: '/follow-requests',
    exists: true,
    badgeKey: 'followRequests',
    keywords: ['private', 'approve', 'requests', 'followers'],
  },
  {
    id: 'settings',
    label: 'Settings',
    emoji: '⚙️',
    group: 'Account',
    route: '/settings',
    exists: true,
    keywords: ['theme', 'dark mode', 'password', 'preferences', 'data saver'],
  },
  {
    id: 'privacy_whatsapp',
    label: 'Privacy & WhatsApp',
    emoji: '🔒',
    group: 'Account',
    route: '/settings?section=privacy',
    exists: true,
    keywords: ['whatsapp', 'activity status', 'visibility', 'private account'],
  },
  {
    id: 'blocked_accounts',
    label: 'Blocked accounts',
    emoji: '🚫',
    group: 'Account',
    route: '/settings?open=blocked',
    exists: true,
    keywords: ['unblock', 'safety'],
  },
  {
    id: 'help_safety',
    label: 'Help & Safety',
    emoji: '🛟',
    group: 'Account',
    route: '/settings?section=help',
    exists: true,
    keywords: ['report', 'terms', 'privacy policy', 'support'],
  },
  {
    id: 'admin_panel',
    label: 'Admin Panel',
    emoji: '🛡️',
    group: 'Account',
    route: '/admin',
    exists: true,
    adminOnly: true,
    keywords: ['moderation', 'reports', 'users', 'dashboard', 'posts', 'stories', 'xp', 'gems', 'broadcast', 'founder'],
  },

  // Share
  {
    id: 'invite_friends',
    label: 'Invite friends',
    emoji: '🔗',
    group: 'Share',
    action: 'invite_friends',
    exists: true,
    keywords: ['qr code', 'copy link', 'share profile'],
  },
];

const RECENT_FEATURES_KEY = 'tc_recent_features_v1';

export function getRecentFeatureIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_FEATURES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(String).slice(0, 3);
  } catch {
    return [];
  }
}

export function recordRecentFeatureId(id: string): string[] {
  const prev = getRecentFeatureIds();
  const next = [id, ...prev.filter((item) => item !== id)].slice(0, 3);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_FEATURES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}
