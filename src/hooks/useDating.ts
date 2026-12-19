import { useCallback, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  DatingCandidate,
  DatingMatch,
  DatingProfile,
  LoungeMember,
  LoungeWaveItem,
} from '../lib/types';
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

function normalizeLoungeMember(row: Record<string, unknown>): LoungeMember {
  const avatarUrl = row.avatar_url ? String(row.avatar_url) : null;
  const rawPhotos = Array.isArray(row.photos)
    ? row.photos.map(String).filter((p) => p.trim().length > 0)
    : [];
  if (rawPhotos.length === 0 && avatarUrl) {
    rawPhotos.push(avatarUrl);
  }

  const rawGender = row.gender ? String(row.gender).toLowerCase() : null;
  const gender: LoungeMember['gender'] =
    rawGender === 'woman' ? 'woman' : rawGender === 'man' ? 'man' : null;

  return {
    user_id: String(row.user_id ?? row.id ?? ''),
    username: String(row.username ?? 'member'),
    display_name: String(row.display_name || row.username || 'Member'),
    age_years: Math.max(18, Number(row.age_years ?? 18) || 18),
    county: row.county ? String(row.county) : null,
    bio: row.bio ? String(row.bio) : null,
    headline: row.headline ? String(row.headline) : null,
    about: row.about ? String(row.about) : null,
    interests: Array.isArray(row.interests) ? row.interests.map(String).filter(Boolean) : [],
    photos: rawPhotos,
    intent: row.intent ? String(row.intent) : null,
    gender,
    avatar_url: avatarUrl,
    has_dating_profile: Boolean(row.has_dating_profile),
    is_verified: Boolean(row.is_verified),
    last_seen_at: row.last_seen_at ? String(row.last_seen_at) : null,
    created_at: row.created_at ? String(row.created_at) : null,
  };
}

function readLocalSet(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeLocalSet(key: string, values: Set<string>) {
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(values).slice(0, 200)));
  } catch {
    // Ignore storage quota errors
  }
}

export function useOpenLoungeMembers(enabled: boolean) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [members, setMembers] = useState<LoungeMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!enabled || !userId || !isSupabaseConfigured) {
      setMembers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Primary: Open Lounge RPC returning ALL non-banned, non-blocked 18+ members
      const { data: rpcData, error: rpcErr } = await supabase.rpc('open_lounge_directory', {
        lim: 150,
      });

      if (!rpcErr && Array.isArray(rpcData)) {
        const normalized = (rpcData as Array<Record<string, unknown>>)
          .map(normalizeLoungeMember)
          .filter((m) => m.user_id && m.user_id !== userId);
        setMembers(normalized);
        setUsingFallback(false);
        return;
      }

      // Graceful client fallback before the SQL migration is run
      setUsingFallback(true);
      const [{ data: profs, error: profErr }, { data: datingRows }, { data: blockRows }] =
        await Promise.all([
          supabase
            .from('profiles')
            .select(
              'id, username, display_name, avatar_url, county, bio, date_of_birth, is_verified, is_banned, created_at'
            )
            .neq('id', userId)
            .limit(150),
          supabase
            .from('dating_profiles')
            .select('user_id, is_active, gender, intent, headline, about, interests, photos')
            .neq('user_id', userId)
            .limit(150),
          supabase
            .from('blocks')
            .select('blocker_id, blocked_id')
            .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`),
        ]);

      if (profErr) throw profErr;

      const blockedSet = new Set<string>();
      for (const b of (blockRows ?? []) as Array<Record<string, unknown>>) {
        const blocker = String(b.blocker_id ?? '');
        const blocked = String(b.blocked_id ?? '');
        if (blocker && blocker !== userId) blockedSet.add(blocker);
        if (blocked && blocked !== userId) blockedSet.add(blocked);
      }

      const datingMap = new Map<string, Record<string, unknown>>();
      for (const d of (datingRows ?? []) as Array<Record<string, unknown>>) {
        datingMap.set(String(d.user_id), d);
      }

      const nextList: LoungeMember[] = [];
      for (const p of (profs ?? []) as Array<Record<string, unknown>>) {
        const pid = String(p.id ?? '');
        if (!pid || pid === userId || blockedSet.has(pid) || Boolean(p.is_banned)) continue;

        const dobCheck = calculateAgeFromDob(String(p.date_of_birth ?? ''));
        if (!dobCheck.valid || !dobCheck.isAdult) continue;

        const dp = datingMap.get(pid);
        if (dp && dp.is_active === false) continue;

        nextList.push(
          normalizeLoungeMember({
            user_id: pid,
            username: p.username,
            display_name: p.display_name,
            avatar_url: p.avatar_url,
            county: p.county,
            bio: p.bio,
            age_years: dobCheck.age,
            is_verified: p.is_verified,
            has_dating_profile: Boolean(dp),
            gender: dp?.gender ?? null,
            intent: dp?.intent ?? null,
            headline: dp?.headline ?? null,
            about: dp?.about ?? null,
            interests: dp?.interests ?? [],
            photos: dp?.photos ?? [],
            created_at: p.created_at,
          })
        );
      }

      nextList.sort((a, b) => {
        const aReady = Number(a.has_dating_profile && a.photos.length > 0);
        const bReady = Number(b.has_dating_profile && b.photos.length > 0);
        if (aReady !== bReady) return bReady - aReady;
        return a.display_name.localeCompare(b.display_name);
      });

      setMembers(nextList);
    } catch {
      setError('Could not load Lounge members right now.');
    } finally {
      setLoading(false);
    }
  }, [enabled, userId]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const removeMember = useCallback((targetUserId: string) => {
    setMembers((prev) => prev.filter((m) => m.user_id !== targetUserId));
  }, []);

  return {
    members,
    loading,
    error,
    usingFallback,
    refresh: loadMembers,
    removeMember,
  };
}

export async function openLoungeChat(targetUserId: string): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Messaging is unavailable right now.');
  }

  const { data: openData, error: openErr } = await supabase.rpc('open_lounge_chat', {
    target: targetUserId,
  });

  if (!openErr && openData) {
    return String(openData);
  }

  const openMsg = String(openErr?.message ?? '').toLowerCase();
  if (openMsg.includes('blocked')) {
    throw new Error('You cannot message this account.');
  }
  if (openMsg.includes('adult_only')) {
    throw new Error('Theophilux Lounge is for members 18+ only.');
  }

  // Fallback if the new RPC has not been installed in Supabase yet
  const { data: dmData, error: dmErr } = await supabase.rpc('get_or_create_dm', {
    other: targetUserId,
  });

  if (!dmErr && dmData) {
    return String(dmData);
  }

  const dmMsg = String(dmErr?.message ?? '').toLowerCase();
  if (dmMsg.includes('not_allowed') || dmMsg.includes('follow')) {
    throw new Error('Please run the updated Open Lounge SQL in Supabase to enable instant chat with everyone.');
  }
  throw new Error('Could not open conversation right now.');
}

export async function sendIntroToChat(
  senderId: string,
  targetUserId: string,
  messageBody: string
): Promise<string> {
  const text = messageBody.trim().slice(0, 600);
  if (!text) {
    throw new Error('Write a short message first.');
  }

  const convoId = await openLoungeChat(targetUserId);

  const { error: msgErr } = await supabase.from('messages').insert({
    conversation_id: convoId,
    sender_id: senderId,
    body: text,
  });

  if (msgErr) {
    // Still return convoId so user lands in the chat even if auto-send is blocked
    console.warn('Intro message auto-send failed:', msgErr.message);
  }

  return convoId;
}

export async function sendLoungeWave(
  senderId: string,
  targetUserId: string,
  note?: string
): Promise<{ throttled: boolean; deliveredVia: 'rpc' | 'notification' | 'chat'; convoId?: string }> {
  if (!isSupabaseConfigured) {
    throw new Error('Unavailable right now.');
  }

  const cleanNote = note?.trim().slice(0, 180) || null;

  // 1. Primary: dedicated lounge_waves RPC (never blocked by notifications RLS or CHECK constraints)
  const { data, error: rpcErr } = await supabase.rpc('send_lounge_wave', {
    target: targetUserId,
    note: cleanNote,
  });

  if (!rpcErr) {
    const throttled = Boolean(
      data && typeof data === 'object' && (data as Record<string, unknown>).throttled
    );
    const key = `tc_lounge_waved_${senderId}`;
    const set = readLocalSet(key);
    set.add(targetUserId);
    writeLocalSet(key, set);
    return { throttled, deliveredVia: 'rpc' };
  }

  const rpcMsg = String(rpcErr.message ?? '').toLowerCase();
  if (rpcMsg.includes('blocked')) {
    throw new Error('You cannot send a wave to this account.');
  }
  if (rpcMsg.includes('adult_only')) {
    throw new Error('Theophilux Lounge is for members 18+ only.');
  }

  // 2. Secondary fallback: try direct table insert into lounge_waves if table exists without RPC
  const { error: waveTableErr } = await supabase.from('lounge_waves').insert({
    sender_id: senderId,
    recipient_id: targetUserId,
    note: cleanNote,
    status: 'pending',
  });

  if (!waveTableErr) {
    const key = `tc_lounge_waved_${senderId}`;
    const set = readLocalSet(key);
    set.add(targetUserId);
    writeLocalSet(key, set);
    return { throttled: false, deliveredVia: 'rpc' };
  }

  // 3. Tertiary fallback: deliver the wave directly as a polite DM message if DM access exists
  try {
    const waveText = cleanNote
      ? `👋 ${cleanNote}`
      : '👋 Sent you a wave from Theophilux Lounge — would love to connect!';
    const convoId = await sendIntroToChat(senderId, targetUserId, waveText);
    const key = `tc_lounge_waved_${senderId}`;
    const set = readLocalSet(key);
    set.add(targetUserId);
    writeLocalSet(key, set);
    return { throttled: false, deliveredVia: 'chat', convoId };
  } catch {
    throw new Error(
      'Waves need the updated Open Lounge SQL run once in Supabase to work for everyone.'
    );
  }
}

export function useLoungeFavorites() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const storageKey = userId ? `tc_lounge_favs_${userId}` : '';

  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() =>
    storageKey ? readLocalSet(storageKey) : new Set()
  );

  useEffect(() => {
    if (!userId || !storageKey) {
      setFavoriteIds(new Set());
      return;
    }

    setFavoriteIds(readLocalSet(storageKey));

    if (!isSupabaseConfigured) return;
    supabase
      .rpc('my_lounge_favorites')
      .then(({ data, error }) => {
        if (!error && Array.isArray(data)) {
          const remoteSet = new Set(
            (data as Array<Record<string, unknown>>)
              .map((r) => String(r.target_id ?? ''))
              .filter(Boolean)
          );
          setFavoriteIds(remoteSet);
          writeLocalSet(storageKey, remoteSet);
        }
      });
  }, [storageKey, userId]);

  const toggleFavorite = useCallback(
    async (targetUserId: string): Promise<boolean> => {
      let nextState = false;
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (next.has(targetUserId)) {
          next.delete(targetUserId);
          nextState = false;
        } else {
          next.add(targetUserId);
          nextState = true;
        }
        if (storageKey) writeLocalSet(storageKey, next);
        return next;
      });

      if (userId && isSupabaseConfigured) {
        try {
          const { data, error } = await supabase.rpc('toggle_lounge_favorite', {
            target: targetUserId,
          });
          if (!error && typeof data === 'boolean') {
            nextState = data;
          }
        } catch {
          // Keep instant local state if migration hasn't run yet
        }
      }

      return nextState;
    },
    [storageKey, userId]
  );

  return { favoriteIds, toggleFavorite };
}

export function useLoungeWaves(enabled: boolean) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [waves, setWaves] = useState<LoungeWaveItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wavedIds, setWavedIds] = useState<Set<string>>(() =>
    userId ? readLocalSet(`tc_lounge_waved_${userId}`) : new Set()
  );

  const loadWaves = useCallback(async () => {
    if (!enabled || !userId || !isSupabaseConfigured) {
      setWaves([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Primary: dedicated my_lounge_waves RPC (received + sent with status)
      const { data: rpcRows, error: rpcErr } = await supabase.rpc('my_lounge_waves');

      if (!rpcErr && Array.isArray(rpcRows)) {
        const list: LoungeWaveItem[] = (rpcRows as Array<Record<string, unknown>>).map((r) => ({
          id: String(r.id ?? ''),
          direction: r.direction === 'sent' ? 'sent' : 'received',
          actor_id: String(r.other_id ?? ''),
          username: String(r.username ?? 'member'),
          display_name: String(r.display_name ?? r.username ?? 'Member'),
          avatar_url: r.avatar_url ? String(r.avatar_url) : null,
          county: r.county ? String(r.county) : null,
          age_years:
            r.age_years !== null && r.age_years !== undefined ? Number(r.age_years) : null,
          is_verified: Boolean(r.is_verified),
          message: r.note ? String(r.note) : null,
          status:
            r.status === 'accepted'
              ? 'accepted'
              : r.status === 'dismissed'
                ? 'dismissed'
                : 'pending',
          created_at: String(r.created_at ?? new Date().toISOString()),
          is_read: r.status === 'accepted',
        }));

        setWaves(list);

        const nextWaved = readLocalSet(`tc_lounge_waved_${userId}`);
        for (const item of list) {
          if (item.direction === 'sent') nextWaved.add(item.actor_id);
        }
        setWavedIds(nextWaved);
        writeLocalSet(`tc_lounge_waved_${userId}`, nextWaved);
        return;
      }

      // Fallback: read incoming dating_match notifications
      const { data: notifRows, error: nErr } = await supabase
        .from('notifications')
        .select('id, actor_id, message, created_at, is_read')
        .eq('user_id', userId)
        .eq('type', 'dating_match')
        .order('created_at', { ascending: false })
        .limit(40);

      if (nErr) throw nErr;

      const rows = (notifRows ?? []) as Array<Record<string, unknown>>;
      const actorIds = Array.from(
        new Set(rows.map((r) => String(r.actor_id ?? '')).filter(Boolean))
      );

      const profMap = new Map<string, Record<string, unknown>>();
      if (actorIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, county, is_verified')
          .in('id', actorIds);
        for (const p of (profs ?? []) as Array<Record<string, unknown>>) {
          profMap.set(String(p.id), p);
        }
      }

      const items: LoungeWaveItem[] = rows
        .map((r) => {
          const actorId = String(r.actor_id ?? '');
          const p = profMap.get(actorId);
          return {
            id: String(r.id ?? ''),
            direction: 'received' as const,
            actor_id: actorId,
            username: String(p?.username ?? 'member'),
            display_name: String(p?.display_name ?? p?.username ?? 'Member'),
            avatar_url: p?.avatar_url ? String(p.avatar_url) : null,
            county: p?.county ? String(p.county) : null,
            is_verified: Boolean(p?.is_verified),
            message: r.message ? String(r.message) : null,
            status: 'pending' as const,
            created_at: String(r.created_at ?? new Date().toISOString()),
            is_read: Boolean(r.is_read),
          };
        })
        .filter((w) => w.actor_id && w.actor_id !== userId);

      setWaves(items);
      setWavedIds(readLocalSet(`tc_lounge_waved_${userId}`));
    } catch {
      setError('Could not load waves right now.');
    } finally {
      setLoading(false);
    }
  }, [enabled, userId]);

  useEffect(() => {
    loadWaves();
  }, [loadWaves]);

  const markWaved = useCallback(
    (targetUserId: string) => {
      setWavedIds((prev) => {
        const next = new Set(prev);
        next.add(targetUserId);
        if (userId) writeLocalSet(`tc_lounge_waved_${userId}`, next);
        return next;
      });
    },
    [userId]
  );

  const respondWave = useCallback(
    async (wave: LoungeWaveItem, accept: boolean): Promise<string | null> => {
      setWaves((prev) =>
        accept
          ? prev.map((w) => (w.id === wave.id ? { ...w, status: 'accepted', is_read: true } : w))
          : prev.filter((w) => w.id !== wave.id)
      );

      const { data, error: rpcErr } = await supabase.rpc('respond_lounge_wave', {
        p_wave_id: wave.id,
        p_accept: accept,
      });

      if (!rpcErr && data && typeof data === 'object') {
        const cid = (data as Record<string, unknown>).conversation_id;
        return cid ? String(cid) : null;
      }

      if (accept) {
        return openLoungeChat(wave.actor_id);
      }
      return null;
    },
    []
  );

  const received = useMemo(() => waves.filter((w) => w.direction === 'received'), [waves]);
  const sent = useMemo(() => waves.filter((w) => w.direction === 'sent'), [waves]);

  return {
    waves,
    received,
    sent,
    wavedIds,
    markWaved,
    respondWave,
    loading,
    error,
    refresh: loadWaves,
  };
}
