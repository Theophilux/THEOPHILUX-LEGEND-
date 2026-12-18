import { useCallback, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { DatingCandidate, DatingMatch, DatingProfile } from '../lib/types';
import { calculateAgeFromDob } from '../lib/validators';
import { useAuth } from './useAuth';
import { notifyWalletRefresh } from './useWallet';

function normalizeDatingProfile(row: Record<string, unknown>): DatingProfile {
  return {
    user_id: String(row.user_id),
    is_active: row.is_active === undefined ? true : Boolean(row.is_active),
    gender: row.gender === 'woman' ? 'woman' : 'man',
    show_me: Array.isArray(row.show_me)
      ? row.show_me.map((v) => (v === 'woman' ? 'woman' : 'man'))
      : ['woman'],
    intent: (row.intent as DatingProfile['intent']) || 'not_sure',
    headline: String(row.headline ?? ''),
    about: String(row.about ?? ''),
    interests: Array.isArray(row.interests) ? row.interests.map(String) : [],
    photos: Array.isArray(row.photos) ? row.photos.map(String) : [],
    min_age: Math.max(18, Number(row.min_age ?? 18) || 18),
    max_age: Math.min(60, Math.max(18, Number(row.max_age ?? 35) || 35)),
    same_county_only: Boolean(row.same_county_only),
  };
}

function normalizeCandidate(row: Record<string, unknown>): DatingCandidate {
  const photos = Array.isArray(row.photos)
    ? row.photos.map(String).filter(Boolean)
    : [];
  const avatarUrl = row.avatar_url ? String(row.avatar_url) : null;
  if (photos.length === 0 && avatarUrl) {
    photos.push(avatarUrl);
  }

  return {
    user_id: String(row.user_id ?? ''),
    username: String(row.username ?? 'member'),
    display_name: String(row.display_name ?? row.username ?? 'Member'),
    age_years: Math.max(18, Number(row.age_years ?? 18) || 18),
    county: row.county ? String(row.county) : null,
    headline: row.headline ? String(row.headline) : null,
    about: row.about ? String(row.about) : null,
    interests: Array.isArray(row.interests) ? row.interests.map(String) : [],
    photos,
    intent: row.intent ? String(row.intent) : null,
    avatar_url: avatarUrl,
    super_liked_me: Boolean(row.super_liked_me),
  };
}

export function useIsAdultUser() {
  const { profile, profileLoading } = useAuth();
  return useMemo(() => {
    if (profileLoading) {
      return { ready: false, isAdult: false, age: 0 };
    }
    const dob = profile?.date_of_birth ?? '';
    const check = calculateAgeFromDob(dob);
    return {
      ready: true,
      isAdult: check.valid && check.isAdult,
      age: check.age,
    };
  }, [profile?.date_of_birth, profileLoading]);
}

export function useDatingProfile() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [datingProfile, setDatingProfile] = useState<DatingProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMyDatingProfile = useCallback(async () => {
    if (!userId || !isSupabaseConfigured) {
      setDatingProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('dating_profiles')
        .select(
          'user_id, is_active, gender, show_me, intent, headline, about, interests, photos, min_age, max_age, same_county_only'
        )
        .eq('user_id', userId)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      setDatingProfile(data ? normalizeDatingProfile(data as Record<string, unknown>) : null);
    } catch {
      setError('Could not load your dating profile right now.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchMyDatingProfile();
  }, [fetchMyDatingProfile]);

  const saveDatingProfile = useCallback(
    async (payload: Omit<DatingProfile, 'user_id'>) => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Please sign in first.');
      }

      const fullPayload: DatingProfile = {
        user_id: user.id,
        ...payload,
      };

      const { data, error: upsertErr } = await supabase
        .from('dating_profiles')
        .upsert(fullPayload, { onConflict: 'user_id' })
        .select()
        .single();

      if (upsertErr) {
        const msg = String(upsertErr.message ?? '').toLowerCase();
        if (msg.includes('adult_only') || msg.includes('18')) {
          throw new Error('Dating is available for members 18+ only.');
        }
        throw new Error('Could not save your dating profile right now. Please try again.');
      }

      const saved = normalizeDatingProfile((data ?? fullPayload) as Record<string, unknown>);
      setDatingProfile(saved);
      return saved;
    },
    [user]
  );

  const setProfileActive = useCallback(
    async (isActive: boolean) => {
      if (!user || !datingProfile || !isSupabaseConfigured) return;
      const prev = datingProfile;
      setDatingProfile({ ...datingProfile, is_active: isActive });

      try {
        const { error: updErr } = await supabase
          .from('dating_profiles')
          .update({ is_active: isActive })
          .eq('user_id', user.id);
        if (updErr) throw updErr;
      } catch {
        setDatingProfile(prev);
        throw new Error('Could not update profile visibility right now.');
      }
    },
    [datingProfile, user]
  );

  const deleteDatingProfile = useCallback(async () => {
    if (!user || !isSupabaseConfigured) return;
    const { error: delErr } = await supabase
      .from('dating_profiles')
      .delete()
      .eq('user_id', user.id);

    if (delErr) {
      throw new Error('Could not delete your dating profile right now.');
    }
    setDatingProfile(null);
  }, [user]);

  return {
    datingProfile,
    loading,
    error,
    refresh: fetchMyDatingProfile,
    saveDatingProfile,
    setProfileActive,
    deleteDatingProfile,
  };
}

export function useDatingDiscover(enabled: boolean) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [cards, setCards] = useState<DatingCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [dailyLimitReached, setDailyLimitReached] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seenIdsRef = { current: new Set<string>() };

  const loadCandidates = useCallback(
    async (append = false) => {
      if (!enabled || !userId || !isSupabaseConfigured) {
        setLoading(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        let nextRows: DatingCandidate[] = [];
        const { data, error: rpcErr } = await supabase.rpc('dating_discover', { lim: 30 });
        
        if (!rpcErr && Array.isArray(data) && data.length > 0) {
          nextRows = data.map(normalizeCandidate);
        } else {
          // Open discovery fallback: fetch all active dating profiles so everyone can meet everyone
          const { data: dRows, error: dErr } = await supabase
            .from('dating_profiles')
            .select('user_id, gender, show_me, intent, headline, about, interests, photos, is_active')
            .eq('is_active', true)
            .neq('user_id', userId)
            .limit(40);

          if (!dErr && Array.isArray(dRows) && dRows.length > 0) {
            const uids = dRows.map((r) => String(r.user_id));
            const { data: profs } = await supabase
              .from('profiles')
              .select('id, username, display_name, avatar_url, county, date_of_birth')
              .in('id', uids);

            const profMap = new Map<string, Record<string, unknown>>();
            for (const p of (profs ?? []) as Array<Record<string, unknown>>) {
              profMap.set(String(p.id), p);
            }

            nextRows = dRows.map((dr) => {
              const uid = String(dr.user_id);
              const p = profMap.get(uid) ?? {};
              const dobCheck = calculateAgeFromDob(String(p.date_of_birth ?? ''));
              return normalizeCandidate({
                user_id: uid,
                username: p.username,
                display_name: p.display_name,
                avatar_url: p.avatar_url,
                county: p.county,
                age_years: dobCheck.age || 21,
                headline: dr.headline,
                about: dr.about,
                interests: dr.interests,
                photos: dr.photos,
                intent: dr.intent,
              });
            });
          }
        }

        if (!append) {
          seenIdsRef.current = new Set(nextRows.map((c) => c.user_id));
          setCards(nextRows);
        } else {
          setCards((prev) => {
            const existing = new Set(prev.map((c) => c.user_id));
            const unique = nextRows.filter((c) => !existing.has(c.user_id));
            return [...prev, ...unique];
          });
        }
      } catch {
        if (!append) {
          setError('Could not load people nearby right now.');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [enabled, userId]
  );

  useEffect(() => {
    if (enabled) {
      loadCandidates(false);
    }
  }, [enabled, loadCandidates]);

  const removeTopCard = useCallback((targetUserId: string) => {
    setCards((prev) => prev.filter((c) => c.user_id !== targetUserId));
  }, []);

  const swipe = useCallback(
    async (
      targetUserId: string,
      act: 'like' | 'pass' | 'super'
    ): Promise<{ matched: boolean; convo: string | null }> => {
      removeTopCard(targetUserId);

      const { data, error: swipeErr } = await supabase.rpc('dating_swipe', {
        target: targetUserId,
        act,
      });

      if (swipeErr) {
        const msg = String(swipeErr.message ?? '').toLowerCase();
        if (msg.includes('daily_limit')) {
          setDailyLimitReached(true);
          throw new Error("You've used your 100 swipes today. Come back tomorrow 💜");
        }
        if (msg.includes('blocked')) {
          throw new Error("You can't interact with this profile.");
        }
        if (msg.includes('adult_only')) {
          throw new Error('Dating is 18+ only.');
        }
        throw new Error('Swipe could not be saved right now.');
      }

      const row = Array.isArray(data) ? data[0] : data;
      return {
        matched: Boolean(row?.matched),
        convo: row?.convo ? String(row.convo) : null,
      };
    },
    [removeTopCard]
  );

  const prependCandidate = useCallback((candidate: DatingCandidate) => {
    setCards((prev) => [candidate, ...prev.filter((c) => c.user_id !== candidate.user_id)]);
  }, []);

  const rewindLastSwipe = useCallback(async (): Promise<DatingCandidate | null> => {
    if (!user || !isSupabaseConfigured) {
      throw new Error('Sign in required.');
    }

    const { data, error: rpcErr } = await supabase.rpc('dating_rewind');
    if (rpcErr) {
      const msg = String(rpcErr.message ?? '').toLowerCase();
      if (msg.includes('no_token')) throw new Error('NO_TOKEN');
      if (msg.includes('nothing_to_rewind')) throw new Error('NOTHING_TO_REWIND');
      if (msg.includes('adult_only')) throw new Error('ADULT_ONLY');
      throw new Error('Could not rewind last swipe right now.');
    }

    notifyWalletRefresh();

    const rewoundId =
      typeof data === 'string'
        ? data
        : String(
            (Array.isArray(data) ? data[0]?.user_id ?? data[0] : data?.user_id ?? data) ?? ''
          );

    if (!rewoundId) {
      await loadCandidates(false);
      return null;
    }

    // Fetch rewound candidate details and prepend to top of stack
    const [{ data: prof }, { data: dProf }] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, county, date_of_birth')
        .eq('id', rewoundId)
        .maybeSingle(),
      supabase
        .from('dating_profiles')
        .select('user_id, headline, about, interests, photos, intent')
        .eq('user_id', rewoundId)
        .maybeSingle(),
    ]);

    if (prof) {
      const dobCheck = calculateAgeFromDob(String(prof.date_of_birth ?? ''));
      const candidate = normalizeCandidate({
        user_id: rewoundId,
        username: prof.username,
        display_name: prof.display_name,
        avatar_url: prof.avatar_url,
        county: prof.county,
        age_years: dobCheck.age || 18,
        headline: dProf?.headline,
        about: dProf?.about,
        interests: dProf?.interests,
        photos: dProf?.photos,
        intent: dProf?.intent,
      });
      prependCandidate(candidate);
      return candidate;
    }

    await loadCandidates(false);
    return null;
  }, [loadCandidates, prependCandidate, user]);

  return {
    cards,
    loading,
    loadingMore,
    dailyLimitReached,
    error,
    reload: () => loadCandidates(false),
    loadMore: () => loadCandidates(true),
    removeTopCard,
    prependCandidate,
    rewindLastSwipe,
    swipe,
  };
}

export function useDatingMatches(enabled: boolean) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [matches, setMatches] = useState<DatingMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMatches = useCallback(async () => {
    if (!enabled || !userId || !isSupabaseConfigured) {
      setMatches([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc('my_matches');
      if (rpcErr) throw rpcErr;

      const list = ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
        match_id: String(r.match_id ?? ''),
        convo: String(r.convo ?? ''),
        matched_at: String(r.matched_at ?? new Date().toISOString()),
        other_id: String(r.other_id ?? ''),
        username: String(r.username ?? 'member'),
        display_name: String(r.display_name ?? r.username ?? 'Match'),
        avatar_url: r.avatar_url ? String(r.avatar_url) : null,
        headline: r.headline ? String(r.headline) : null,
        photo: r.photo ? String(r.photo) : null,
        age_years: r.age_years !== null && r.age_years !== undefined ? Number(r.age_years) : null,
      }));

      list.sort(
        (a, b) => new Date(b.matched_at).getTime() - new Date(a.matched_at).getTime()
      );
      setMatches(list);
    } catch {
      setError('Could not load your matches right now.');
    } finally {
      setLoading(false);
    }
  }, [enabled, userId]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  return {
    matches,
    loading,
    error,
    refresh: loadMatches,
  };
}
