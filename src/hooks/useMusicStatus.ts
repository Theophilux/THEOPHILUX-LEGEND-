import { useCallback, useEffect, useRef, useState } from 'react';
import {
  acceptMusicTermsRpc,
  clearMusicSessionCache,
  getCachedMusicStatus,
  getMusicStatus,
  subscribeMusicStatus,
  type MusicStatus,
} from '../lib/music';
import { useAuth } from './useAuth';

const DEFAULT_STATUS: MusicStatus = {
  enabled: false,
  environment: 'production',
  termsVersion: '1',
  termsAccepted: false,
  attribution: { showCredit: false, creditText: '' },
};

export function useMusicStatus() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const lastUserIdRef = useRef<string | null>(userId);
  const [status, setStatus] = useState<MusicStatus>(() => getCachedMusicStatus() ?? DEFAULT_STATUS);
  const [loading, setLoading] = useState<boolean>(() => !getCachedMusicStatus());

  useEffect(() => {
    const unsub = subscribeMusicStatus((next) => {
      setStatus(next);
      setLoading(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (lastUserIdRef.current !== userId) {
      clearMusicSessionCache();
      lastUserIdRef.current = userId;
    }

    if (!userId) {
      clearMusicSessionCache();
      setStatus(DEFAULT_STATUS);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading((prev) => (getCachedMusicStatus() ? false : prev));
    getMusicStatus(false)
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
    const res = await getMusicStatus(true);
    setStatus(res);
    return res;
  }, []);

  const acceptTerms = useCallback(async () => {
    await acceptMusicTermsRpc();
    setStatus((prev) => ({ ...prev, termsAccepted: true }));
  }, []);

  return {
    status,
    loading,
    enabled: status.enabled,
    environment: status.environment,
    termsAccepted: status.termsAccepted,
    attribution: status.attribution,
    refreshStatus,
    acceptTerms,
  };
}
