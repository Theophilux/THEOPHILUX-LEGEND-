import { useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  SuperBadgeId,
  SuperChatThemeId,
  SuperPerkSlot,
  SuperProfileThemeId,
  SuperStoryFrameId,
  UserSuperProgress,
} from '../lib/superPerks';

const FOUNDER_EMAIL = 'mogakatheophilus310@gmail.com';
const FOUNDER_USERNAME = 'theophilux';

const EMPTY_PROGRESS = (userId: string): UserSuperProgress => ({
  user_id: userId,
  tournament_points: 0,
  tournaments_played: 0,
  tournaments_won: 0,
  finals_reached: 0,
  active_chat_theme: null,
  active_profile_theme: null,
  active_story_frame: null,
  active_super_badge: null,
});

/**
 * Trial showcase grant for the founder/admin account (Theophilux) so the
 * Mythic Super Profile, Super Story Frame, and Super Chat Themes are active
 * immediately while testing.
 */
export function buildFounderTrialProgress(userId: string): UserSuperProgress {
  return {
    user_id: userId,
    tournament_points: 5000,
    tournaments_played: 6,
    tournaments_won: 3,
    finals_reached: 5,
    active_chat_theme: 'cyber_midnight',
    active_profile_theme: 'mythic_champion',
    active_story_frame: 'mythic_crown',
    active_super_badge: 'mythic_legend',
  };
}

export function isFounderIdentity(params?: {
  email?: string | null;
  username?: string | null;
  isOwner?: boolean;
}): boolean {
  if (!params) return false;
  if (params.isOwner) return true;
  if (params.email && params.email.trim().toLowerCase() === FOUNDER_EMAIL) return true;
  if (params.username && params.username.trim().toLowerCase() === FOUNDER_USERNAME) return true;
  return false;
}

const superCache = new Map<string, UserSuperProgress>();
const pendingIds = new Set<string>();
const listeners = new Set<() => void>();
let batchTimer: number | null = null;
let tableUnavailable = false;

function notifyAll() {
  for (const cb of listeners) cb();
}

function normalizeRow(row: Record<string, unknown>): UserSuperProgress {
  return {
    user_id: String(row.user_id),
    tournament_points: Number(row.tournament_points ?? 0),
    tournaments_played: Number(row.tournaments_played ?? 0),
    tournaments_won: Number(row.tournaments_won ?? 0),
    finals_reached: Number(row.finals_reached ?? 0),
    active_chat_theme: row.active_chat_theme
      ? (String(row.active_chat_theme) as SuperChatThemeId)
      : null,
    active_profile_theme: row.active_profile_theme
      ? (String(row.active_profile_theme) as SuperProfileThemeId)
      : null,
    active_story_frame: row.active_story_frame
      ? (String(row.active_story_frame) as SuperStoryFrameId)
      : null,
    active_super_badge: row.active_super_badge
      ? (String(row.active_super_badge) as SuperBadgeId)
      : null,
  };
}

async function flushSuperBatch() {
  batchTimer = null;
  if (!isSupabaseConfigured || tableUnavailable || pendingIds.size === 0) return;

  const batch = Array.from(pendingIds);
  pendingIds.clear();

  try {
    const { data, error } = await supabase
      .from('user_super_progress')
      .select(
        'user_id, tournament_points, tournaments_played, tournaments_won, finals_reached, active_chat_theme, active_profile_theme, active_story_frame, active_super_badge'
      )
      .in('user_id', batch);

    if (error) {
      // Stop hammering if migration hasn't been executed yet
      if (error.code === '42P01' || error.message.toLowerCase().includes('user_super_progress')) {
        tableUnavailable = true;
      }
      return;
    }

    const found = new Set<string>();
    for (const raw of (data ?? []) as Array<Record<string, unknown>>) {
      const normalized = normalizeRow(raw);
      found.add(normalized.user_id);
      superCache.set(normalized.user_id, normalized);
    }

    for (const id of batch) {
      if (!found.has(id) && !superCache.has(id)) {
        superCache.set(id, EMPTY_PROGRESS(id));
      }
    }

    notifyAll();
  } catch {
    // non-blocking visual enhancement
  }
}

export function requestSuperProgressBatch(userIds: Array<string | null | undefined>) {
  if (!isSupabaseConfigured || tableUnavailable) return;
  let queued = false;
  for (const rawId of userIds) {
    if (!rawId || rawId.startsWith('seed-') || rawId.startsWith('local-')) continue;
    if (!superCache.has(rawId) && !pendingIds.has(rawId)) {
      pendingIds.add(rawId);
      queued = true;
    }
  }
  if (queued && batchTimer === null && typeof window !== 'undefined') {
    batchTimer = window.setTimeout(() => {
      void flushSuperBatch();
    }, 35);
  }
}

export function setSuperProgressCache(progress: UserSuperProgress) {
  superCache.set(progress.user_id, progress);
  notifyAll();
}

export async function refreshSuperProgressForUser(
  userId: string,
  options?: { isFounder?: boolean }
): Promise<UserSuperProgress> {
  const fallback = options?.isFounder
    ? buildFounderTrialProgress(userId || 'founder')
    : EMPTY_PROGRESS(userId || 'anon');

  if (!isSupabaseConfigured || !userId) return fallback;
  try {
    const { data, error } = await supabase
      .from('user_super_progress')
      .select(
        'user_id, tournament_points, tournaments_played, tournaments_won, finals_reached, active_chat_theme, active_profile_theme, active_story_frame, active_super_badge'
      )
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      if (error.code === '42P01') tableUnavailable = true;
      const existing = superCache.get(userId);
      const result = existing && existing.tournament_points > 0 ? existing : fallback;
      superCache.set(userId, result);
      notifyAll();
      return result;
    }

    let next = data ? normalizeRow(data as Record<string, unknown>) : fallback;
    // Keep founder trial active if DB row doesn't exist or has fewer than 5000 pts yet
    if (options?.isFounder && next.tournament_points < 5000) {
      const existing = superCache.get(userId);
      next = existing && existing.tournament_points >= 5000 ? existing : buildFounderTrialProgress(userId);
    }

    superCache.set(userId, next);
    notifyAll();
    return next;
  } catch {
    return superCache.get(userId) ?? fallback;
  }
}

export async function equipSuperPerkRpc(
  userId: string,
  slot: SuperPerkSlot,
  perkId: string | null,
  options?: { isFounder?: boolean }
): Promise<UserSuperProgress> {
  try {
    const { error } = await supabase.rpc('equip_super_perk', {
      p_slot: slot,
      p_perk_id: perkId ?? '',
    });
    if (error) throw error;
    return refreshSuperProgressForUser(userId, options);
  } catch (err) {
    // On founder trial mode, allow instant live preview switching even before SQL migration is run
    if (options?.isFounder) {
      const base = superCache.get(userId) ?? buildFounderTrialProgress(userId);
      const updated: UserSuperProgress = {
        ...base,
        tournament_points: Math.max(5000, base.tournament_points),
        active_chat_theme:
          slot === 'chat_theme'
            ? (perkId as SuperChatThemeId | null)
            : base.active_chat_theme,
        active_profile_theme:
          slot === 'profile_theme'
            ? (perkId as SuperProfileThemeId | null)
            : base.active_profile_theme,
        active_story_frame:
          slot === 'story_frame'
            ? (perkId as SuperStoryFrameId | null)
            : base.active_story_frame,
        active_super_badge:
          slot === 'super_badge'
            ? (perkId as SuperBadgeId | null)
            : base.active_super_badge,
      };
      superCache.set(userId, updated);
      notifyAll();
      return updated;
    }
    throw err;
  }
}

export function useSuperProgress(
  userId: string | null | undefined,
  options?: { isFounder?: boolean }
): UserSuperProgress | null {
  const [, setTick] = useState(0);
  const isFounder = Boolean(options?.isFounder);

  useEffect(() => {
    const onChange = () => setTick((t) => t + 1);
    listeners.add(onChange);
    if (userId) {
      requestSuperProgressBatch([userId]);
    }
    return () => {
      listeners.delete(onChange);
    };
  }, [userId]);

  if (!userId) return null;
  const cached = superCache.get(userId);

  if (isFounder) {
    if (cached && cached.tournament_points >= 5000) return cached;
    return buildFounderTrialProgress(userId);
  }

  return cached ?? null;
}
