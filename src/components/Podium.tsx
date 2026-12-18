import { Crown } from 'lucide-react';
import { getLevelInfo } from '../lib/levels';
import type { LeaderboardEntry } from '../lib/types';
import { Avatar } from './Avatar';

interface PodiumProps {
  entries: LeaderboardEntry[];
  currentUserId?: string;
  onSelectUser: (userId: string) => void;
}

export function Podium({ entries, currentUserId, onSelectUser }: PodiumProps) {
  const first = entries.find((e) => e.pos === 1) ?? entries[0];
  const second = entries.find((e) => e.pos === 2) ?? entries[1];
  const third = entries.find((e) => e.pos === 3) ?? entries[2];

  const slots = [
    { entry: second, rank: 2, heightClass: 'h-20', medalColor: 'text-slate-300', borderClass: 'border-slate-300/60', bgClass: 'from-slate-400/20 to-slate-500/5' },
    { entry: first, rank: 1, heightClass: 'h-28', medalColor: 'text-[#F59E0B]', borderClass: 'border-[#F59E0B]/70', bgClass: 'from-[#F59E0B]/25 to-[#EC4899]/10' },
    { entry: third, rank: 3, heightClass: 'h-16', medalColor: 'text-amber-600', borderClass: 'border-amber-600/60', bgClass: 'from-amber-700/20 to-amber-800/5' },
  ];

  return (
    <div className="grid grid-cols-3 items-end gap-2.5 pt-4 pb-2">
      {slots.map(({ entry, rank, heightClass, medalColor, borderClass, bgClass }) => {
        if (!entry) {
          return <div key={rank} aria-hidden="true" />;
        }

        const isMe = Boolean(currentUserId && entry.user_id === currentUserId);
        const lv = getLevelInfo(entry.xp ?? entry.points);

        return (
          <button
            key={entry.user_id}
            type="button"
            onClick={() => onSelectUser(entry.user_id)}
            className="flex flex-col items-center text-center group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] rounded-2xl p-1"
          >
            <div className="relative mb-2">
              {rank === 1 && (
                <Crown
                  size={22}
                  className="mx-auto mb-1 fill-[#F59E0B] text-[#F59E0B] drop-shadow"
                  aria-label="1st place"
                />
              )}
              <div
                className={`rounded-full p-0.5 border-2 ${borderClass} transition-transform group-hover:scale-105`}
              >
                <Avatar
                  src={entry.avatar_url}
                  name={entry.display_name || entry.username}
                  size={rank === 1 ? 'lg' : 'md'}
                />
              </div>
              <span
                className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-[#15151F] border ${borderClass} text-[11px] font-extrabold ${medalColor} tabular-nums`}
              >
                {rank}
              </span>
            </div>

            <p
              className={`mt-1 w-full truncate text-xs font-bold ${
                isMe ? 'text-[#EC4899]' : 'text-[#111118] dark:text-[#F5F5FA]'
              }`}
            >
              {entry.display_name || entry.username}
            </p>
            <p className="w-full truncate text-[11px] text-[#76768C] dark:text-[#9898B0]">
              Lv {lv.level}
            </p>

            <div
              className={`mt-2 w-full ${heightClass} rounded-t-2xl border border-b-0 ${borderClass} bg-gradient-to-b ${bgClass} flex flex-col items-center justify-center px-1`}
            >
              <span className="font-display text-sm font-extrabold tabular-nums">
                {entry.points}
              </span>
              <span className="text-[10px] font-medium text-[#76768C] dark:text-[#9898B0]">
                pts
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
