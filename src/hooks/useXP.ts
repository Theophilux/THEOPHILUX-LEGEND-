import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCached, setCached } from '../lib/cache';
import { computeKenyaStreak, getBadgesForCount, getLevelInfo } from '../lib/levels';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuth } from './useAuth';

interface XpCachePayload {
  dates: string[];
  count: number;
}
const XP_CACHE_MAX_AGE = 10 * 60 * 1000;

export function notifyXpRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tc:xp-refresh'));
  }
}

export function useXP() {
  const { user, profile, refreshProfile } = useAuth();
  const userId = user?.id ?? null;
  const refreshProfileRef = useRef(refreshProfile);
  refreshProfileRef.current = refreshProfile;

  const cachedInit = userId ? getCached<XpCachePayload>(`xp_${userId}`, XP_CACHE_MAX_AGE) : null;

  const [approvedDates, setApprovedDates] = useState<string[]>(() => cachedInit?.dates ?? []);
  const [completedCount, setCompletedCount] = useState<number>(() => cachedInit?.count ?? 0);
  const [loading, setLoading] = useState<boolean>(!cachedInit);
  const hasDataRef = useRef((cachedInit?.dates?.length ?? 0) > 0);
  hasDataRef.current = approvedDates.length > 0;

  const fetchApprovedChallenges = useCallback(async () => {
    if (!userId || !isSupabaseConfigured) {
      setApprovedDates([]);
      setCompletedCount(0);
      setLoading(false);
      return;
    }

    const cached = getCached<XpCachePayload>(`xp_${userId}`, XP_CACHE_MAX_AGE);
    if (cached) {
      setApprovedDates(cached.dates);
      setCompletedCount(cached.count);
      setLoading(false);
    } else if (!hasDataRef.current) {
      setLoading(true);
    }

    try {
      // Streak and challenge count only count challenges approved by a friend
      const { data, error } = await supabase
        .from('my_assignments')
        .select('id, completed_at, reviewed_at, created_at')
        .eq('to_user', userId)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false });

      if (error) throw error;
      const rows = (data ?? []) as Array<{
        id: string;
        completed_at: string | null;
        reviewed_at: string | null;
        created_at: string;
      }>;
      const dates = rows.map((r) => String(r.completed_at || r.reviewed_at || r.created_at));
      setCompletedCount(rows.length);
      setApprovedDates(dates);
      setCached<XpCachePayload>(`xp_${userId}`, { dates, count: rows.length });
    } catch {
      // Keep prior state silently if transient
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchApprovedChallenges();
  }, [fetchApprovedChallenges]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onRefresh = () => {
      void Promise.all([refreshProfileRef.current(), fetchApprovedChallenges()]);
    };
    window.addEventListener('tc:xp-refresh', onRefresh);
    return () => {
      window.removeEventListener('tc:xp-refresh', onRefresh);
    };
  }, [fetchApprovedChallenges]);

  const xp = useMemo(() => Math.max(0, Number(profile?.xp ?? 0) || 0), [profile?.xp]);
  const levelInfo = useMemo(() => getLevelInfo(xp), [xp]);
  const streak = useMemo(() => computeKenyaStreak(approvedDates), [approvedDates]);
  const badges = useMemo(() => getBadgesForCount(completedCount), [completedCount]);

  const refresh = useCallback(async () => {
    await Promise.all([refreshProfile(), fetchApprovedChallenges()]);
  }, [fetchApprovedChallenges, refreshProfile]);

  return {
    xp,
    levelInfo,
    streak,
    completedCount,
    badges,
    loading,
    refresh,
  };
}
