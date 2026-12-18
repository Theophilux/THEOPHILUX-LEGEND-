export interface LevelInfo {
  level: number;
  name: string;
  emoji: string;
  label: string;
  xp: number;
  xpInLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
}

export interface AchievementBadge {
  id: string;
  name: string;
  threshold: number;
  emoji: string;
  unlocked: boolean;
}

export function getLevelInfo(rawXp: number | null | undefined): LevelInfo {
  const xp = Math.max(0, Math.floor(Number(rawXp ?? 0) || 0));
  const level = Math.floor(xp / 100) + 1;
  const xpInLevel = xp % 100;
  const xpForNextLevel = 100;
  const progressPercent = Math.min(100, Math.max(0, xpInLevel));

  let name = 'Newbie';
  let emoji = '🌱';

  if (level >= 15) {
    name = 'Legend';
    emoji = '👑';
  } else if (level >= 10) {
    name = 'Trendsetter';
    emoji = '🚀';
  } else if (level >= 6) {
    name = 'Challenger';
    emoji = '🔥';
  } else if (level >= 3) {
    name = 'Vibe Starter';
    emoji = '✨';
  }

  return {
    level,
    name,
    emoji,
    label: `Lv ${level} ${name} ${emoji}`,
    xp,
    xpInLevel,
    xpForNextLevel,
    progressPercent,
  };
}

export const CHALLENGE_BADGES: Array<Omit<AchievementBadge, 'unlocked'>> = [
  { id: 'first-step', name: 'First Step', threshold: 1, emoji: '👣' },
  { id: 'high-five', name: 'High Five', threshold: 5, emoji: '🖐️' },
  { id: 'ten-toes', name: 'Ten Toes', threshold: 10, emoji: '🦶' },
  { id: 'quarter-master', name: 'Quarter Master', threshold: 25, emoji: '🎯' },
  { id: 'half-century', name: 'Half Century', threshold: 50, emoji: '⚡' },
  { id: 'legend', name: 'Legend', threshold: 100, emoji: '👑' },
];

export function getBadgesForCount(completedCount: number): AchievementBadge[] {
  const count = Math.max(0, Math.floor(completedCount));
  return CHALLENGE_BADGES.map((badge) => ({
    ...badge,
    unlocked: count >= badge.threshold,
  }));
}

const KENYA_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Nairobi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function toKenyaDateKey(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';
  return KENYA_DATE_FMT.format(date);
}

/**
 * Counts consecutive days (in Kenya time, Africa/Nairobi UTC+3) with >= 1 completion,
 * counting backward from today or yesterday.
 */
export function computeKenyaStreak(timestamps: string[]): number {
  if (timestamps.length === 0) return 0;

  const daysWithCompletion = new Set<string>();
  for (const ts of timestamps) {
    const key = toKenyaDateKey(ts);
    if (key) daysWithCompletion.add(key);
  }

  if (daysWithCompletion.size === 0) return 0;

  const now = new Date();
  const todayKey = toKenyaDateKey(now);
  const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayKey = toKenyaDateKey(yesterdayDate);

  let cursorMs: number;
  if (daysWithCompletion.has(todayKey)) {
    cursorMs = now.getTime();
  } else if (daysWithCompletion.has(yesterdayKey)) {
    cursorMs = yesterdayDate.getTime();
  } else {
    return 0;
  }

  let streak = 0;
  // Guard max 3650 days
  for (let i = 0; i < 3650; i += 1) {
    const key = toKenyaDateKey(new Date(cursorMs));
    if (!daysWithCompletion.has(key)) break;
    streak += 1;
    cursorMs -= 24 * 60 * 60 * 1000;
  }

  return streak;
}
