import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { clearAllCaches, getCached, setCached } from '../lib/cache';
import { clearPendingReferral, getPendingReferral } from '../lib/config';
import { clearPushLoginPromptDismissed } from '../lib/pushNotifications';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Contact, Profile, RelationOption, ThemePreference } from '../lib/types';
import { fetchMyFollowRequests } from './useFollow';
import { useTheme } from './useTheme';

export const FOUNDER_EMAIL = 'mogakatheophilus310@gmail.com';

interface CachedAuthRecords {
  profile: Profile | null;
  contact: Contact | null;
  relation: RelationOption | null;
}

const AUTH_CACHE_MAX_AGE = 30 * 60 * 1000;

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  contact: Contact | null;
  relation: RelationOption | null;
  isOwner: boolean;
  bannedSuspended: boolean;
  clearBannedSuspended: () => void;
  loading: boolean;
  profileLoading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { setThemeMode } = useTheme();
  const setThemeModeRef = useRef(setThemeMode);
  setThemeModeRef.current = setThemeMode;

  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [relation, setRelation] = useState<RelationOption | null>(null);
  const [bannedSuspended, setBannedSuspended] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(true);

  const sessionRef = useRef<Session | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);
  const inFlightUserIdRef = useRef<string | null>(null);

  const fetchUserRecords = useCallback(async (userId: string, force = false) => {
    if (!isSupabaseConfigured) {
      setProfileLoading(false);
      return;
    }

    if (!force && inFlightUserIdRef.current === userId) {
      return;
    }
    inFlightUserIdRef.current = userId;

    const cacheKey = `auth_${userId}`;
    const cached = getCached<CachedAuthRecords>(cacheKey, AUTH_CACHE_MAX_AGE);
    if (cached?.profile) {
      setProfile(cached.profile);
      setContact(cached.contact);
      setRelation(cached.relation);
      setProfileLoading(false);
    } else if (loadedUserIdRef.current !== userId) {
      setProfileLoading(true);
    }

    try {
      const { data: profileData } = await supabase
        .from('profiles')
        .select(
          'id, username, display_name, avatar_url, bio, county, date_of_birth, relation_id, xp, is_verified, is_private, is_banned, created_at'
        )
        .eq('id', userId)
        .maybeSingle();

      if (profileData?.is_banned) {
        clearAllCaches();
        await supabase.auth.signOut();
        sessionRef.current = null;
        loadedUserIdRef.current = null;
        setSession(null);
        setProfile(null);
        setContact(null);
        setRelation(null);
        setBannedSuspended(true);
        return;
      }

      let nextProfile: Profile | null = null;
      let nextRelation: RelationOption | null = null;

      if (profileData) {
        if (profileData.relation_id) {
          const { data: rel } = await supabase
            .from('relation_options')
            .select('id, label, emoji, adult_only')
            .eq('id', profileData.relation_id)
            .maybeSingle();
          nextRelation = rel ?? null;
        }
        nextProfile = { ...profileData, relation: nextRelation };
        setRelation(nextRelation);
        setProfile(nextProfile);
        setBannedSuspended(false);
      } else {
        setProfile(null);
        setRelation(null);
      }

      const [{ data: contactData }, { data: settingsData }] = await Promise.all([
        supabase
          .from('contacts')
          .select('user_id, phone, whatsapp, whatsapp_visibility')
          .eq('user_id', userId)
          .maybeSingle(),
        supabase
          .from('user_settings')
          .select('theme')
          .eq('user_id', userId)
          .maybeSingle(),
      ]);

      const nextContact = contactData ?? null;
      setContact(nextContact);
      loadedUserIdRef.current = userId;

      setCached<CachedAuthRecords>(cacheKey, {
        profile: nextProfile,
        contact: nextContact,
        relation: nextRelation,
      });

      const remoteTheme = settingsData?.theme as ThemePreference | undefined;
      if (remoteTheme === 'dark' || remoteTheme === 'light' || remoteTheme === 'system') {
        setThemeModeRef.current(remoteTheme);
      }

      // Sync pending follow requests badge
      void fetchMyFollowRequests().catch(() => {});

      // Claim pending referral if user signed up via email confirmation link
      const pendingRef = getPendingReferral();
      if (pendingRef && profileData?.username && profileData.username.toLowerCase() !== pendingRef) {
        supabase
          .rpc('claim_referral', { ref_username: pendingRef })
          .then(
            () => {
              clearPendingReferral();
            },
            () => {
              clearPendingReferral();
            }
          );
      }
    } finally {
      if (inFlightUserIdRef.current === userId) {
        inFlightUserIdRef.current = null;
      }
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    if (!isSupabaseConfigured) {
      setLoading(false);
      setProfileLoading(false);
      return;
    }

    const applySession = (nextSession: Session | null, event?: string) => {
      if (!mounted) return;
      const prevSession = sessionRef.current;
      sessionRef.current = nextSession;

      const prevUserId = prevSession?.user?.id ?? null;
      const nextUserId = nextSession?.user?.id ?? null;

      // Avoid replacing the React session/user reference on background token refreshes
      // or duplicate auth events for the exact same signed-in user.
      const shouldUpdateSessionState =
        prevUserId !== nextUserId ||
        Boolean(prevSession) !== Boolean(nextSession) ||
        event === 'USER_UPDATED' ||
        event === 'SIGNED_OUT';

      if (shouldUpdateSessionState) {
        setSession(nextSession);
      }

      if (nextUserId) {
        if (prevUserId !== nextUserId || loadedUserIdRef.current !== nextUserId || event === 'USER_UPDATED') {
          void fetchUserRecords(nextUserId, event === 'USER_UPDATED');
        }
      } else {
        loadedUserIdRef.current = null;
        inFlightUserIdRef.current = null;
        setProfile(null);
        setContact(null);
        setRelation(null);
        setProfileLoading(false);
      }

      setLoading(false);
    };

    supabase.auth.getSession().then(({ data }) => {
      applySession(data.session ?? null, 'INITIAL_SESSION');
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      applySession(nextSession, event);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchUserRecords]);

  const refreshProfile = useCallback(async () => {
    const uid = sessionRef.current?.user?.id;
    if (uid) {
      await fetchUserRecords(uid, true);
    }
  }, [fetchUserRecords]);

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    clearAllCaches();
    clearPushLoginPromptDismissed();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tc:push-login-gate-reset'));
    }
    sessionRef.current = null;
    loadedUserIdRef.current = null;
    inFlightUserIdRef.current = null;
    setSession(null);
    setProfile(null);
    setContact(null);
    setRelation(null);
    setProfileLoading(false);
  }, []);

  const clearBannedSuspended = useCallback(() => {
    setBannedSuspended(false);
  }, []);

  const user = session?.user ?? null;
  const isOwner =
    Boolean(user?.email) && user!.email!.trim().toLowerCase() === FOUNDER_EMAIL;

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      contact,
      relation,
      isOwner,
      bannedSuspended,
      clearBannedSuspended,
      loading,
      profileLoading,
      refreshProfile,
      signOut,
    }),
    [
      session,
      user,
      profile,
      contact,
      relation,
      isOwner,
      bannedSuspended,
      clearBannedSuspended,
      loading,
      profileLoading,
      refreshProfile,
      signOut,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
