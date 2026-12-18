import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { FOUNDER_EMAIL, useAuth } from './useAuth';

/**
 * Strictly locks Admin Panel access to the founder account:
 * Theophilux (mogakatheophilus310@gmail.com).
 * No other email or account can ever receive admin access in the UI.
 */
export function useIsAdmin() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const userEmail = user?.email?.trim().toLowerCase() ?? '';
  const isFounderEmail = Boolean(userId) && userEmail === FOUNDER_EMAIL;

  const [rpcReady, setRpcReady] = useState<boolean | null>(null);
  const checkedUserIdRef = useRef<string | null>(null);

  const checkRpc = useCallback(async () => {
    if (!isFounderEmail || !userId || !isSupabaseConfigured) {
      checkedUserIdRef.current = null;
      setRpcReady(null);
      return;
    }

    try {
      const { data, error } = await supabase.rpc('is_admin');
      checkedUserIdRef.current = userId;
      setRpcReady(!error && Boolean(data));
    } catch {
      setRpcReady(false);
    }
  }, [isFounderEmail, userId]);

  useEffect(() => {
    if (!isFounderEmail || !userId || !isSupabaseConfigured) {
      checkedUserIdRef.current = null;
      setRpcReady(null);
      return;
    }
    if (checkedUserIdRef.current === userId) return;
    void checkRpc();
  }, [checkRpc, isFounderEmail, userId]);

  return {
    isAdmin: isFounderEmail,
    checking: authLoading,
    rpcReady,
    recheckAdmin: checkRpc,
  };
}
