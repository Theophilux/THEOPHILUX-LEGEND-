import confetti from 'canvas-confetti';
import { Check, Loader2, Maximize2, X } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../hooks/useToast';
import { formatTimeAgo } from '../lib/timeUtils';
import type { AssignmentItem } from '../lib/types';
import { Avatar } from './Avatar';

interface ReviewCardProps {
  assignment: AssignmentItem;
  onApprove: (params: {
    assignment: AssignmentItem;
    ok: boolean;
    review?: string;
  }) => Promise<{ earnedXp: number }>;
  onOpenRedoModal: (assignment: AssignmentItem) => void;
  onViewPhoto: (url: string) => void;
}

export function ReviewCard({
  assignment,
  onApprove,
  onOpenRedoModal,
  onViewPhoto,
}: ReviewCardProps) {
  const { showToast } = useToast();
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doerName = assignment.to_name || `@${assignment.to_username}`;

  const handleApproveClick = async () => {
    if (approving) return;
    setApproving(true);
    setError(null);
    try {
      const { earnedXp } = await onApprove({ assignment, ok: true });
      confetti({
        particleCount: 80,
        spread: 68,
        origin: { y: 0.65 },
        colors: ['#7C3AED', '#EC4899', '#F59E0B', '#10B981'],
      });
      showToast(
        `Approved! ${doerName} earned +${earnedXp} XP 🎉 and you earned +5 XP`,
        'success'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not approve this proof right now.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setApproving(false);
    }
  };

  return (
    <article className="rounded-2xl border border-[#EC4899]/35 bg-white dark:bg-[#15151F] p-4 space-y-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar src={assignment.to_avatar} name={doerName} size="md" ring />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[#111118] dark:text-white">{doerName}</p>
            <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
              @{assignment.to_username}
              {assignment.submitted_at ? ` · Sent ${formatTimeAgo(assignment.submitted_at)} ago` : ''}
            </p>
          </div>
        </div>

        <span className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0] tabular-nums shrink-0">
          Attempt {Math.min(2, Math.max(1, assignment.attempts || 1))} of 2
        </span>
      </div>

      {assignment.self_requested && (
        <p className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
          {doerName} asked you to verify them
        </p>
      )}

      <div className="space-y-1">
        <h3 className="font-display text-base font-bold text-[#111118] dark:text-white leading-snug">
          {assignment.title}
        </h3>
        {assignment.description && (
          <p className="text-xs text-[#525266] dark:text-[#B4B4C7] leading-relaxed">
            {assignment.description}
          </p>
        )}
      </div>

      {assignment.proof_url && (
        <button
          type="button"
          onClick={() => onViewPhoto(assignment.proof_url!)}
          className="group relative block w-full overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-black cursor-pointer"
          aria-label="Enlarge proof photo"
        >
          <img
            src={assignment.proof_url}
            alt={`${doerName}'s proof`}
            referrerPolicy="no-referrer"
            className="max-h-64 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
          <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
            <Maximize2 size={12} />
            <span>Tap to view</span>
          </span>
        </button>
      )}

      {assignment.proof_note && (
        <div className="rounded-xl bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 py-2.5 text-sm text-[#111118] dark:text-[#F5F5FA]">
          &ldquo;{assignment.proof_note}&rdquo;
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          disabled={approving}
          onClick={() => onOpenRedoModal(assignment)}
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/8 px-3 text-xs font-bold text-rose-500 hover:bg-rose-500/15 cursor-pointer disabled:opacity-50"
        >
          <X size={15} />
          <span>Not yet ❌</span>
        </button>

        <button
          type="button"
          disabled={approving}
          onClick={handleApproveClick}
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-white shadow-sm transition-transform active:scale-95 cursor-pointer disabled:opacity-55"
        >
          {approving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
          <span>{approving ? 'Approving...' : 'Approve ✅'}</span>
        </button>
      </div>
    </article>
  );
}
