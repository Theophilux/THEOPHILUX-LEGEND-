import { DATING_INTENT_OPTIONS } from './datingConstants';
import type { DatingProfile, LoungeMember } from './types';

export interface AffinityBreakdownItem {
  label: string;
  value: number; // 0..100
  detail: string;
}

export interface AffinityResult {
  score: number | null; // null when there is not enough profile data to compute honestly
  label: string;
  sharedInterests: string[];
  sameCounty: boolean;
  sameIntent: boolean;
  reasons: string[];
  breakdown: AffinityBreakdownItem[];
}

function normalizeToken(value: string): string {
  // Strip emojis/punctuation for fair matching across labels
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim();
}

export function getIntentMeta(intent: string | null | undefined) {
  return DATING_INTENT_OPTIONS.find((opt) => opt.value === intent) ?? null;
}

export function getCleanIntentLabel(intent: string | null | undefined): string {
  const found = getIntentMeta(intent);
  return found ? found.label : 'Open to meet';
}

export function computeLoungeAffinity(
  me: { county?: string | null; datingProfile?: DatingProfile | null },
  member: LoungeMember
): AffinityResult {
  const myCounty = normalizeToken(me.county ?? '');
  const theirCounty = normalizeToken(member.county ?? '');
  const sameCounty = Boolean(myCounty && theirCounty && myCounty === theirCounty);

  const myIntent = me.datingProfile?.intent ?? null;
  const theirIntent = member.intent ?? null;
  const sameIntent = Boolean(
    myIntent && theirIntent && myIntent !== 'not_sure' && theirIntent !== 'not_sure' && myIntent === theirIntent
  );

  const myInterests = me.datingProfile?.interests ?? [];
  const theirInterests = member.interests ?? [];
  const theirNormSet = new Set(theirInterests.map(normalizeToken).filter(Boolean));
  const sharedInterests = myInterests.filter((item) => {
    const key = normalizeToken(item);
    return key && theirNormSet.has(key);
  });

  const reasons: string[] = [];
  if (sameCounty && member.county) reasons.push(`Both in ${member.county}`);
  if (sameIntent && theirIntent) reasons.push(`Same goal: ${getCleanIntentLabel(theirIntent)}`);
  if (sharedInterests.length === 1) reasons.push(`1 shared interest`);
  if (sharedInterests.length > 1) reasons.push(`${sharedInterests.length} shared interests`);

  const hasEnoughData =
    Boolean(myCounty && theirCounty) ||
    Boolean(myIntent && theirIntent) ||
    (myInterests.length > 0 && theirInterests.length > 0);

  if (!hasEnoughData) {
    return {
      score: null,
      label: member.has_dating_profile ? 'New connection' : 'Community member',
      sharedInterests: [],
      sameCounty: false,
      sameIntent: false,
      reasons: [],
      breakdown: [],
    };
  }

  // Deterministic honest weighted score based strictly on real overlapping signals.
  let points = 42;
  let possible = 42;
  const breakdown: AffinityBreakdownItem[] = [];

  if (myCounty && theirCounty) {
    possible += 20;
    if (sameCounty) points += 20;
    breakdown.push({
      label: 'Location',
      value: sameCounty ? 100 : 38,
      detail: sameCounty ? `Both in ${member.county}` : `${member.county ?? 'Different county'}`,
    });
  }
  if (myIntent && theirIntent) {
    possible += 16;
    let intentVal = 40;
    if (sameIntent) {
      points += 16;
      intentVal = 100;
    } else if (myIntent === 'not_sure' || theirIntent === 'not_sure') {
      points += 8;
      intentVal = 65;
    }
    breakdown.push({
      label: 'Goal',
      value: intentVal,
      detail: sameIntent ? getCleanIntentLabel(theirIntent) : `${getCleanIntentLabel(theirIntent)}`,
    });
  }
  if (myInterests.length > 0 && theirInterests.length > 0) {
    possible += 22;
    const overlapRatio = Math.min(1, sharedInterests.length / Math.min(3, myInterests.length, theirInterests.length));
    points += Math.round(overlapRatio * 22);
    breakdown.push({
      label: 'Interests',
      value: Math.max(15, Math.round(overlapRatio * 100)),
      detail:
        sharedInterests.length > 0
          ? `${sharedInterests.length} in common`
          : 'Different interests to explore',
    });
  }

  const score = Math.max(35, Math.min(99, Math.round((points / possible) * 100)));

  let label = 'Worth meeting';
  if (score >= 86) label = 'Exceptional alignment';
  else if (score >= 72) label = 'Strong affinity';
  else if (score >= 58) label = 'Good chemistry';

  return {
    score,
    label,
    sharedInterests,
    sameCounty,
    sameIntent,
    reasons,
    breakdown,
  };
}

export function computeCardStrength(profile: DatingProfile): {
  percent: number;
  tips: string[];
} {
  let score = 0;
  const tips: string[] = [];

  if (profile.photos.length >= 3) score += 30;
  else if (profile.photos.length >= 1) {
    score += 18;
    tips.push('Add at least 3 portraits to stand out');
  } else {
    tips.push('Add a cover portrait');
  }

  if (profile.headline.trim().length >= 10) score += 20;
  else tips.push('Write a memorable headline');

  if (profile.about.trim().length >= 30) score += 20;
  else tips.push('Add a short bio about what you enjoy');

  if (profile.interests.length >= 3) score += 20;
  else tips.push('Select at least 3 interests for Affinity scores');

  if (profile.intent) score += 10;

  return { percent: Math.min(100, score), tips };
}

export function buildOpeningLines(member: LoungeMember, affinity: AffinityResult): string[] {
  const firstName = member.display_name.split(' ')[0] || member.display_name;
  const lines: string[] = [];

  if (affinity.sharedInterests[0]) {
    const clean = affinity.sharedInterests[0].replace(/[^\p{L}\p{N}\s]/gu, '').trim();
    lines.push(`Hi ${firstName}, I noticed we both enjoy ${clean}. What got you into it?`);
  }

  if (affinity.sameCounty && member.county) {
    lines.push(`Hello ${firstName} — nice to meet someone else in ${member.county}. Any favorite spot around town?`);
  } else if (member.county) {
    lines.push(`Hi ${firstName}, lovely profile! How is life treating you in ${member.county}?`);
  }

  if (member.headline) {
    lines.push(`Hello ${firstName}, your headline caught my attention — tell me more about it.`);
  }

  lines.push(`Hi ${firstName}, great to see you in Theophilux Lounge. How is your week going?`);
  lines.push(`Coffee, good music, or a quiet walk — which one sounds most like your ideal weekend?`);

  return Array.from(new Set(lines)).slice(0, 3);
}
