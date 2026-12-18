import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearMediaSessionCache,
  getCachedMediaStatus,
  getLastMediaDiagnostic,
  getMediaStatus,
  subscribeMediaDiagnostic,
  subscribeMediaStatus,
  type MediaDiagnostic,
  type MediaStatus,
} from '../lib/mediaUpload';
import { useAuth } from './useAuth';

const DEFAULT_MEDIA_STATUS: MediaStatus = {
  backend: 'supabase',
  limits: {
    imageMB: 10,
    videoMB: 25,
    audioMB: 10,
  },
};

export function useMediaStatus() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const lastUserIdRef = useRef<string | null>(userId);
  const [status, setStatus] = useState<MediaStatus>(
    () => getCachedMediaStatus() ?? DEFAULT_MEDIA_STATUS
  );
  const [diagnostic, setDiagnostic] = useState<MediaDiagnostic | null>(
    () => getLastMediaDiagnostic()
  );
  const [loading, setLoading] = useState<boolean>(() => !getCachedMediaStatus());

  useEffect(() => {
    const unsubStatus = subscribeMediaStatus((next) => {
      setStatus(next);
      setLoading(false);
    });
    const unsubDiag = subscribeMediaDiagnostic((next) => {
      setDiagnostic(next);
    });
    return () => {
      unsubStatus();
      unsubDiag();
    };
  }, []);

  useEffect(() => {
    if (lastUserIdRef.current !== userId) {
      clearMediaSessionCache();
      lastUserIdRef.current = userId;
    }

    if (!userId) {
      clearMediaSessionCache();
      setStatus(DEFAULT_MEDIA_STATUS);
      setDiagnostic(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading((prev) => (getCachedMediaStatus() ? false : prev));
    getMediaStatus(false)
      .then((res) => {
        if (!cancelled) {
          setStatus(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const refreshStatus = useCallback(async () => {
    const res = await getMediaStatus(true);
    setStatus(res);
    return res;
  }, []);

  return {
    status,
    loading,
    backend: status.backend,
    limits: status.limits,
    diagnostic,
    refreshStatus,
  };
}

