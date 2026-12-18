import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchPostMusicBatch,
  fetchStoryMusicBatch,
  type ContentMusicAttachment,
} from '../lib/music';
import { useIsAdultUser } from './useDating';
import { useMusicStatus } from './useMusicStatus';

function filterByAudienceAndAvailability(
  rawMap: Record<string, ContentMusicAttachment>,
  adultReady: boolean,
  isAdult: boolean
): Record<string, ContentMusicAttachment> {
  const out: Record<string, ContentMusicAttachment> = {};
  for (const [id, item] of Object.entries(rawMap)) {
    if (item.unavailable || item.blocked) continue;
    // Hide explicit tracks for under-18 or unverified age members
    if (item.explicit && (!adultReady || !isAdult)) continue;
    out[id] = item;
  }
  return out;
}

export function usePostMusicMap(postIds: string[]) {
  const { enabled } = useMusicStatus();
  const { ready: adultReady, isAdult } = useIsAdultUser();
  const [rawMap, setRawMap] = useState<Record<string, ContentMusicAttachment>>({});
  const checkedIdsRef = useRef<Set<string>>(new Set());

  const idsKey = useMemo(() => {
    const clean = Array.from(
      new Set(
        postIds.filter(
          (id) =>
            Boolean(id) &&
            !id.startsWith('seed-') &&
            !id.startsWith('local-') &&
            !id.startsWith('reel-')
        )
      )
    );
    clean.sort();
    return clean.join(',');
  }, [postIds]);

  useEffect(() => {
    if (!enabled || !idsKey) return;
    let cancelled = false;
    const missing = idsKey.split(',').filter((id) => !checkedIdsRef.current.has(id));
    if (missing.length === 0) return;

    for (const id of missing) {
      checkedIdsRef.current.add(id);
    }

    fetchPostMusicBatch(missing)
      .then((batch) => {
        if (cancelled) return;
        setRawMap((prev) => {
          const next = { ...prev };
          for (const id of missing) {
            if (batch[id]) {
              next[id] = batch[id];
            } else {
              // Mark checked so we don't refetch posts with no music
              next[id] = {
                contentId: id,
                song_id: '',
                title: '',
                artist_name: '',
                duration_sec: 0,
                explicit: false,
                unavailable: true,
                blocked: false,
                start_sec: 0,
                clip_sec: 0,
                music_volume: 1,
                original_volume: 0.5,
              };
            }
          }
          return next;
        });
      })
      .catch(() => {
        if (!cancelled) {
          for (const id of missing) {
            checkedIdsRef.current.delete(id);
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, idsKey]);

  const refreshPostMusic = useCallback(async (postId: string) => {
    try {
      checkedIdsRef.current.add(postId);
      const batch = await fetchPostMusicBatch([postId]);
      setRawMap((prev) => {
        const next = { ...prev };
        if (batch[postId]) {
          next[postId] = batch[postId];
        } else {
          delete next[postId];
        }
        return next;
      });
    } catch {
      // keep existing state on transient errors
    }
  }, []);

  const removePostMusicLocal = useCallback((postId: string) => {
    checkedIdsRef.current.delete(postId);
    setRawMap((prev) => {
      const next = { ...prev };
      delete next[postId];
      return next;
    });
  }, []);

  const musicMap = useMemo(() => {
    if (!enabled) return {};
    return filterByAudienceAndAvailability(rawMap, adultReady, isAdult);
  }, [adultReady, enabled, isAdult, rawMap]);

  return { musicMap, refreshPostMusic, removePostMusicLocal };
}

export function useStoryMusicMap(storyIds: string[]) {
  const { enabled } = useMusicStatus();
  const { ready: adultReady, isAdult } = useIsAdultUser();
  const [rawMap, setRawMap] = useState<Record<string, ContentMusicAttachment>>({});
  const checkedIdsRef = useRef<Set<string>>(new Set());

  const idsKey = useMemo(() => {
    const clean = Array.from(
      new Set(storyIds.filter((id) => Boolean(id) && !id.startsWith('seed-') && !id.startsWith('local-')))
    );
    clean.sort();
    return clean.join(',');
  }, [storyIds]);

  useEffect(() => {
    if (!enabled || !idsKey) return;
    let cancelled = false;
    const missing = idsKey.split(',').filter((id) => !checkedIdsRef.current.has(id));
    if (missing.length === 0) return;

    for (const id of missing) {
      checkedIdsRef.current.add(id);
    }

    fetchStoryMusicBatch(missing)
      .then((batch) => {
        if (cancelled) return;
        setRawMap((prev) => {
          const next = { ...prev };
          for (const id of missing) {
            if (batch[id]) {
              next[id] = batch[id];
            } else {
              next[id] = {
                contentId: id,
                song_id: '',
                title: '',
                artist_name: '',
                duration_sec: 0,
                explicit: false,
                unavailable: true,
                blocked: false,
                start_sec: 0,
                clip_sec: 0,
                music_volume: 1,
                original_volume: 0.5,
              };
            }
          }
          return next;
        });
      })
      .catch(() => {
        if (!cancelled) {
          for (const id of missing) {
            checkedIdsRef.current.delete(id);
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, idsKey]);

  const refreshStoryMusic = useCallback(async (storyId: string) => {
    try {
      checkedIdsRef.current.add(storyId);
      const batch = await fetchStoryMusicBatch([storyId]);
      setRawMap((prev) => {
        const next = { ...prev };
        if (batch[storyId]) next[storyId] = batch[storyId];
        else delete next[storyId];
        return next;
      });
    } catch {
      // ignore
    }
  }, []);

  const removeStoryMusicLocal = useCallback((storyId: string) => {
    checkedIdsRef.current.delete(storyId);
    setRawMap((prev) => {
      const next = { ...prev };
      delete next[storyId];
      return next;
    });
  }, []);

  const musicMap = useMemo(() => {
    if (!enabled) return {};
    return filterByAudienceAndAvailability(rawMap, adultReady, isAdult);
  }, [adultReady, enabled, isAdult, rawMap]);

  return { musicMap, refreshStoryMusic, removeStoryMusicLocal };
}
