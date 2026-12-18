export type SuperPerkSlot = 'chat_theme' | 'profile_theme' | 'story_frame' | 'super_badge';

export type SuperChatThemeId = 'cyber_midnight' | 'emerald_luxe' | 'rose_sovereign';
export type SuperProfileThemeId = 'royal_gold' | 'nebula_elite' | 'mythic_champion';
export type SuperStoryFrameId = 'aurora_glass' | 'solar_flare' | 'mythic_crown';
export type SuperBadgeId =
  | 'contender'
  | 'knockout_pro'
  | 'finalist'
  | 'champion'
  | 'grandmaster'
  | 'mythic_legend';

export interface SuperPerkDef {
  id: string;
  slot: SuperPerkSlot;
  name: string;
  emoji: string;
  pointsRequired: number;
  tagline: string;
  previewGradient: string;
  accentHex: string;
  /** CSS helper classes applied when equipped */
  containerClass?: string;
  bubbleMineClass?: string;
  bubbleOtherClass?: string;
  storyRingClass?: string;
  storyFrameClass?: string;
}

export interface UserSuperProgress {
  user_id: string;
  tournament_points: number;
  tournaments_played: number;
  tournaments_won: number;
  finals_reached: number;
  active_chat_theme: SuperChatThemeId | null;
  active_profile_theme: SuperProfileThemeId | null;
  active_story_frame: SuperStoryFrameId | null;
  active_super_badge: SuperBadgeId | null;
}

export const SUPER_PERKS: SuperPerkDef[] = [
  // ---- Super Story Frames ----
  {
    id: 'aurora_glass',
    slot: 'story_frame',
    name: 'Aurora Glass',
    emoji: '🌈',
    pointsRequired: 200,
    tagline: 'Animated prismatic ring + shimmering story frame',
    previewGradient: 'linear-gradient(135deg, #22D3EE 0%, #8B5CF6 50%, #EC4899 100%)',
    accentHex: '#22D3EE',
    storyRingClass: 'super-story-ring-aurora',
    storyFrameClass: 'super-story-frame-aurora',
  },
  {
    id: 'solar_flare',
    slot: 'story_frame',
    name: 'Solar Flare',
    emoji: '🔥',
    pointsRequired: 900,
    tagline: 'Blazing amber-gold pulsing story halo & VIP tag',
    previewGradient: 'linear-gradient(135deg, #F59E0B 0%, #EF4444 55%, #FDE047 100%)',
    accentHex: '#F59E0B',
    storyRingClass: 'super-story-ring-solar',
    storyFrameClass: 'super-story-frame-solar',
  },
  {
    id: 'mythic_crown',
    slot: 'story_frame',
    name: 'Mythic Crown',
    emoji: '👑',
    pointsRequired: 3500,
    tagline: 'Holographic spinning crown ring + Diamond ribbon',
    previewGradient: 'linear-gradient(135deg, #F59E0B 0%, #EC4899 35%, #6366F1 70%, #22D3EE 100%)',
    accentHex: '#FDE047',
    storyRingClass: 'super-story-ring-mythic',
    storyFrameClass: 'super-story-frame-mythic',
  },

  // ---- Super Chat Themes ----
  {
    id: 'cyber_midnight',
    slot: 'chat_theme',
    name: 'Cyber Midnight',
    emoji: '🌌',
    pointsRequired: 400,
    tagline: 'Deep neon nebula backdrop & electric cyan bubbles',
    previewGradient: 'linear-gradient(135deg, #070B1A 0%, #1E1B4B 55%, #0891B2 100%)',
    accentHex: '#22D3EE',
    containerClass: 'super-chat-bg-cyber',
    bubbleMineClass: 'super-bubble-cyber-mine',
    bubbleOtherClass: 'super-bubble-cyber-other',
  },
  {
    id: 'emerald_luxe',
    slot: 'chat_theme',
    name: 'Emerald Luxe',
    emoji: '💎',
    pointsRequired: 1200,
    tagline: 'Rich emerald gradient thread with gold-trimmed glass',
    previewGradient: 'linear-gradient(135deg, #022C22 0%, #065F46 58%, #D97706 100%)',
    accentHex: '#34D399',
    containerClass: 'super-chat-bg-emerald',
    bubbleMineClass: 'super-bubble-emerald-mine',
    bubbleOtherClass: 'super-bubble-emerald-other',
  },
  {
    id: 'rose_sovereign',
    slot: 'chat_theme',
    name: 'Rose Sovereign',
    emoji: '🌹',
    pointsRequired: 2200,
    tagline: 'Velvet crimson-rose aurora & champagne-glow bubbles',
    previewGradient: 'linear-gradient(135deg, #2A0A1E 0%, #831843 52%, #F59E0B 100%)',
    accentHex: '#FB7185',
    containerClass: 'super-chat-bg-rose',
    bubbleMineClass: 'super-bubble-rose-mine',
    bubbleOtherClass: 'super-bubble-rose-other',
  },

  // ---- Super Profile Themes ----
  {
    id: 'royal_gold',
    slot: 'profile_theme',
    name: 'Royal Gold',
    emoji: '✨',
    pointsRequired: 650,
    tagline: 'Gold foil shimmer hero card & glowing crown header',
    previewGradient: 'linear-gradient(135deg, #78350F 0%, #D97706 45%, #FDE68A 100%)',
    accentHex: '#F59E0B',
    containerClass: 'super-profile-royal-gold',
  },
  {
    id: 'nebula_elite',
    slot: 'profile_theme',
    name: 'Nebula Elite',
    emoji: '🪐',
    pointsRequired: 1600,
    tagline: 'Animated cosmic aurora profile showcase & diamond glow',
    previewGradient: 'linear-gradient(135deg, #1E1B4B 0%, #7C3AED 45%, #EC4899 100%)',
    accentHex: '#C084FC',
    containerClass: 'super-profile-nebula-elite',
  },
  {
    id: 'mythic_champion',
    slot: 'profile_theme',
    name: 'Mythic Champion',
    emoji: '🏆',
    pointsRequired: 3000,
    tagline: 'Holographic prestige card far beyond normal accounts',
    previewGradient: 'linear-gradient(135deg, #09090B 0%, #6D28D9 30%, #EC4899 60%, #F59E0B 100%)',
    accentHex: '#FDE047',
    containerClass: 'super-profile-mythic',
  },

  // ---- Super Badges ----
  {
    id: 'contender',
    slot: 'super_badge',
    name: 'Contender',
    emoji: '⚔️',
    pointsRequired: 100,
    tagline: 'Entered the Super Tournament arena',
    previewGradient: 'linear-gradient(135deg, #334155, #64748B)',
    accentHex: '#94A3B8',
  },
  {
    id: 'knockout_pro',
    slot: 'super_badge',
    name: 'Knockout Pro',
    emoji: '💥',
    pointsRequired: 500,
    tagline: 'Survived multiple live eliminations',
    previewGradient: 'linear-gradient(135deg, #2563EB, #06B6D4)',
    accentHex: '#38BDF8',
  },
  {
    id: 'finalist',
    slot: 'super_badge',
    name: 'Finalist',
    emoji: '🥈',
    pointsRequired: 1000,
    tagline: 'Reached the top 2 showdown',
    previewGradient: 'linear-gradient(135deg, #7C3AED, #EC4899)',
    accentHex: '#EC4899',
  },
  {
    id: 'champion',
    slot: 'super_badge',
    name: 'Champion',
    emoji: '🏆',
    pointsRequired: 2000,
    tagline: 'Conquered a full 6-category cup',
    previewGradient: 'linear-gradient(135deg, #D97706, #FACC15)',
    accentHex: '#F59E0B',
  },
  {
    id: 'grandmaster',
    slot: 'super_badge',
    name: 'Grandmaster',
    emoji: '💎',
    pointsRequired: 3500,
    tagline: 'Elite top-tier tournament scorer',
    previewGradient: 'linear-gradient(135deg, #06B6D4, #8B5CF6)',
    accentHex: '#22D3EE',
  },
  {
    id: 'mythic_legend',
    slot: 'super_badge',
    name: 'Mythic Legend',
    emoji: '👑',
    pointsRequired: 5000,
    tagline: 'Highest prestige rank in the app',
    previewGradient: 'linear-gradient(135deg, #F59E0B, #EC4899, #7C3AED)',
    accentHex: '#FDE047',
  },
];

export function getSuperPerkById(id: string | null | undefined): SuperPerkDef | null {
  if (!id) return null;
  return SUPER_PERKS.find((p) => p.id === id) ?? null;
}

export function getPerksBySlot(slot: SuperPerkSlot): SuperPerkDef[] {
  return SUPER_PERKS.filter((p) => p.slot === slot).sort(
    (a, b) => a.pointsRequired - b.pointsRequired
  );
}

export function getNextLockedPerk(points: number): SuperPerkDef | null {
  const locked = [...SUPER_PERKS]
    .filter((p) => p.pointsRequired > points)
    .sort((a, b) => a.pointsRequired - b.pointsRequired);
  return locked[0] ?? null;
}

export const DEFAULT_SUPER_RULES: string[] = [
  'All players compete across the exact same 6 categories chosen by the host.',
  'Everyone starts together when the live countdown hits 0:00.',
  'Bottom 50% are knocked out after each round until a single Champion wins.',
  'Leaving or missing the round deadline gives 0 pts and risks elimination.',
  'Every round & podium finish grants permanent points to unlock Super Perks.',
];

export function generateTournamentCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < 6; i += 1) buf[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(buf, (b) => chars[b % chars.length]).join('');
}
