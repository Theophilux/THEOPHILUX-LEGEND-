import {
  ArrowLeft,
  Clock,
  Film,
  Hash,
  Layers,
  Loader2,
  Play,
  Search as SearchIcon,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AvatarRing } from '../components/AvatarRing';
import { BottomNav } from '../components/BottomNav';
import { CommentsSheet } from '../components/CommentsSheet';
import { MobileShell } from '../components/MobileShell';
import { PostCard } from '../components/PostCard';
import { TitleChip } from '../components/TitleChip';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { useAuth } from '../hooks/useAuth';
import { usePostMusicMap } from '../hooks/useContentMusic';
import {
  cancelFollowRequestRpc,
  followUserRpc,
  getFriendlyFollowError,
  unfollowUser,
} from '../hooks/useFollow';
import { seedProfileStyles } from '../hooks/useProfileStyles';
import { useToast } from '../hooks/useToast';
import { getAllSeedFeedPosts, getSeedPeopleDirectory } from '../lib/seedUsers200';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  FeedPost,
  FollowRelationStatus,
  HashtagItem,
  PersonSummary,
  RingStyle,
} from '../lib/types';

type SearchTab = 'top' | 'accounts' | 'tags';
const PAGE_SIZE = 18;

export function Explore() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  const [tab, setTab] = useState<SearchTab>('top');

  // Idle Explore state
  const [trendingTags, setTrendingTags] = useState<HashtagItem[]>([]);
  const [explorePosts, setExplorePosts] = useState<FeedPost[]>([]);
  const [exploreLoading, setExploreLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const skipRef = useRef(0);

  // Search results state
  const [searching, setSearching] = useState(false);
  const [accountResults, setAccountResults] = useState<PersonSummary[]>([]);
  const [tagResults, setTagResults] = useState<HashtagItem[]>([]);
  const [followStateMap, setFollowStateMap] = useState<Record<string, FollowRelationStatus>>({});
  const [followBusyMap, setFollowBusyMap] = useState<Record<string, boolean>>({});

  // Scrollable post viewer modal
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [activeCommentsPost, setActiveCommentsPost] = useState<FeedPost | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const boostedIdsRef = useRef<Set<string>>(new Set());
  const explorePostIds = useMemo(
    () => (viewerIndex !== null ? explorePosts.map((p) => p.id) : []),
    [explorePosts, viewerIndex]
  );
  const { musicMap, refreshPostMusic, removePostMusicLocal } = usePostMusicMap(explorePostIds);

  const fetchTrendingAndExplore = useCallback(async (skip: number, append: boolean) => {
    if (!isSupabaseConfigured) {
      if (!append) {
        setExplorePosts(getAllSeedFeedPosts().slice(0, 30));
        setTrendingTags([
          { tag: 'KenyaVibes', uses: 142 },
          { tag: '254', uses: 118 },
          { tag: 'CampusLife', uses: 96 },
          { tag: 'Gengetone', uses: 84 },
          { tag: 'NyamaChoma', uses: 67 },
          { tag: 'TechKE', uses: 52 },
        ]);
      }
      setExploreLoading(false);
      setHasMore(false);
      return;
    }

    if (append) setLoadingMore(true);
    else setExploreLoading(true);

    try {
      const [tagsRes, postsRes, boostedRes] = await Promise.all([
        !append
          ? supabase.rpc('trending_hashtags', { lim: 15 })
          : Promise.resolve({ data: null, error: null }),
        supabase.rpc('explore_posts', { lim: PAGE_SIZE, skip }),
        !append
          ? supabase.rpc('boosted_posts', { lim: 20 })
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (!append && !boostedRes.error && Array.isArray(boostedRes.data)) {
        boostedIdsRef.current = new Set(
          (boostedRes.data as Array<{ id: string }>).map((b) => String(b.id))
        );
      }

      if (!append && !tagsRes.error && Array.isArray(tagsRes.data) && tagsRes.data.length > 0) {
        setTrendingTags(
          (tagsRes.data as Array<Record<string, unknown>>).map((r) => ({
            tag: String(r.tag ?? ''),
            uses: Number(r.uses ?? 0),
          }))
        );
      } else if (!append) {
        setTrendingTags([
          { tag: 'KenyaVibes', uses: 142 },
          { tag: '254', uses: 118 },
          { tag: 'CampusLife', uses: 96 },
          { tag: 'Gengetone', uses: 84 },
          { tag: 'NyamaChoma', uses: 67 },
          { tag: 'TechKE', uses: 52 },
        ]);
      }

      if (!postsRes.error && Array.isArray(postsRes.data) && postsRes.data.length > 0) {
        const rows = (postsRes.data as FeedPost[]).map((p) => ({
          ...p,
          is_boosted: p.is_boosted || boostedIdsRef.current.has(p.id),
        }));
        setHasMore(rows.length === PAGE_SIZE);
        skipRef.current = skip + rows.length;
        setExplorePosts((prev) => {
          if (!append) return rows;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...rows.filter((p) => !seen.has(p.id))];
        });
      } else {
        if (!append) {
          setExplorePosts(getAllSeedFeedPosts().slice(0, 30));
        }
        setHasMore(false);
      }
    } catch {
      if (!append) {
        setExplorePosts(getAllSeedFeedPosts().slice(0, 30));
      }
      setHasMore(false);
    } finally {
      setExploreLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    fetchTrendingAndExplore(0, false);
  }, [fetchTrendingAndExplore]);

  // Infinite scroll sentinel
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (query.trim().length > 0 || !hasMore || exploreLoading || loadingMore) return;
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchTrendingAndExplore(skipRef.current, true);
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [exploreLoading, fetchTrendingAndExplore, hasMore, loadingMore, query]);

  // Search accounts & tags when typing
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setAccountResults([]);
      setTagResults([]);
      setSearching(false);
      return;
    }

    if (!isSupabaseConfigured) {
      const cleanLower = trimmed.replace(/^#|^@/, '').toLowerCase();
      setAccountResults(
        getSeedPeopleDirectory()
          .filter(
            (p) =>
              p.username.toLowerCase().includes(cleanLower) ||
              p.display_name.toLowerCase().includes(cleanLower) ||
              (p.county || '').toLowerCase().includes(cleanLower)
          )
          .slice(0, 25)
      );
      setTagResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);

    const timer = window.setTimeout(async () => {
      try {
        const clean = trimmed.replace(/^#|^@/, '').replace(/[%_]/g, '');
        const [accRes, dirRes, tagRes, followsRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url, county, is_verified, ring_style, custom_title')
            .or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`)
            .limit(25),
          supabase.rpc('people_directory'),
          supabase.rpc('search_hashtags', { q: clean }),
          user
            ? supabase.from('follows').select('following_id').eq('follower_id', user.id)
            : Promise.resolve({ data: [] }),
        ]);

        if (cancelled) return;

        const spotlightMap = new Map<string, boolean>();
        if (!dirRes.error && Array.isArray(dirRes.data)) {
          for (const d of dirRes.data as Array<Record<string, unknown>>) {
            const did = String(d.id ?? d.user_id ?? '');
            if (did && d.is_spotlight) spotlightMap.set(did, true);
          }
        }

        const fMap: Record<string, FollowRelationStatus> = {};
        for (const row of (followsRes.data ?? []) as Array<{ following_id: string }>) {
          fMap[String(row.following_id)] = 'following';
        }
        setFollowStateMap((prev) => ({ ...fMap, ...prev }));

        const accounts = ((accRes.data ?? []) as PersonSummary[])
          .filter((p) => p.id !== user?.id)
          .map((p) => ({
            ...p,
            ring_style: (p.ring_style as RingStyle | null) ?? null,
            is_spotlight: spotlightMap.get(p.id) ?? Boolean(p.is_spotlight),
          }));

        // Spotlighted & verified accounts first; fallback to 200-seed local match if DB has no results
        const cleanLower = clean.toLowerCase();
        const finalAccounts =
          accounts.length > 0
            ? accounts
            : getSeedPeopleDirectory()
                .filter(
                  (p) =>
                    p.username.toLowerCase().includes(cleanLower) ||
                    p.display_name.toLowerCase().includes(cleanLower) ||
                    (p.county || '').toLowerCase().includes(cleanLower)
                )
                .slice(0, 25);

        seedProfileStyles(
          finalAccounts.map((a) => ({
            id: a.id,
            ring_style: a.ring_style,
            custom_title: a.custom_title,
          }))
        );

        finalAccounts.sort(
          (a, b) =>
            Number(Boolean(b.is_spotlight)) - Number(Boolean(a.is_spotlight)) ||
            Number(Boolean(b.is_verified)) - Number(Boolean(a.is_verified))
        );
        setAccountResults(finalAccounts);

        const tags = (!tagRes.error && Array.isArray(tagRes.data)
          ? (tagRes.data as Array<Record<string, unknown>>).map((r) => ({
              tag: String(r.tag ?? ''),
              uses: Number(r.uses ?? 0),
            }))
          : []);
        setTagResults(tags);
      } catch {
        if (!cancelled) {
          const cleanLower = trimmed.replace(/^#|^@/, '').toLowerCase();
          setAccountResults(
            getSeedPeopleDirectory()
              .filter(
                (p) =>
                  p.username.toLowerCase().includes(cleanLower) ||
                  p.display_name.toLowerCase().includes(cleanLower) ||
                  (p.county || '').toLowerCase().includes(cleanLower)
              )
              .slice(0, 25)
          );
          setTagResults([]);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, user]);

  // Scroll viewer to tapped post
  useEffect(() => {
    if (viewerIndex === null) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById(`explore-viewer-post-${viewerIndex}`);
      target?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [viewerIndex]);

  const handleToggleFollow = async (targetId: string) => {
    if (!user || !isSupabaseConfigured || followBusyMap[targetId]) return;
    const curr: FollowRelationStatus = followStateMap[targetId] ?? 'none';

    setFollowBusyMap((prev) => ({ ...prev, [targetId]: true }));
    try {
      if (curr === 'requested') {
        setFollowStateMap((prev) => ({ ...prev, [targetId]: 'none' }));
        await cancelFollowRequestRpc(targetId);
      } else if (curr === 'following') {
        setFollowStateMap((prev) => ({ ...prev, [targetId]: 'none' }));
        await unfollowUser(user.id, targetId);
      } else {
        setFollowStateMap((prev) => ({ ...prev, [targetId]: 'following' }));
        const nextStatus = await followUserRpc(targetId);
        setFollowStateMap((prev) => ({ ...prev, [targetId]: nextStatus }));
      }
    } catch (err) {
      setFollowStateMap((prev) => ({ ...prev, [targetId]: curr }));
      showToast(getFriendlyFollowError(err), 'error');
    } finally {
      setFollowBusyMap((prev) => ({ ...prev, [targetId]: false }));
    }
  };

  const handleToggleLike = async (postId: string) => {
    const target = explorePosts.find((p) => p.id === postId);
    if (!target || !user || !isSupabaseConfigured) return;
    const nextLiked = !target.liked_by_me;
    const delta = nextLiked ? 1 : -1;

    setExplorePosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, liked_by_me: nextLiked, likes_count: Math.max(0, p.likes_count + delta) }
          : p
      )
    );

    try {
      if (nextLiked) {
        await supabase.from('post_likes').insert({ post_id: postId, user_id: user.id });
      } else {
        await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id);
      }
    } catch {
      setExplorePosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, liked_by_me: target.liked_by_me, likes_count: target.likes_count }
            : p
        )
      );
    }
  };

  const handleToggleSave = async (postId: string) => {
    const target = explorePosts.find((p) => p.id === postId);
    if (!target || !user || !isSupabaseConfigured) return;
    const nextSaved = !target.saved_by_me;

    setExplorePosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, saved_by_me: nextSaved } : p))
    );

    try {
      if (nextSaved) {
        await supabase.from('saved_posts').insert({ user_id: user.id, post_id: postId });
        showToast('Saved to bookmarks 🔖', 'success');
      } else {
        await supabase
          .from('saved_posts')
          .delete()
          .eq('user_id', user.id)
          .eq('post_id', postId);
        showToast('Removed from saved', 'info');
      }
    } catch {
      setExplorePosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, saved_by_me: target.saved_by_me } : p))
      );
    }
  };

  const isTyping = query.trim().length > 0;

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        {/* Top Search Header */}
        <header className="sticky top-0 z-30 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-4 pt-3 pb-0 backdrop-blur-md">
          <div className="flex items-center gap-2 pb-2.5">
            <div className="relative flex flex-1 items-center rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3">
              <SearchIcon size={16} className="text-[#76768C] shrink-0" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search people, #tags, or vibes..."
                aria-label="Search Explore"
                className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate('/reels')}
              aria-label="Open Reels"
              title="Watch Reels"
              className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-[#EC4899] hover:border-[#EC4899]/50 cursor-pointer"
            >
              <Film size={19} />
            </button>
          </div>

          {/* Search Tabs */}
          <div role="tablist" className="grid grid-cols-3">
            {(
              [
                { id: 'top', label: 'Top' },
                { id: 'accounts', label: 'Accounts' },
                { id: 'tags', label: 'Tags' },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`relative flex min-h-[42px] items-center justify-center text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'text-[#111118] dark:text-white'
                      : 'text-[#76768C] dark:text-[#9898B0]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="absolute bottom-0 left-5 right-5 h-[2.5px] rounded-full bg-brand-gradient" />
                  )}
                </button>
              );
            })}
          </div>
        </header>

        <main className="flex-1">
          {isTyping ? (
            <div className="p-4 space-y-4">
              {searching ? (
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-14 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8" />
                  ))}
                </div>
              ) : (
                <>
                  {/* Accounts Section */}
                  {(tab === 'top' || tab === 'accounts') && (
                    <section className="space-y-2">
                      {tab === 'top' && accountResults.length > 0 && (
                        <h2 className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                          Accounts
                        </h2>
                      )}
                      {accountResults.length === 0 ? (
                        tab === 'accounts' && (
                          <p className="py-10 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
                            No accounts found for &ldquo;{query.trim()}&rdquo;
                          </p>
                        )
                      ) : (
                        <div className="space-y-2">
                          {(tab === 'top' ? accountResults.slice(0, 5) : accountResults).map(
                            (person) => {
                              const status: FollowRelationStatus =
                                followStateMap[person.id] ?? 'none';
                              return (
                                <div
                                  key={person.id}
                                  className="flex items-center justify-between gap-3 rounded-2xl border border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] p-2.5"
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
                                      <p className="flex items-center gap-1 text-sm font-bold truncate">
                                        <span className="truncate">@{person.username}</span>
                                        {person.is_verified && <VerifiedBadge size={13} />}
                                        {person.is_spotlight && (
                                          <span className="ml-1 inline-flex shrink-0 items-center rounded-full bg-[#F59E0B]/18 px-2 py-0.5 text-[10px] font-extrabold text-[#D97706] dark:text-[#FBBF24]">
                                            🌟 Spotlight
                                          </span>
                                        )}
                                      </p>
                                      {person.custom_title && (
                                        <TitleChip title={person.custom_title} />
                                      )}
                                      <p className="text-xs text-[#76768C] dark:text-[#9898B0] truncate">
                                        {person.display_name}
                                        {person.county ? ` · ${person.county}` : ''}
                                      </p>
                                    </div>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={followBusyMap[person.id]}
                                    onClick={() => handleToggleFollow(person.id)}
                                    className={`flex min-h-[36px] shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-bold cursor-pointer ${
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
                            }
                          )}
                        </div>
                      )}
                    </section>
                  )}

                  {/* Tags Section */}
                  {(tab === 'top' || tab === 'tags') && (
                    <section className="space-y-2">
                      {tab === 'top' && tagResults.length > 0 && (
                        <h2 className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                          Tags
                        </h2>
                      )}
                      {tagResults.length === 0 ? (
                        tab === 'tags' && (
                          <p className="py-10 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
                            No hashtags matching &ldquo;{query.trim()}&rdquo;
                          </p>
                        )
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {tagResults.map((t) => (
                            <button
                              key={t.tag}
                              type="button"
                              onClick={() => navigate(`/hashtag/${encodeURIComponent(t.tag)}`)}
                              className="flex min-h-[40px] items-center gap-2 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 py-2 text-xs font-bold hover:border-[#EC4899]/50 cursor-pointer"
                            >
                              <Hash size={14} className="text-[#EC4899]" />
                              <span>{t.tag}</span>
                              <span className="text-[11px] font-medium text-[#76768C] dark:text-[#9898B0] tabular-nums">
                                {t.uses} {t.uses === 1 ? 'post' : 'posts'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {tab === 'top' && accountResults.length === 0 && tagResults.length === 0 && (
                    <p className="py-12 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
                      Nothing matched &ldquo;{query.trim()}&rdquo;. Try another keyword!
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3 pt-3">
              {/* Trending Hashtags + People Directory shortcut */}
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 pb-1">
                <button
                  type="button"
                  onClick={() => navigate('/people')}
                  className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3.5 text-xs font-extrabold text-[#D97706] dark:text-[#FBBF24] hover:border-[#F59E0B] cursor-pointer"
                >
                  <span>🌟 People</span>
                </button>
                {trendingTags.map((t) => (
                  <button
                    key={t.tag}
                    type="button"
                    onClick={() => navigate(`/hashtag/${encodeURIComponent(t.tag)}`)}
                    className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 text-xs font-bold hover:border-[#EC4899]/60 cursor-pointer"
                  >
                    <span className="text-[#EC4899]">#</span>
                    <span>{t.tag}</span>
                    <span className="text-[10.5px] font-medium text-[#76768C] dark:text-[#9898B0] tabular-nums">
                      {t.uses}
                    </span>
                  </button>
                ))}
              </div>

              {/* Explore Grid */}
              {exploreLoading ? (
                <div className="grid grid-cols-3 gap-0.5">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-square animate-pulse bg-black/8 dark:bg-white/8"
                    />
                  ))}
                </div>
              ) : explorePosts.length === 0 ? (
                <div className="m-5 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-2">
                  <p className="font-display text-base font-bold">Explore is warming up 🔥</p>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                    Share posts with #hashtags to see trending moments here.
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-0.5">
                    {explorePosts.map((post, idx) => {
                      const isMulti = Array.isArray(post.media) && post.media.length > 1;
                      const isVid =
                        post.is_reel ||
                        (Array.isArray(post.media) && post.media[0]?.kind === 'video') ||
                        post.media_url.includes('video');

                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => setViewerIndex(idx)}
                          className="group relative aspect-square overflow-hidden bg-black/10 dark:bg-white/5 cursor-pointer"
                        >
                          <img
                            src={post.media_url}
                            alt={post.caption || `Post by @${post.username}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          {post.is_boosted && (
                            <span className="absolute left-1.5 top-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[9.5px] font-extrabold text-white backdrop-blur-sm">
                              🚀 Boosted
                            </span>
                          )}
                          {(isMulti || isVid) && (
                            <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                              {isVid ? (
                                <Play size={12} className="fill-white ml-0.5" />
                              ) : (
                                <Layers size={12} />
                              )}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div ref={sentinelRef} className="py-5 flex items-center justify-center">
                    {loadingMore && <Loader2 className="h-5 w-5 animate-spin text-[#EC4899]" />}
                  </div>
                </>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Scrollable Post Viewer Modal */}
      {viewerIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Explore posts"
          className="fixed inset-0 z-40 flex flex-col bg-[#F6F6FA] dark:bg-[#0B0B12]"
        >
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-black/6 dark:border-white/8 px-4">
            <button
              type="button"
              onClick={() => setViewerIndex(null)}
              aria-label="Close viewer"
              className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h2 className="font-display text-base font-bold">Explore</h2>
            <div className="w-11" aria-hidden="true" />
          </header>

          <div ref={viewerRef} className="flex-1 overflow-y-auto pb-10">
            {explorePosts.map((post, idx) => (
              <div key={post.id} id={`explore-viewer-post-${idx}`}>
                <PostCard
                  post={post}
                  musicAttachment={musicMap[post.id] ?? null}
                  onMusicUpdated={refreshPostMusic}
                  onMusicRemoved={removePostMusicLocal}
                  onToggleLike={handleToggleLike}
                  onToggleSave={handleToggleSave}
                  onOpenComments={setActiveCommentsPost}
                  onPostUpdated={(id, patch) =>
                    setExplorePosts((prev) =>
                      prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
                    )
                  }
                  onDeletePost={(id) =>
                    setExplorePosts((prev) => prev.filter((p) => p.id !== id))
                  }
                  onUserBlocked={(blockedId) =>
                    setExplorePosts((prev) => prev.filter((p) => p.user_id !== blockedId))
                  }
                  onNotInterested={(id) =>
                    setExplorePosts((prev) => prev.filter((p) => p.id !== id))
                  }
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence>
        {activeCommentsPost && (
          <CommentsSheet
            post={activeCommentsPost}
            onClose={() => setActiveCommentsPost(null)}
            onCommentCountChange={(postId, delta) =>
              setExplorePosts((prev) =>
                prev.map((p) =>
                  p.id === postId
                    ? { ...p, comments_count: Math.max(0, p.comments_count + delta) }
                    : p
                )
              )
            }
          />
        )}
      </AnimatePresence>

      <BottomNav />
    </MobileShell>
  );
}
