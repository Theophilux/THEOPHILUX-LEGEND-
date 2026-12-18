import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  History,
  Home,
  MessageSquarePlus,
  RefreshCw,
  Share2,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { CaptionAdminPanel } from '../../components/caption-this/CaptionAdminPanel';
import { CaptionLeaderboards } from '../../components/caption-this/CaptionLeaderboards';
import { CaptionShareModal } from '../../components/caption-this/CaptionShareModal';
import { CaptionSubmitAndVote } from '../../components/caption-this/CaptionSubmitAndVote';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import type { ShareCardPayload } from '../../lib/captionShareCard';
import {
  CAPTION_MODE_LABELS,
  fetchCaptionChallenges,
  fetchCaptionChallengeDetail,
  fetchCaptionLeaderboards,
  fetchCaptionPermissions,
  formatCountdown,
  getChallengeLifecyclePhase,
  isMigrationMissingError,
  mapCaptionError,
} from '../../lib/captionThis';
import type {
  CaptionChallenge,
  CaptionChallengeDetail,
  CaptionLeaderboardsBundle,
  CaptionMode,
  CaptionPermissions,
} from '../../lib/captionTypes';
import { isSupabaseConfigured } from '../../lib/supabase';

type PageTab = 'play' | 'leaderboard' | 'history' | 'admin';
type LifecycleFilter = 'current' | 'upcoming' | 'completed';

export function CaptionThis() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedChallengeId = searchParams.get('challenge');
  const requestedTab = searchParams.get('tab');
  const { user, profile, isOwner } = useAuth();
  const { showToast } = useToast();

  const initialTab: PageTab =
    requestedTab === 'admin' || requestedTab === 'leaderboard' || requestedTab === 'history'
      ? requestedTab
      : 'play';

  const [tab, setTab] = useState<PageTab>(initialTab);
  const [modeFilter, setModeFilter] = useState<'all' | CaptionMode>('all');
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>('current');

  useEffect(() => {
    if (
      requestedTab === 'admin' ||
      requestedTab === 'leaderboard' ||
      requestedTab === 'history' ||
      requestedTab === 'play'
    ) {
      setTab(requestedTab);
    }
  }, [requestedTab]);

  const [permissions, setPermissions] = useState<CaptionPermissions>({
    is_founder: false,
    is_global_admin: false,
    is_community_admin: false,
    manageable_communities: [],
  });
  const [challenges, setChallenges] = useState<CaptionChallenge[]>([]);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(
    requestedChallengeId
  );
  const [detail, setDetail] = useState<CaptionChallengeDetail | null>(null);
  const [leaderboards, setLeaderboards] = useState<CaptionLeaderboardsBundle | null>(null);

  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<{
    payload: ShareCardPayload;
    challengeId: string;
    isPrivateScope: boolean;
  } | null>(null);

  const hasAdminAccess =
    isOwner || permissions.is_founder || permissions.is_global_admin || permissions.is_community_admin;

  const loadAll = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setMigrationMissing(false);

    try {
      const [permRes, listRes, lbRes] = await Promise.all([
        fetchCaptionPermissions(),
        fetchCaptionChallenges(),
        fetchCaptionLeaderboards(),
      ]);

      setPermissions(permRes);
      setChallenges(listRes);
      setLeaderboards(lbRes);

      // Select requested challenge, or today's active daily challenge, or first current challenge
      setSelectedChallengeId((prev) => {
        if (requestedChallengeId && listRes.some((c) => c.id === requestedChallengeId)) {
          return requestedChallengeId;
        }
        if (prev && listRes.some((c) => c.id === prev)) {
          return prev;
        }
        const activeDaily = listRes.find((c) => {
          const p = getChallengeLifecyclePhase(c);
          return c.mode === 'daily' && (p === 'submissions_open' || p === 'voting_open');
        });
        if (activeDaily) return activeDaily.id;

        const firstCurrent = listRes.find((c) => {
          const p = getChallengeLifecyclePhase(c);
          return p === 'submissions_open' || p === 'voting_open';
        });
        return firstCurrent?.id ?? listRes[0]?.id ?? null;
      });
    } catch (err) {
      if (isMigrationMissingError(err)) {
        setMigrationMissing(true);
      } else {
        setError(mapCaptionError(err));
      }
    } finally {
      setLoading(false);
    }
  }, [requestedChallengeId, user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadSelectedDetail = useCallback(async (cid: string | null) => {
    if (!cid || !isSupabaseConfigured || migrationMissing) {
      setDetail(null);
      return;
    }
    setDetailLoading(true);
    try {
      const data = await fetchCaptionChallengeDetail(cid);
      setDetail(data);
    } catch (err) {
      if (!isMigrationMissingError(err)) {
        showToast(mapCaptionError(err), 'error');
      }
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, [migrationMissing, showToast]);

  useEffect(() => {
    loadSelectedDetail(selectedChallengeId);
  }, [loadSelectedDetail, selectedChallengeId]);

  const refreshLeaderboards = useCallback(async () => {
    if (!isSupabaseConfigured || migrationMissing) return;
    setBoardsLoading(true);
    try {
      const data = await fetchCaptionLeaderboards();
      setLeaderboards(data);
    } catch {
      // Ignore silent refresh failures
    } finally {
      setBoardsLoading(false);
    }
  }, [migrationMissing]);

  const handleRefreshAfterAction = async () => {
    await Promise.all([
      loadAll(),
      loadSelectedDetail(selectedChallengeId),
      refreshLeaderboards(),
    ]);
  };

  const filteredChallenges = useMemo(() => {
    const nowMs = Date.now();
    return challenges.filter((c) => {
      if (modeFilter !== 'all' && c.mode !== modeFilter) return false;
      const phase = getChallengeLifecyclePhase(c, nowMs);

      if (lifecycleFilter === 'current') {
        return phase === 'submissions_open' || phase === 'voting_open' || phase === 'paused';
      }
      if (lifecycleFilter === 'upcoming') {
        return phase === 'upcoming' || phase === 'draft';
      }
      return phase === 'completed' || phase === 'voting_ended';
    });
  }, [challenges, lifecycleFilter, modeFilter]);

  const completedChallenges = useMemo(
    () =>
      challenges.filter((c) => {
        const phase = getChallengeLifecyclePhase(c);
        return phase === 'completed' || phase === 'voting_ended';
      }),
    [challenges]
  );

  const pastWinners = useMemo(
    () => completedChallenges.filter((c) => Boolean(c.winner)),
    [completedChallenges]
  );

  const selectChallenge = (id: string) => {
    setSelectedChallengeId(id);
    setTab('play');
    setSearchParams({ challenge: id }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-dvh w-full bg-[#061024] text-white">
      {/* Top 3-Zone Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#061024]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/challenges?tab=games')}
              aria-label="Back to Games"
              className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
            >
              <ArrowLeft size={20} />
            </button>
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap truncate">
              CAPTION THIS!
            </span>
          </div>

          <nav
            role="tablist"
            aria-label="Caption This sections"
            className="hidden md:flex items-center gap-2"
          >
            {(
              [
                { id: 'play', label: 'Competitions' },
                { id: 'leaderboard', label: 'Leaderboard' },
                { id: 'history', label: 'Past Winners' },
                ...(hasAdminAccess ? [{ id: 'admin' as const, label: 'Admin' }] : []),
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
                  className={`min-h-[40px] rounded-lg px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#F59E0B] text-[#061024]'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="font-display text-xs sm:text-sm font-bold text-[#FBBF24] tabular-nums whitespace-nowrap">
              {leaderboards?.my_points ?? 0} pts
            </span>
            <button
              type="button"
              onClick={() => navigate('/home')}
              aria-label="Go to App Home"
              className="flex h-11 w-11 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <Home size={17} />
            </button>
            <button
              type="button"
              onClick={handleRefreshAfterAction}
              aria-label="Refresh competitions"
              className="flex h-11 w-11 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </div>

        {/* Mobile Tab Row */}
        <div className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-white/8 px-3 py-2 no-scrollbar">
          {(
            [
              { id: 'play', label: 'Play' },
              { id: 'leaderboard', label: 'Leaderboard' },
              { id: 'history', label: 'Winners' },
              ...(hasAdminAccess ? [{ id: 'admin' as const, label: 'Admin' }] : []),
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[40px] flex-1 rounded-lg px-3 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#F59E0B] text-[#061024]'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {!isSupabaseConfigured ? (
          <div className="rounded-3xl border border-amber-400/35 bg-[#0D1B38] p-8 text-center space-y-3">
            <h2 className="font-display text-xl font-bold text-[#FBBF24]">
              Connect Supabase to Play
            </h2>
            <p className="mx-auto max-w-md text-sm text-slate-300">
              Configure your Supabase URL and public anon key in environment secrets so members can
              submit captions, vote, and earn points.
            </p>
          </div>
        ) : migrationMissing ? (
          <div className="rounded-3xl border border-[#FBBF24]/40 bg-[#0D1B38] p-6 sm:p-8 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F59E0B] text-[#061024]">
                <Shield size={22} />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-extrabold text-white">
                  Database Migration Needed
                </h2>
                <p className="text-sm leading-relaxed text-slate-200">
                  Run the SQL migration file{' '}
                  <code className="rounded bg-[#061024] px-2 py-0.5 font-mono text-xs text-[#FBBF24]">
                    supabase/migrations/20261215_caption_this.sql
                  </code>{' '}
                  in your Supabase SQL Editor to enable tables, Row Level Security, points, badges,
                  and competitions.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadAll}
              className="min-h-[46px] rounded-xl bg-[#F59E0B] px-5 text-sm font-bold text-[#061024] hover:bg-[#FBBF24] cursor-pointer"
            >
              Check Connection Again
            </button>
          </div>
        ) : loading ? (
          <div className="space-y-5 animate-pulse">
            <div className="h-32 rounded-3xl bg-[#0D1B38]" />
            <div className="h-96 rounded-3xl bg-[#0D1B38]" />
          </div>
        ) : error ? (
          <div className="rounded-3xl border border-rose-500/35 bg-[#0D1B38] p-8 text-center space-y-4">
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={loadAll}
              className="min-h-[44px] rounded-xl bg-[#F59E0B] px-5 text-sm font-bold text-[#061024] hover:bg-[#FBBF24] cursor-pointer"
            >
              Try Again
            </button>
          </div>
        ) : tab === 'play' ? (
          <div className="space-y-6">
            {/* Game Introduction Banner */}
            <section className="rounded-3xl border border-[#FBBF24]/25 bg-gradient-to-r from-[#0D1B38] via-[#13264D] to-[#0D1B38] p-5 sm:p-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <p className="text-xs font-bold text-[#FBBF24]">
                    THEOPHILUX CONNECT · SOCIAL COMEDY ARENA
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white text-balance">
                    Write the funniest caption. Win the crowd vote.
                  </h1>
                  <p className="text-sm leading-relaxed text-slate-200">
                    Submit one punchline before the deadline, vote on your favorites once voting
                    opens, and climb the ranks with +5 pts per entry, +2 pts per vote, and up to
                    +30 bonus points for 1st place.
                  </p>
                </div>

                {hasAdminAccess && (
                  <button
                    type="button"
                    onClick={() => setTab('admin')}
                    className="flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-5 text-sm font-bold text-[#061024] hover:bg-[#FBBF24] cursor-pointer"
                  >
                    <Shield size={16} />
                    <span>Open Admin Studio</span>
                  </button>
                )}
              </div>
            </section>

            {/* Today's / Selected Challenge Play Area */}
            {detailLoading ? (
              <div className="h-96 animate-pulse rounded-3xl bg-[#0D1B38]" />
            ) : detail ? (
              <CaptionSubmitAndVote
                detail={detail}
                currentUserId={user?.id}
                currentDisplayName={profile?.display_name || user?.user_metadata?.display_name}
                onRefresh={handleRefreshAfterAction}
                onOpenShare={(payload) =>
                  setSharePayload({
                    payload,
                    challengeId: detail.challenge.id,
                    isPrivateScope:
                      detail.challenge.mode === 'friends' ||
                      detail.challenge.mode === 'community',
                  })
                }
              />
            ) : (
              <div className="rounded-3xl border border-white/10 bg-[#0D1B38] p-8 text-center space-y-3">
                <MessageSquarePlus size={28} className="mx-auto text-[#FBBF24]" />
                <h2 className="font-display text-lg font-bold text-white">
                  No active competitions yet
                </h2>
                <p className="mx-auto max-w-md text-sm text-slate-300">
                  {hasAdminAccess
                    ? 'Launch the first Daily, Weekly, Friends, Community, or Special challenge from the Admin Studio.'
                    : 'An administrator will publish today’s funny picture challenge soon. Check back shortly!'}
                </p>
                {hasAdminAccess && (
                  <button
                    type="button"
                    onClick={() => setTab('admin')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#F59E0B] px-5 text-sm font-bold text-[#061024] hover:bg-[#FBBF24] cursor-pointer"
                  >
                    Create First Competition
                  </button>
                )}
              </div>
            )}

            {/* Browse All Modes & Lifecycles */}
            {challenges.length > 0 && (
              <section className="space-y-4 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-white">
                    Explore Competitions
                  </h2>

                  <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-[#09142B] p-1">
                    {(
                      [
                        { id: 'current', label: 'Current' },
                        { id: 'upcoming', label: 'Upcoming' },
                        { id: 'completed', label: 'Completed' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setLifecycleFilter(item.id)}
                        className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold cursor-pointer ${
                          lifecycleFilter === item.id
                            ? 'bg-[#F59E0B] text-[#061024]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mode Filter Tabs */}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Modes' },
                      { id: 'daily', label: 'Daily' },
                      { id: 'weekly', label: 'Weekly' },
                      { id: 'friends', label: 'Friends' },
                      { id: 'community', label: 'Community' },
                      { id: 'special', label: 'Special Admin' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setModeFilter(m.id)}
                      className={`min-h-[40px] rounded-xl border px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        modeFilter === m.id
                          ? 'border-[#FBBF24] bg-[#FBBF24]/15 text-[#FBBF24]'
                          : 'border-white/10 bg-[#0D1B38] text-slate-300 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {filteredChallenges.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-[#0D1B38] p-6 text-center text-sm text-slate-300">
                    No competitions match that mode and status filter right now.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredChallenges.map((ch) => {
                      const phase = getChallengeLifecyclePhase(ch);
                      const isSelected = ch.id === selectedChallengeId;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => selectChallenge(ch.id)}
                          className={`flex flex-col overflow-hidden rounded-2xl border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#FBBF24] bg-[#13264D]'
                              : 'border-white/10 bg-[#0D1B38] hover:border-[#FBBF24]/45'
                          }`}
                        >
                          <div className="aspect-[16/9] w-full overflow-hidden bg-[#061024]">
                            <img
                              src={ch.image_url}
                              alt={ch.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </div>

                          <div className="flex flex-1 flex-col justify-between p-4 space-y-2.5">
                            <div className="space-y-1">
                              <p className="text-xs font-semibold text-[#FBBF24]">
                                {CAPTION_MODE_LABELS[ch.mode]}
                                {ch.community_name ? ` · ${ch.community_name}` : ''}
                              </p>
                              <h3 className="font-display text-base font-bold text-white line-clamp-2">
                                {ch.title}
                              </h3>
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-2.5 text-xs text-slate-300 tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                {phase === 'completed' ? (
                                  <>
                                    <CheckCircle2 size={13} className="text-[#FBBF24]" />
                                    <span>Completed</span>
                                  </>
                                ) : phase === 'submissions_open' ? (
                                  <>
                                    <Clock size={13} className="text-[#FBBF24]" />
                                    <span>{formatCountdown(ch.submission_deadline)}</span>
                                  </>
                                ) : phase === 'voting_open' ? (
                                  <>
                                    <Sparkles size={13} className="text-[#FBBF24]" />
                                    <span>Vote · {formatCountdown(ch.voting_deadline)}</span>
                                  </>
                                ) : (
                                  <>
                                    <Calendar size={13} />
                                    <span>{phase.replace('_', ' ')}</span>
                                  </>
                                )}
                              </span>

                              <span>
                                {ch.submissions_count ?? 0} entries · {ch.votes_count ?? 0} votes
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        ) : tab === 'leaderboard' ? (
          <CaptionLeaderboards
            data={leaderboards}
            loading={boardsLoading}
            currentUserId={user?.id}
          />
        ) : tab === 'history' ? (
          <div className="space-y-8">
            {/* Past Winners Hall of Fame */}
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <Crown size={20} className="text-[#FBBF24]" />
                <h2 className="font-display text-xl font-extrabold text-white">Past Winners</h2>
              </div>

              {pastWinners.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0D1B38] p-8 text-center text-sm text-slate-300">
                  Completed competition winners will appear here as soon as voting closes!
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {pastWinners.map((ch) => (
                    <article
                      key={ch.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-[#FBBF24]/30 bg-[#0D1B38]"
                    >
                      <div className="aspect-[16/9] w-full overflow-hidden bg-[#061024]">
                        <img
                          src={ch.image_url}
                          alt={ch.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold text-[#FBBF24]">
                            {CAPTION_MODE_LABELS[ch.mode]} · {ch.title}
                          </p>
                          <p className="font-display text-base font-bold text-white leading-snug">
                            &ldquo;{ch.winner!.caption_text}&rdquo;
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar
                              src={ch.winner!.avatar_url}
                              name={ch.winner!.display_name}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-white">
                                {ch.winner!.display_name}
                              </p>
                              <p className="text-[11px] text-[#FBBF24] tabular-nums">
                                {ch.winner!.votes_count} votes
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setSharePayload({
                                  payload: {
                                    gameName: 'CAPTION THIS!',
                                    challengeTitle: ch.title,
                                    imageUrl: ch.image_url,
                                    captionText: ch.winner!.caption_text,
                                    displayName: ch.winner!.display_name,
                                    rank: 1,
                                    votesCount: ch.winner!.votes_count,
                                  },
                                  challengeId: ch.id,
                                  isPrivateScope:
                                    ch.mode === 'friends' || ch.mode === 'community',
                                })
                              }
                              aria-label="Share winner"
                              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 text-[#FBBF24] hover:bg-white/5 cursor-pointer"
                            >
                              <Share2 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => selectChallenge(ch.id)}
                              className="min-h-[40px] rounded-xl bg-[#F59E0B] px-3 text-xs font-bold text-[#061024] hover:bg-[#FBBF24] cursor-pointer"
                            >
                              Results
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Full Competition History */}
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <History size={20} className="text-[#FBBF24]" />
                <h2 className="font-display text-xl font-extrabold text-white">
                  Competition History
                </h2>
              </div>

              {completedChallenges.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0D1B38] p-8 text-center text-sm text-slate-300">
                  No past competitions recorded yet.
                </div>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-[#0D1B38] divide-y divide-white/8">
                  {completedChallenges.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={ch.image_url}
                          alt={ch.title}
                          referrerPolicy="no-referrer"
                          className="h-14 w-16 shrink-0 rounded-xl object-cover bg-[#061024]"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate font-display text-sm font-bold text-white">
                            {ch.title}
                          </p>
                          <p className="text-xs text-slate-300 tabular-nums">
                            {CAPTION_MODE_LABELS[ch.mode]} · {ch.submissions_count ?? 0} entries ·{' '}
                            {ch.votes_count ?? 0} votes
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => selectChallenge(ch.id)}
                        className="flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#FBBF24]/40 px-4 text-xs font-bold text-[#FBBF24] hover:bg-[#FBBF24]/15 cursor-pointer"
                      >
                        <Trophy size={14} />
                        <span>View Competition</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <CaptionAdminPanel
            permissions={permissions}
            challenges={challenges}
            onChallengesChanged={handleRefreshAfterAction}
          />
        )}
      </main>

      <AnimatePresence>
        {sharePayload && (
          <CaptionShareModal
            payload={sharePayload.payload}
            challengeId={sharePayload.challengeId}
            isPrivateScope={sharePayload.isPrivateScope}
            onClose={() => setSharePayload(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
