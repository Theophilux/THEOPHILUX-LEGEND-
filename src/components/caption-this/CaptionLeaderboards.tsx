import { Award, Crown, Shield, Trophy, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CaptionLeaderboardsBundle } from '../../lib/captionTypes';
import { Avatar } from '../Avatar';

type BoardTab = 'individual' | 'community' | 'champions' | 'badges';

interface CaptionLeaderboardsProps {
  data: CaptionLeaderboardsBundle | null;
  loading: boolean;
  currentUserId?: string;
}

export function CaptionLeaderboards({
  data,
  loading,
  currentUserId,
}: CaptionLeaderboardsProps) {
  const navigate = useNavigate();
  const [boardTab, setBoardTab] = useState<BoardTab>('individual');
  const [period, setPeriod] = useState<'week' | 'all'>('week');

  if (loading) {
    return (
      <div className="space-y-3 animate-pulse">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-16 rounded-2xl bg-[#112247]" />
        ))}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0D1B38] p-8 text-center text-sm text-slate-300">
        Rankings will populate once players submit captions and cast votes.
      </div>
    );
  }

  const individualRows = period === 'week' ? data.weekly_leaderboard : data.all_time_leaderboard;
  const championRows = period === 'week' ? data.weekly_champions : data.all_time_champions;
  const unlockedCount = data.badges.filter((b) => b.unlocked).length;

  return (
    <div className="space-y-5">
      {/* Points Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#FBBF24]/25 bg-[#0D1B38] p-4">
          <p className="text-xs text-slate-300">Your Points</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#FBBF24] tabular-nums">
            {data.my_points}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1B38] p-4">
          <p className="text-xs text-slate-300">Badges Earned</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
            {unlockedCount} / {data.badges.length}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1B38] p-4">
          <p className="text-xs text-slate-300">Per Caption · Per Vote</p>
          <p className="mt-1 font-display text-lg font-bold text-white tabular-nums">+5 · +2 pts</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1B38] p-4">
          <p className="text-xs text-slate-300">1st · 2nd · 3rd Bonus</p>
          <p className="mt-1 font-display text-lg font-bold text-[#FBBF24] tabular-nums">
            +30 · +20 · +10
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Leaderboard sections"
          className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-[#09142B] p-1"
        >
          {(
            [
              { id: 'individual', label: 'Players', icon: Trophy },
              { id: 'community', label: 'Communities', icon: Users },
              { id: 'champions', label: 'Champions', icon: Crown },
              { id: 'badges', label: 'Badges', icon: Award },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = boardTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setBoardTab(item.id)}
                className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#F59E0B] text-[#061024]'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon size={14} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {(boardTab === 'individual' || boardTab === 'champions') && (
          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#09142B] p-1">
            {(['week', 'all'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  period === p
                    ? 'bg-[#172B57] text-[#FBBF24]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {p === 'week' ? 'Weekly' : 'All-Time'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Individual Leaderboard */}
      {boardTab === 'individual' && (
        <div className="rounded-2xl border border-white/10 bg-[#0D1B38] divide-y divide-white/8">
          {individualRows.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-300">
              No points recorded for this period yet. Submit a caption to get on the board!
            </p>
          ) : (
            individualRows.map((row, idx) => {
              const isMe = row.user_id === currentUserId;
              return (
                <button
                  key={row.user_id}
                  type="button"
                  onClick={() => navigate(`/profile/${row.user_id}`)}
                  className={`flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.04] cursor-pointer ${
                    isMe ? 'bg-[#FBBF24]/10' : ''
                  }`}
                >
                  <span
                    className={`w-8 text-center font-display text-sm font-extrabold tabular-nums ${
                      idx < 3 ? 'text-[#FBBF24]' : 'text-slate-400'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <Avatar src={row.avatar_url} name={row.display_name} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">
                      {row.display_name}
                      {isMe ? ' (You)' : ''}
                    </p>
                    <p className="truncate text-xs text-slate-400">@{row.username}</p>
                  </div>
                  <span className="font-display text-sm font-extrabold text-[#FBBF24] tabular-nums">
                    {row.points} pts
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Community Leaderboard */}
      {boardTab === 'community' && (
        <div className="rounded-2xl border border-white/10 bg-[#0D1B38] divide-y divide-white/8">
          {data.community_leaderboard.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-300">
              No Community Caption Competitions have scored points yet.
            </p>
          ) : (
            data.community_leaderboard.map((row, idx) => (
              <button
                key={row.community_id}
                type="button"
                onClick={() => navigate(`/classes/${row.community_id}`)}
                className="flex min-h-[68px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-white/[0.04] cursor-pointer"
              >
                <span
                  className={`w-8 text-center font-display text-sm font-extrabold tabular-nums ${
                    idx < 3 ? 'text-[#FBBF24]' : 'text-slate-400'
                  }`}
                >
                  #{idx + 1}
                </span>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#172B57] text-[#FBBF24]">
                  {row.cover_url ? (
                    <img
                      src={row.cover_url}
                      alt={row.community_name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Shield size={18} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{row.community_name}</p>
                  <p className="text-xs text-slate-400 tabular-nums">
                    {row.players_count} active {row.players_count === 1 ? 'player' : 'players'}
                  </p>
                </div>
                <span className="font-display text-sm font-extrabold text-[#FBBF24] tabular-nums">
                  {row.points} pts
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {/* Weekly / All-Time Champions */}
      {boardTab === 'champions' && (
        <div className="rounded-2xl border border-white/10 bg-[#0D1B38] divide-y divide-white/8">
          {championRows.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-300">
              No finalized champions yet for this timeframe.
            </p>
          ) : (
            championRows.map((row, idx) => (
              <button
                key={row.user_id}
                type="button"
                onClick={() => navigate(`/profile/${row.user_id}`)}
                className="flex min-h-[66px] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.04] cursor-pointer"
              >
                <span className="w-8 text-center font-display text-sm font-extrabold text-[#FBBF24] tabular-nums">
                  #{idx + 1}
                </span>
                <Avatar src={row.avatar_url} name={row.display_name} size="md" ring={idx === 0} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{row.display_name}</p>
                  <p className="text-xs text-slate-400 tabular-nums">
                    @{row.username} · {row.podiums} podiums · {row.votes} votes
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display text-base font-extrabold text-[#FBBF24] tabular-nums">
                    {row.wins} {row.wins === 1 ? 'Win' : 'Wins'}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* Achievement Badges */}
      {boardTab === 'badges' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.badges.map((badge) => (
            <div
              key={badge.code}
              className={`rounded-2xl border p-4 transition-colors ${
                badge.unlocked
                  ? 'border-[#FBBF24]/45 bg-[#112247]'
                  : 'border-white/8 bg-[#0B1733]/70 opacity-60'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl ${
                    badge.unlocked ? 'bg-[#F59E0B]/20' : 'bg-white/5 grayscale'
                  }`}
                >
                  {badge.icon}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-display text-sm font-bold text-white">{badge.title}</p>
                  <p className="text-xs leading-relaxed text-slate-300">{badge.description}</p>
                  <p
                    className={`text-xs font-semibold ${
                      badge.unlocked ? 'text-[#FBBF24]' : 'text-slate-400'
                    }`}
                  >
                    {badge.unlocked ? 'Unlocked' : 'Locked'}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
