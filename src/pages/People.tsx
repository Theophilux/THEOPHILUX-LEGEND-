import { ArrowLeft, Clock, RefreshCw, Search, Sparkles, UserCheck, UserPlus, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AvatarRing } from '../components/AvatarRing';
import { BottomNav } from '../components/BottomNav';
import { GemsChip } from '../components/GemsChip';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { TitleChip } from '../components/TitleChip';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { useAuth } from '../hooks/useAuth';
import {
  cancelFollowRequestRpc,
  followUserRpc,
  getFriendlyFollowError,
  unfollowUser,
} from '../hooks/useFollow';
import { seedProfileStyles } from '../hooks/useProfileStyles';
import { useToast } from '../hooks/useToast';
import { getSeedPeopleDirectory } from '../lib/seedUsers200';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FollowRelationStatus, PeopleDirectoryItem, RingStyle } from '../lib/types';

function normalizeRingStyle(val: unknown): RingStyle | null {
  if (val === 'gold' || val === 'fire' || val === 'neon' || val === 'rainbow') {
    return val;
  }
  return null;
}

export function People() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { showToast } = useToast();

  const [people, setPeople] = useState<PeopleDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [followStateMap, setFollowStateMap] = useState<Record<string, FollowRelationStatus>>({});
  const [followBusyMap, setFollowBusyMap] = useState<Record<string, boolean>>({});

  const loadPeople = useCallback(async () => {
    if (!isSupabaseConfigured) {
      const seed = getSeedPeopleDirectory();
      seedProfileStyles(
        seed.map((p) => ({
          id: p.id,
          ring_style: p.ring_style,
          custom_title: p.custom_title,
        }))
      );
      setPeople(seed);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [dirRes, followsRes] = await Promise.all([
        supabase.rpc('people_directory'),
        userId
          ? supabase.from('follows').select('following_id').eq('follower_id', userId)
          : Promise.resolve({ data: [] }),
      ]);

      let rows: Array<Record<string, unknown>> = [];
      if (!dirRes.error && Array.isArray(dirRes.data)) {
        rows = dirRes.data as Array<Record<string, unknown>>;
      } else {
        // Fallback if RPC signature uses pagination or direct profiles
        const retry = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, county, xp, is_verified, ring_style, custom_title')
          .order('xp', { ascending: false })
          .limit(250);
        if (retry.error) throw retry.error;
        rows = (retry.data ?? []) as Array<Record<string, unknown>>;
      }

      const fState: Record<string, FollowRelationStatus> = {};
      for (const f of (followsRes.data ?? []) as Array<{ following_id: string }>) {
        fState[String(f.following_id)] = 'following';
      }

      const mapped: PeopleDirectoryItem[] = rows
        .map((r) => {
          const id = String(r.id ?? r.user_id ?? '');
          if (!id) return null;
          const iFollow = Boolean(r.i_follow) || fState[id] === 'following';
          if (iFollow) fState[id] = 'following';
          return {
            id,
            username: String(r.username ?? 'member'),
            display_name: String(r.display_name ?? r.username ?? 'Member'),
            avatar_url: r.avatar_url ? String(r.avatar_url) : null,
            county: r.county ? String(r.county) : null,
            xp: r.xp !== undefined ? Number(r.xp) : undefined,
            is_verified: Boolean(r.is_verified),
            i_follow: iFollow,
            ring_style: normalizeRingStyle(r.ring_style),
            custom_title: r.custom_title ? String(r.custom_title) : null,
            is_spotlight: Boolean(r.is_spotlight),
          } as PeopleDirectoryItem;
        })
        .filter((p): p is PeopleDirectoryItem => Boolean(p && p.id !== userId));

      const finalPeople = mapped.length > 0 ? mapped : getSeedPeopleDirectory();

      seedProfileStyles(
        finalPeople.map((p) => ({
          id: p.id,
          ring_style: p.ring_style,
          custom_title: p.custom_title,
        }))
      );

      setFollowStateMap(fState);
      setPeople(finalPeople);
    } catch {
      const seed = getSeedPeopleDirectory();
      setPeople(seed);
      setError(null);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadPeople();
  }, [loadPeople]);

  const filteredPeople = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        p.display_name.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        (p.county || '').toLowerCase().includes(q) ||
        (p.custom_title || '').toLowerCase().includes(q)
    );
  }, [people, query]);

  const handleToggleFollow = async (targetId: string) => {
    if (!user || !isSupabaseConfigured || followBusyMap[targetId]) return;
    const currentStatus: FollowRelationStatus = followStateMap[targetId] ?? 'none';

    setFollowBusyMap((prev) => ({ ...prev, [targetId]: true }));
    try {
      if (currentStatus === 'requested') {
        setFollowStateMap((prev) => ({ ...prev, [targetId]: 'none' }));
        await cancelFollowRequestRpc(targetId);
      } else if (currentStatus === 'following') {
        setFollowStateMap((prev) => ({ ...prev, [targetId]: 'none' }));
        await unfollowUser(user.id, targetId);
      } else {
        setFollowStateMap((prev) => ({ ...prev, [targetId]: 'following' }));
        const nextStatus = await followUserRpc(targetId);
        setFollowStateMap((prev) => ({ ...prev, [targetId]: nextStatus }));
      }
    } catch (err) {
      setFollowStateMap((prev) => ({ ...prev, [targetId]: currentStatus }));
      showToast(getFriendlyFollowError(err), 'error');
    } finally {
      setFollowBusyMap((prev) => ({ ...prev, [targetId]: false }));
    }
  };

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-4 pt-3 pb-3 backdrop-blur-md space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="font-display text-lg font-extrabold tracking-tight truncate">
                People 🌟
              </h1>
            </div>

            <GemsChip />
          </div>

          <div className="flex items-center rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 focus-within:border-[#EC4899]">
            <Search size={16} className="text-[#76768C] shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people by name, @username, county…"
              aria-label="Search people"
              className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 space-y-2.5">
          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-20 animate-pulse rounded-2xl bg-black/8 dark:bg-white/10"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={loadPeople}>
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw size={14} />
                  <span>Try again</span>
                </span>
              </GradientButton>
            </div>
          ) : filteredPeople.length === 0 ? (
            <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center">
              <p className="text-sm font-semibold text-[#76768C] dark:text-[#9898B0]">
                {query.trim()
                  ? `No one matched "${query.trim()}".`
                  : 'No members to show right now.'}
              </p>
            </div>
          ) : (
            filteredPeople.map((person) => {
              const status: FollowRelationStatus = followStateMap[person.id] ?? 'none';
              return (
                <div
                  key={person.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                    person.is_spotlight
                      ? 'border-[#F59E0B]/45 bg-gradient-to-r from-[#F59E0B]/8 via-white to-[#EC4899]/8 dark:from-[#F59E0B]/12 dark:via-[#15151F] dark:to-[#EC4899]/10'
                      : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/profile/${person.id}`)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                  >
                    <AvatarRing
                      src={person.avatar_url}
                      name={person.display_name || person.username}
                      size="md"
                      ringStyle={person.ring_style}
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="truncate font-display text-sm font-bold text-[#111118] dark:text-white">
                          {person.display_name}
                        </span>
                        {person.is_verified && <VerifiedBadge size={13} />}
                        {person.is_spotlight && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#F59E0B]/18 px-2 py-0.5 text-[10px] font-extrabold text-[#D97706] dark:text-[#FBBF24]">
                            <Sparkles size={10} />
                            <span>🌟 Spotlight</span>
                          </span>
                        )}
                      </div>

                      {person.custom_title && <TitleChip title={person.custom_title} />}

                      <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                        @{person.username}
                        {person.county ? ` · ${person.county}` : ''}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={followBusyMap[person.id]}
                    onClick={() => handleToggleFollow(person.id)}
                    className={`flex min-h-[38px] shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-bold cursor-pointer ${
                      status === 'following' || status === 'requested'
                        ? 'border border-black/12 dark:border-white/15 bg-transparent'
                        : 'bg-brand-gradient text-white shadow-sm'
                    }`}
                  >
                    {status === 'requested' ? (
                      <>
                        <Clock size={13} />
                        <span>Requested</span>
                      </>
                    ) : status === 'following' ? (
                      <>
                        <UserCheck size={13} />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus size={13} />
                        <span>Follow</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </main>
      </div>
      <BottomNav />
    </MobileShell>
  );
}
