import { Flame, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { GradientButton } from '../components/GradientButton';
import { Podium } from '../components/Podium';
import { useAuth } from '../hooks/useAuth';
import { getLevelInfo } from '../lib/levels';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { LeaderboardEntry } from '../lib/types';

type Period = 'week' | 'all';

export function Leaderboard() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [period, setPeriod] = useState<Period>('week');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const touchStartYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  const fetchBoard = useCallback(async (selectedPeriod: Period, isRefresh = false) => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const { data, error: rpcErr } = await supabase.rpc('leaderboard', {
        period: selectedPeriod,
      });
      if (rpcErr) throw rpcErr;

      const rawList = ((data ?? []) as Array<Record<string, unknown>>).map((row, idx) => ({
        pos: Number(row.pos ?? idx + 1),
        user_id: String(row.user_id ?? ''),
        username: String(row.username ?? 'member'),
        display_name: String(row.display_name ?? row.username ?? 'Member'),
        avatar_url: row.avatar_url ? String(row.avatar_url) : null,
        points: Math.max(0, Number(row.points ?? 0) || 0),
      }));

      // Fetch true total XP for level labels if available
      const userIds = Array.from(new Set(rawList.map((r) => r.user_id).filter(Boolean)));
      const xpMap = new Map<string, number>();
      if (userIds.length > 0) {
        const { data: profData } = await supabase
          .from('profiles')
          .select('id, xp')
          .in('id', userIds);
        for (const p of (profData ?? []) as Array<{ id: string; xp: number }>) {
          xpMap.set(String(p.id), Number(p.xp ?? 0));
        }
      }

      setEntries(
        rawList.map((r) => ({
          ...r,
          xp: xpMap.has(r.user_id) ? xpMap.get(r.user_id) : r.points,
        }))
      );
    } catch {
      setError('Could not load the leaderboard right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchBoard(period, false);
  }, [fetchBoard, period]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (window.scrollY <= 2) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || refreshing) return;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy > 0 && window.scrollY <= 2) {
      setPullDistance(Math.min(72, dy * 0.45));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (pullDistance >= 50 && !refreshing) {
      fetchBoard(period, true);
    }
    touchStartYRef.current = null;
    setPullDistance(0);
  };

  const topThree = entries.slice(0, 3);
  const restEntries = entries.slice(3);
  const isUserInBoard = Boolean(user && entries.some((e) => e.user_id === user.id));

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="flex flex-1 flex-col px-4 pt-3 pb-6 space-y-4"
    >
      {(pullDistance > 8 || refreshing) && (
        <div
          style={{ height: refreshing ? 38 : pullDistance }}
          className="flex items-center justify-center overflow-hidden text-xs font-medium text-[#EC4899]"
        >
          <Loader2 size={15} className="animate-spin mr-2" />
          <span>{refreshing ? 'Refreshing rankings...' : 'Release to refresh'}</span>
        </div>
      )}

      {/* Period Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Leaderboard timeframe"
          className="grid flex-1 grid-cols-2 gap-1 rounded-2xl border border-black/6 dark:border-white/8 bg-black/5 dark:bg-[#15151F] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={period === 'week'}
            onClick={() => setPeriod('week')}
            className={`min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              period === 'week'
                ? 'bg-white dark:bg-[#232334] text-[#111118] dark:text-white shadow-sm'
                : 'text-[#525266] dark:text-[#9898B0]'
            }`}
          >
            This week
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={period === 'all'}
            onClick={() => setPeriod('all')}
            className={`min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              period === 'all'
                ? 'bg-white dark:bg-[#232334] text-[#111118] dark:text-white shadow-sm'
                : 'text-[#525266] dark:text-[#9898B0]'
            }`}
          >
            All time
          </button>
        </div>

        <button
          type="button"
          onClick={() => fetchBoard(period, true)}
          aria-label="Refresh leaderboard"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7] hover:text-[#EC4899] cursor-pointer"
        >
          <RefreshCw size={17} className={refreshing ? 'animate-spin text-[#EC4899]' : ''} />
        </button>
      </div>

      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-3 items-end gap-2.5 pt-4">
            <div className="h-32 rounded-2xl bg-black/8 dark:bg-white/10" />
            <div className="h-44 rounded-2xl bg-black/10 dark:bg-white/12" />
            <div className="h-28 rounded-2xl bg-black/8 dark:bg-white/10" />
          </div>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl bg-black/6 dark:bg-white/8" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
          <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
          <GradientButton
            variant="secondary"
            fullWidth={false}
            onClick={() => fetchBoard(period, false)}
          >
            Try again
          </GradientButton>
        </div>
      ) : entries.length === 0 ? (
        <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
          <p className="font-display text-lg font-bold">No points on the board yet 🏆</p>
          <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
            Complete a challenge first to claim the #1 spot!
          </p>
        </div>
      ) : (
        <>
          <Podium
            entries={topThree}
            currentUserId={user?.id}
            onSelectUser={(uid) => navigate(`/profile/${uid}`)}
          />

          {restEntries.length > 0 && (
            <div className="space-y-2">
              {restEntries.map((entry) => {
                const isMe = Boolean(user && entry.user_id === user.id);
                const lv = getLevelInfo(entry.xp ?? entry.points);

                return (
                  <button
                    key={`${entry.user_id}-${entry.pos}`}
                    type="button"
                    onClick={() => navigate(`/profile/${entry.user_id}`)}
                    className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      isMe
                        ? 'border-[#EC4899]/60 bg-[#EC4899]/10 dark:bg-[#EC4899]/15 shadow-sm'
                        : 'border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className="w-7 shrink-0 text-center font-display text-sm font-extrabold text-[#76768C] dark:text-[#9898B0] tabular-nums">
                      #{entry.pos}
                    </span>

                    <Avatar
                      src={entry.avatar_url}
                      name={entry.display_name || entry.username}
                      size="md"
                      ring={isMe}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold">
                          {entry.display_name || entry.username}
                        </p>
                        {isMe && (
                          <span className="text-[11px] font-bold text-[#EC4899] shrink-0">
                            (You)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-[#76768C] dark:text-[#9898B0]">
                        <span className="truncate">@{entry.username}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0 font-semibold text-[#F59E0B]">
                          Lv {lv.level}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-display text-sm font-extrabold tabular-nums">
                        {entry.points}
                      </p>
                      <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">pts</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {!isUserInBoard && (
            <div className="rounded-2xl border border-[#EC4899]/30 bg-gradient-to-r from-[#7C3AED]/10 via-[#EC4899]/10 to-[#F59E0B]/10 p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white">
                <Flame size={19} />
              </div>
              <p className="text-sm font-semibold text-[#111118] dark:text-[#F5F5FA]">
                Keep going, complete a challenge to enter the board 💪
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
