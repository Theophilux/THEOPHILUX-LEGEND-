import { Crown, Flame, Gem, Trophy } from 'lucide-react';
import { Avatar } from '../Avatar';

export interface BracketPlayerItem {
  user_id: string;
  status: 'joined' | 'playing' | 'eliminated' | 'winner' | 'left';
  total_points: number;
  current_round_score: number;
  eliminated_round: number | null;
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
}

interface KnockoutBracketViewProps {
  status: 'lobby' | 'countdown' | 'active' | 'finished' | 'cancelled';
  currentRound: number;
  players: BracketPlayerItem[];
}

export function KnockoutBracketView({
  status,
  currentRound,
  players,
}: KnockoutBracketViewProps) {
  if (players.length === 0) return null;

  const alive = players.filter(
    (p) => p.status === 'winner' || p.status === 'playing' || p.status === 'joined'
  );
  const eliminatedRounds = Array.from(
    new Set(
      players
        .filter((p) => p.status === 'eliminated' && p.eliminated_round !== null)
        .map((p) => Number(p.eliminated_round))
    )
  ).sort((a, b) => b - a);

  const stageLabel =
    status === 'finished'
      ? 'Final Podium'
      : currentRound === 0
        ? players.length === 2
          ? 'Head-to-Head Lobby'
          : 'Knockout Lobby'
        : alive.length <= 2
          ? 'Championship Final'
          : alive.length <= 4
            ? 'Semifinals'
            : alive.length <= 8
              ? 'Quarterfinals'
              : alive.length <= 16
                ? 'Round of 16'
                : alive.length <= 24
                  ? 'Round of 24'
                  : 'Round of 48';

  return (
    <div className="space-y-3 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy size={16} className="text-[#F59E0B]" />
          <h3 className="font-display text-sm font-bold">Knockout Bracket</h3>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#76768C] dark:text-[#9898B0] tabular-nums">
          <Gem size={12} className="text-[#22D3EE]" />
          40 / 20 / 10 Gems
        </span>
      </div>

      {/* Active / Winning Stage */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-[#76768C] dark:text-[#9898B0]">
          <span className="font-semibold">{stageLabel}</span>
          <span className="tabular-nums">{alive.length} advancing</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {alive.map((p, idx) => {
            const isChamp = p.status === 'winner' || (status === 'finished' && idx === 0);
            return (
              <div
                key={p.user_id}
                className={`flex items-center gap-2 rounded-2xl border p-2.5 ${
                  isChamp
                    ? 'border-amber-400/60 bg-amber-400/10'
                    : 'border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12]'
                }`}
              >
                <Avatar src={p.avatar_url} name={p.display_name || 'Player'} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-xs font-bold">
                    <span className="truncate">{p.display_name || p.username}</span>
                    {isChamp && <Crown size={12} className="shrink-0 text-amber-400" />}
                  </p>
                  <p className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    {status === 'active' ? `${p.current_round_score} r-pts` : `${p.total_points} pts`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Knocked Out Stages (newest elimination round first) */}
      {eliminatedRounds.length > 0 && (
        <div className="space-y-2 border-t border-black/6 dark:border-white/8 pt-3">
          {eliminatedRounds.map((rNo) => {
            const dropped = players.filter(
              (p) => p.status === 'eliminated' && p.eliminated_round === rNo
            );
            if (dropped.length === 0) return null;
            return (
              <div key={rNo} className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#76768C] dark:text-[#9898B0]">
                  <span className="inline-flex items-center gap-1">
                    <Flame size={11} className="text-rose-500" />
                    Knocked Out in Round {rNo}
                  </span>
                  <span className="tabular-nums">{dropped.length}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dropped.map((p) => (
                    <div
                      key={p.user_id}
                      className="flex items-center gap-1.5 rounded-xl border border-black/6 dark:border-white/8 bg-[#F6F6FA] dark:bg-[#0B0B12] px-2 py-1 opacity-75"
                    >
                      <Avatar src={p.avatar_url} name={p.display_name || 'Player'} size="sm" />
                      <span className="max-w-[92px] truncate text-[11px] font-medium">
                        {p.display_name || p.username}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
