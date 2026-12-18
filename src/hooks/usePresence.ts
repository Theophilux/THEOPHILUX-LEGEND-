import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatPresenceStatus } from '../lib/timeUtils';
import type { PresenceRow } from '../lib/types';

export function usePresenceHeartbeat(enabled: boolean) {
  const lastTouchRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled || !isSupabaseConfigured) return;

    const touch = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastTouchRef.current < 25_000) return;
      lastTouchRef.current = now;
      supabase.rpc('touch_last_seen').then(() => {});
    };

    touch();
    const interval = window.setInterval(touch, 2 * 60 * 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        touch();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [enabled]);
}

export function usePresence(userIds: Array<string | null | undefined>) {
  const [presenceMap, setPresenceMap] = useState<Record<string, string>>({});

  const idsKey = useMemo(() => {
    const unique = Array.from(
      new Set(userIds.filter((id): id is string => Boolean(id && id.length > 10)))
    ).sort();
    return unique.join(',');
  }, [userIds]);

  const fetchPresence = useCallback(async () => {
    if (!idsKey || !isSupabaseConfigured) {
      setPresenceMap({});
      return;
    }

    const uids = idsKey.split(',').filter(Boolean);
    if (uids.length === 0) return;

    try {
      const { data, error } = await supabase.rpc('get_presence', { uids });
      if (error || !Array.isArray(data)) return;

      const next: Record<string, string> = {};
      for (const row of data as PresenceRow[]) {
        if (row.user_id && row.last_seen_at) {
          next[String(row.user_id)] = String(row.last_seen_at);
        }
      }
      setPresenceMap(next);
    } catch {
      // Presence is non-blocking
    }
  }, [idsKey]);

  useEffect(() => {
    fetchPresence();
    if (!idsKey) return;

    const interval = window.setInterval(fetchPresence, 60_000);
    const onFocus = () => fetchPresence();
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [fetchPresence, idsKey]);

  const getStatus = useCallback(
    (userId?: string | null) => {
      if (!userId) return null;
      return formatPresenceStatus(presenceMap[userId]);
    },
    [presenceMap]
  );

  return {
    presenceMap,
    getStatus,
    refreshPresence: fetchPresence,
  };
}
