import { CheckCircle2, Flame, ShieldCheck, Target, Users } from 'lucide-react';
import type { ChallengeStatus } from '../lib/types';

interface ChallengeCardProps {
  challenge: ChallengeStatus;
  onDareFriend: (challenge: ChallengeStatus) => void;
  onAskVerify: (challenge: ChallengeStatus) => void;
}

export function ChallengeCard({
  challenge,
  onDareFriend,
  onAskVerify,
}: ChallengeCardProps) {
  const difficultyFlames = Math.min(3, Math.max(1, challenge.difficulty || 1));

  return (
    <article
      className={`rounded-2xl border p-4 transition-all ${
        challenge.completed
          ? 'border-emerald-500/30 bg-white/70 dark:bg-[#15151F]/70 opacity-80'
          : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          {/* Clean inline metadata row */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#76768C] dark:text-[#9898B0]">
            <span className="font-semibold text-[#EC4899]">{challenge.category}</span>
            <span aria-hidden="true">·</span>
            <span
              className="inline-flex items-center gap-0.5 text-[#F59E0B]"
              aria-label={`Difficulty ${difficultyFlames} out of 3`}
            >
              {Array.from({ length: 3 }).map((_, idx) => (
                <Flame
                  key={idx}
                  size={13}
                  className={
                    idx < difficultyFlames
                      ? 'fill-[#F59E0B] text-[#F59E0B]'
                      : 'text-black/15 dark:text-white/15'
                  }
                />
              ))}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-bold text-[#F59E0B] tabular-nums">
              +{challenge.xp}+5 XP
            </span>
          </div>

          <h3 className="font-display text-base font-bold text-[#111118] dark:text-[#F5F5FA] leading-snug">
            {challenge.title}
          </h3>

          {challenge.description && (
            <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              {challenge.description}
            </p>
          )}
        </div>

        {challenge.completed && (
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500"
            aria-label="Completed"
          >
            <CheckCircle2 size={20} />
          </div>
        )}
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2 pt-2 border-t border-black/5 dark:border-white/6">
        <span className="inline-flex items-center gap-1.5 text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
          <Users size={13} />
          <span>{challenge.completions_count} approved</span>
        </span>

        {challenge.completed && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-500">
            <CheckCircle2 size={14} />
            <span>Approved ✅</span>
          </span>
        )}
      </div>

      {!challenge.completed && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onDareFriend(challenge)}
            className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-brand-gradient px-2.5 py-2 text-center text-[11px] font-bold leading-tight text-white shadow-brand-glow transition-transform active:scale-95 cursor-pointer"
          >
            <Target size={14} className="shrink-0" />
            <span>Challenge a friend 🎯</span>
          </button>

          <button
            type="button"
            onClick={() => onAskVerify(challenge)}
            className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-2 text-center text-[11px] font-bold leading-tight text-emerald-600 dark:text-emerald-300 transition-transform active:scale-95 cursor-pointer"
          >
            <ShieldCheck size={14} className="shrink-0" />
            <span>Ask a friend to verify me ✅</span>
          </button>
        </div>
      )}
    </article>
  );
}
