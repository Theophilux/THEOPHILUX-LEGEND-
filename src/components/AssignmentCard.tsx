import {
  AlertCircle,
  Camera,
  Check,
  Clock,
  Loader2,
  Share2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatTimeAgo } from '../lib/timeUtils';
import type { AssignmentItem } from '../lib/types';
import { Avatar } from './Avatar';

interface AssignmentCardProps {
  assignment: AssignmentItem;
  onRespond: (aid: string, accept: boolean) => Promise<void>;
  onOpenSubmitProof: (assignment: AssignmentItem) => void;
  onViewPhoto: (url: string) => void;
}

function getCountdownLabel(dueAt: string | null): { text: string; expired: boolean } {
  if (!dueAt) return { text: 'No deadline', expired: false };
  const diffMs = new Date(dueAt).getTime() - Date.now();
  if (diffMs <= 0) return { text: 'Expired ⌛', expired: true };
  const hours = Math.ceil(diffMs / (1000 * 60 * 60));
  if (hours < 24) return { text: `${hours}h left`, expired: false };
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return { text: days === 1 ? '1 day left' : `${days} days left`, expired: false };
}

function isReviewWindowEnded(submittedAt: string | null): boolean {
  if (!submittedAt) return false;
  const ageMs = Date.now() - new Date(submittedAt).getTime();
  return ageMs > 7 * 24 * 60 * 60 * 1000;
}

export function AssignmentCard({
  assignment,
  onRespond,
  onOpenSubmitProof,
  onViewPhoto,
}: AssignmentCardProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [respondingAction, setRespondingAction] = useState<'accept' | 'decline' | null>(null);
  const [sharingWin, setSharingWin] = useState(false);
  const [sharedWin, setSharedWin] = useState(Boolean(assignment.post_id));

  if (assignment.status === 'declined') {
    return null;
  }

  const fromDisplay = assignment.from_name || `@${assignment.from_username}`;
  const countdown = getCountdownLabel(assignment.due_at);
  const reviewExpired =
    assignment.status === 'submitted' && isReviewWindowEnded(assignment.submitted_at);

  const handleRespond = async (accept: boolean) => {
    if (respondingAction) return;
    setRespondingAction(accept ? 'accept' : 'decline');
    try {
      await onRespond(assignment.id, accept);
      showToast(accept ? 'Dare accepted! Send proof when done 💪' : 'Dare declined', 'info');
    } catch {
      showToast('Could not update that dare right now.', 'error');
    } finally {
      setRespondingAction(null);
    }
  };

  const handleShareWin = async () => {
    if (!user || sharingWin || sharedWin || !isSupabaseConfigured) return;
    if (!assignment.proof_url) {
      showToast('No photo proof attached to share to the feed.', 'info');
      return;
    }

    setSharingWin(true);
    try {
      const caption = `${assignment.title} #Challenge`;
      const { data: postRow, error: postErr } = await supabase
        .from('posts')
        .insert({
          user_id: user.id,
          media_url: assignment.proof_url,
          caption,
          challenge_id: assignment.challenge_id,
        })
        .select('id')
        .single();

      if (postErr) throw postErr;
      if (postRow?.id) {
        await supabase.from('post_media').insert({
          post_id: String(postRow.id),
          url: assignment.proof_url,
          kind: 'image',
          position: 0,
        });
      }

      setSharedWin(true);
      showToast('Shared your win on the feed! 🎉', 'success');
    } catch {
      showToast('Could not share your win right now.', 'error');
    } finally {
      setSharingWin(false);
    }
  };

  const isClosed = assignment.status === 'rejected';

  return (
    <article
      className={`rounded-2xl border p-4 transition-all ${
        isClosed
          ? 'border-black/8 dark:border-white/8 bg-black/[0.03] dark:bg-white/[0.03] opacity-70'
          : assignment.status === 'completed'
            ? 'border-emerald-500/35 bg-white dark:bg-[#15151F]'
            : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
      }`}
    >
      {/* Top sender line + metadata */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar src={assignment.from_avatar} name={fromDisplay} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#111118] dark:text-white">
              {assignment.self_requested
                ? `Verifier: @${assignment.from_username}`
                : `From @${assignment.from_username}`}
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-[#76768C] dark:text-[#9898B0]">
              <span>{assignment.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#F59E0B] tabular-nums">
                +{assignment.xp}+5 XP
              </span>
            </div>
          </div>
        </div>

        {assignment.status === 'accepted' && (
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums shrink-0 ${
              countdown.expired ? 'text-rose-500' : 'text-[#76768C] dark:text-[#9898B0]'
            }`}
          >
            <Clock size={12} />
            <span>{countdown.text}</span>
          </span>
        )}

        {assignment.status === 'completed' && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-500 shrink-0 tabular-nums">
            Approved ✅ · +{assignment.xp}+5 XP
          </span>
        )}

        {isClosed && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#76768C] dark:text-[#9898B0] shrink-0">
            Closed ❌
          </span>
        )}
      </div>

      {/* Challenge title + description + custom dare message */}
      <div className="mt-3 space-y-1">
        <h3 className="font-display text-base font-bold text-[#111118] dark:text-[#F5F5FA] leading-snug">
          {assignment.title}
        </h3>
        {assignment.description && (
          <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
            {assignment.description}
          </p>
        )}
        {assignment.message && (
          <p className="pt-1 text-xs italic text-[#EC4899]">
            &ldquo;{assignment.message}&rdquo;
          </p>
        )}
      </div>

      {/* Redo request notice for accepted assignments */}
      {assignment.status === 'accepted' && assignment.review_note && (
        <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-200 space-y-1">
          <div className="flex items-center justify-between gap-2 font-bold">
            <span className="inline-flex items-center gap-1">
              <AlertCircle size={13} />
              <span>Redo requested</span>
            </span>
            <span className="tabular-nums">
              Attempt {Math.min(2, Math.max(1, assignment.attempts))} of 2
            </span>
          </div>
          <p>
            {fromDisplay} asked you to redo it: {assignment.review_note}
          </p>
        </div>
      )}

      {/* Status-specific actions */}
      {assignment.status === 'pending' && (
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={Boolean(respondingAction)}
            onClick={() => handleRespond(false)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-black/12 dark:border-white/15 bg-transparent px-3 text-xs font-bold text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer disabled:opacity-50"
          >
            {respondingAction === 'decline' ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <X size={15} />
            )}
            <span>Decline</span>
          </button>

          <button
            type="button"
            disabled={Boolean(respondingAction)}
            onClick={() => handleRespond(true)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-brand-gradient px-3 text-xs font-bold text-white shadow-brand-glow transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
          >
            {respondingAction === 'accept' ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Check size={15} />
            )}
            <span>Accept</span>
          </button>
        </div>
      )}

      {assignment.status === 'accepted' && (
        <div className="mt-4">
          <button
            type="button"
            disabled={countdown.expired}
            onClick={() => onOpenSubmitProof(assignment)}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient px-4 text-sm font-bold text-white shadow-brand-glow transition-transform active:scale-[0.98] cursor-pointer disabled:opacity-45"
          >
            <Camera size={17} />
            <span>{countdown.expired ? 'Dare expired ⌛' : 'Submit proof 📸'}</span>
          </button>
        </div>
      )}

      {assignment.status === 'submitted' && (
        <div className="mt-3.5 space-y-2.5 border-t border-black/6 dark:border-white/8 pt-3">
          <div className="flex items-center gap-3">
            {assignment.proof_url && (
              <button
                type="button"
                onClick={() => onViewPhoto(assignment.proof_url!)}
                aria-label="Enlarge submitted proof photo"
                className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-black/10 dark:border-white/12 bg-black cursor-pointer"
              >
                <img
                  src={assignment.proof_url}
                  alt="Your proof"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
                Waiting for @{assignment.from_username} to approve ⏳
              </p>
              {assignment.submitted_at && (
                <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                  Sent {formatTimeAgo(assignment.submitted_at)} ago
                </p>
              )}
              {assignment.proof_note && (
                <p className="text-xs text-[#525266] dark:text-[#B4B4C7] line-clamp-2">
                  &ldquo;{assignment.proof_note}&rdquo;
                </p>
              )}
            </div>
          </div>

          {reviewExpired && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-300">
              Review window ended. Ask another friend to dare you with this one.
            </p>
          )}
        </div>
      )}

      {assignment.status === 'completed' && (
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-black/6 dark:border-white/8 pt-3">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-500 tabular-nums">
            <span>Approved ✅</span>
            <span>+{assignment.xp}+5 XP</span>
          </div>

          {assignment.proof_url && (
            <button
              type="button"
              disabled={sharingWin || sharedWin}
              onClick={handleShareWin}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 text-xs font-bold text-emerald-600 dark:text-emerald-300 transition-transform active:scale-95 cursor-pointer disabled:opacity-60"
            >
              {sharingWin ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Share2 size={14} />
              )}
              <span>{sharedWin ? 'Shared ✅' : 'Share my win 🎉'}</span>
            </button>
          )}
        </div>
      )}
    </article>
  );
}
