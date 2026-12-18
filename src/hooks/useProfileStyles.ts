import { useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ProfileStyleInfo, RingStyle } from '../lib/types';

const styleCache = new Map<string, ProfileStyleInfo>();
const pendingIds = new Set<string>();
const listeners = new Set<() => void>();
let batchTimer: number | null = null;

function normalizeRingStyle(val: unknown): RingStyle | null {
  if (val === 'gold' || val === 'fire' || val === 'neon' || val === 'rainbow') {
    return val;
  }
  return null;
}

function notifyListeners() {
  for (const cb of listeners) {
    cb();
  }
}

async function flushBatch() {
  batchTimer = null;
  if (!isSupabaseConfigured || pendingIds.size === 0) return;

  const batch = Array.from(pendingIds);
  pendingIds.clear();

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, ring_style, custom_title')
      .in('id', batch);

    if (error || !data) return;

    const foundIds = new Set<string>();
    for (const row of data as Array<Record<string, unknown>>) {
      const id = String(row.id);
      foundIds.add(id);
      styleCache.set(id, {
        ring_style: normalizeRingStyle(row.ring_style),
        custom_title: row.custom_title ? String(row.custom_title) : null,
      });
    }

    // Mark missing IDs as empty so we do not re-fetch repeatedly
    for (const id of batch) {
      if (!foundIds.has(id) && !styleCache.has(id)) {
        styleCache.set(id, { ring_style: null, custom_title: null });
      }
    }

    notifyListeners();
  } catch {
    // Non-blocking cosmetic lookup
  }
}

export function requestProfileStyles(userIds: Array<string | null | undefined>) {
  if (!isSupabaseConfigured) return;
  let queued = false;
  for (const rawId of userIds) {
    if (!rawId || rawId.startsWith('seed-') || rawId.startsWith('local-')) continue;
    if (!styleCache.has(rawId) && !pendingIds.has(rawId)) {
      pendingIds.add(rawId);
      queued = true;
    }
  }
  if (queued && batchTimer === null && typeof window !== 'undefined') {
    batchTimer = window.setTimeout(() => {
      void flushBatch();
    }, 30);
  }
}

export function seedProfileStyles(
  entries: Array<{
    id: string;
    ring_style?: RingStyle | string | null;
    custom_title?: string | null;
  }>
) {
  let changed = false;
  for (const entry of entries) {
    if (!entry.id) continue;
    const next: ProfileStyleInfo = {
      ring_style: normalizeRingStyle(entry.ring_style),
      custom_title: entry.custom_title ? String(entry.custom_title) : null,
    };
    const prev = styleCache.get(entry.id);
    if (
      !prev ||
      prev.ring_style !== next.ring_style ||
      prev.custom_title !== next.custom_title
    ) {
      styleCache.set(entry.id, next);
      changed = true;
    }
  }
  if (changed) notifyListeners();
}

export function updateProfileStyleCache(
  userId: string,
  patch: Partial<ProfileStyleInfo>
) {
  if (!userId) return;
  const prev = styleCache.get(userId) ?? { ring_style: null, custom_title: null };
  styleCache.set(userId, {
    ring_style: patch.ring_style !== undefined ? patch.ring_style : prev.ring_style,
    custom_title:
      patch.custom_title !== undefined ? patch.custom_title : prev.custom_title,
  });
  notifyListeners();
}

export function clearProfileStyleCache() {
  styleCache.clear();
  pendingIds.clear();
}

export function useProfileStyle(
  userId: string | null | undefined,
  fallback?: Partial<ProfileStyleInfo>
): ProfileStyleInfo {
  const [, setVersion] = useState(0);

  useEffect(() => {
    const onUpdate = () => setVersion((v) => v + 1);
    listeners.add(onUpdate);
    if (userId) {
      requestProfileStyles([userId]);
    }
    return () => {
      listeners.delete(onUpdate);
    };
  }, [userId]);

  if (!userId) {
    return {
      ring_style: normalizeRingStyle(fallback?.ring_style),
      custom_title: fallback?.custom_title ?? null,
    };
  }

  const cached = styleCache.get(userId);
  if (cached) return cached;

  return {
    ring_style: normalizeRingStyle(fallback?.ring_style),
    custom_title: fallback?.custom_title ?? null,
  };
}
