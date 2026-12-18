import type { DatingIntent } from './types';

export const DATING_INTENT_OPTIONS: Array<{
  value: DatingIntent;
  label: string;
  emoji: string;
  subtitle: string;
}> = [
  {
    value: 'relationship',
    label: 'Relationship',
    emoji: '💍',
    subtitle: 'Looking for something real and steady',
  },
  {
    value: 'casual_dating',
    label: 'Casual dating',
    emoji: '🍷',
    subtitle: 'Fun dates, good vibes, no rush',
  },
  {
    value: 'friends_first',
    label: 'Friends first',
    emoji: '🤝',
    subtitle: 'Start as friends and see where it goes',
  },
  {
    value: 'not_sure',
    label: 'Not sure yet',
    emoji: '🤷',
    subtitle: 'Open to meeting cool people',
  },
];

export function getIntentLabel(intent: string | null | undefined): string {
  const found = DATING_INTENT_OPTIONS.find((opt) => opt.value === intent);
  return found ? `${found.label} ${found.emoji}` : 'Open to vibes ✨';
}

export const DATING_INTERESTS = [
  'Music 🎵',
  'Football ⚽',
  'Movies 🎬',
  'Gospel 🙏',
  'Gym 💪',
  'Food 🍛',
  'Travel ✈️',
  'Gaming 🎮',
  'Fashion 👗',
  'Tech 💻',
  'Business 📈',
  'Art 🎨',
  'Dancing 💃',
  'Reading 📚',
  'Nature 🌿',
  'Comedy 😂',
  'Photography 📸',
  'Cooking 🍳',
] as const;

export const DATING_REPORT_REASONS = [
  'Fake profile',
  'Harassment',
  'Asked for money',
  'Inappropriate photos',
  'Underage',
  'Other',
] as const;

export const DATING_RULES = [
  {
    emoji: '🔞',
    title: '18+ only',
    desc: 'You must be at least 18 years old to join or view Dating.',
  },
  {
    emoji: '💜',
    title: 'Be respectful',
    desc: 'Treat matches with kindness — zero harassment or hate.',
  },
  {
    emoji: '🚫',
    title: 'No money requests',
    desc: 'Never ask for or send M-Pesa, gifts, or airtime to strangers.',
  },
  {
    emoji: '☕',
    title: 'Meet in public places',
    desc: 'First dates should always be in busy, well-lit public spots.',
  },
] as const;
