import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  Clock,
  Crown,
  Edit3,
  Flag,
  Lock,
  Send,
  Share2,
  ThumbsUp,
  Trophy,
  X,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../hooks/useToast';
import type { ShareCardPayload } from '../../lib/captionShareCard';
import {
  CAPTION_MODE_LABELS,
  castCaptionVote,
  formatCountdown,
  getChallengeLifecyclePhase,
  mapCaptionError,
  reportCaptionSubmission,
  submitCaptionEntry,
} from '../../lib/captionThis';
import type {
  CaptionChallengeDetail,
  CaptionResultEntry,
  CaptionSubmission,
} from '../../lib/captionTypes';
import { Avatar } from '../Avatar';

const REPORT_REASONS = [
  'Harassment or hate speech',
  'Spam or repetitive content',
  'Explicit or inappropriate language',
  'Off-topic or rule violation',
] as const;

interface CaptionSubmitAndVoteProps {
  detail: CaptionChallengeDetail;
  currentUserId?: string;
  currentDisplayName?: string;
  onRefresh: () => Promise<void>;
  onOpenShare: (payload: ShareCardPayload) => void;
}

export function CaptionSubmitAndVote({
  detail,
  currentUserId,
  currentDisplayName,
  onRefresh,
  onOpenShare,
}: CaptionSubmitAndVoteProps) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { challenge, submissions, results } = detail;

  const mySubmission = useMemo(
    () => submissions.find((s) => s.is_mine) ?? null,
    [submissions]
  );

  const myVotedSubmissionId = useMemo(
    () => submissions.find((s) => s.voted_by_me)?.id ?? null,
    [submissions]
  );

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [captionInput, setCaptionInput] = useState(mySubmission?.caption_text ?? '');
  const [isEditing, setIsEditing] = useState(!mySubmission);
  const [submitting, setSubmitting] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<CaptionSubmission | null>(null);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reporting, setReporting] = useState(false);
  const [celebratedId, setCelebratedId] = useState<string | null>(null);

  useEffect(() => {
    setCaptionInput(mySubmission?.caption_text ?? '');
    setIsEditing(!mySubmission);
  }, [challenge.id, mySubmission?.caption_text, mySubmission?.id]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const phase = getChallengeLifecyclePhase(challenge, nowMs);

  const winnerRow: CaptionResultEntry | null =
    results.find((r) => r.rank === 1) ?? null;

  useEffect(() => {
    if (
      phase === 'completed' &&
      winnerRow &&
      celebratedId !== challenge.id &&
      winnerRow.user_id === currentUserId
    ) {
      setCelebratedId(challenge.id);
      confetti({
        particleCount: 110,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#F59E0B', '#FBBF24', '#FFFFFF', '#38BDF8'],
      });
    }
  }, [celebratedId, challenge.id, currentUserId, phase, winnerRow]);

  const handleCaptionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const clean = captionInput.trim();
    if (clean.length < 2 || clean.length > 240) {
      showToast('Caption must be between 2 and 240 characters.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitCaptionEntry(challenge.id, clean);
      if (res.edited) {
        showToast('Your caption has been updated!', 'success');
      } else {
        showToast(
          res.points_awarded > 0
            ? `Caption submitted! +${res.points_awarded} points earned`
            : 'Caption submitted successfully!',
          'success'
        );
      }
      setIsEditing(false);
      await onRefresh();
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (submission: CaptionSubmission) => {
    if (votingId) return;
    if (submission.is_mine) {
      showToast("You can't vote for your own caption.", 'info');
      return;
    }
    if (myVotedSubmissionId) {
      showToast('You have already voted in this challenge.', 'info');
      return;
    }

    setVotingId(submission.id);
    try {
      await castCaptionVote(challenge.id, submission.id);
      showToast('Vote counted! +2 points awarded to the author.', 'success');
      await onRefresh();
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setVotingId(null);
    }
  };

  const handleSubmitReport = async () => {
    if (!reportTarget || reporting) return;
    setReporting(true);
    try {
      await reportCaptionSubmission(reportTarget.id, reportReason);
      setReportTarget(null);
      showToast('Report received. An administrator will review it.', 'success');
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setReporting(false);
    }
  };

  const statusHeadline = (() => {
    switch (phase) {
      case 'draft':
        return 'Draft preview (only visible to administrators)';
      case 'paused':
        return 'Competition is paused by an administrator.';
      case 'upcoming':
        return `Submissions open in ${formatCountdown(challenge.starts_at, nowMs)}`;
      case 'submissions_open':
        return `Submissions open · ${formatCountdown(challenge.submission_deadline, nowMs)}`;
      case 'voting_open':
        return `Submissions closed · Voting open (${formatCountdown(challenge.voting_deadline, nowMs)})`;
      case 'voting_ended':
        return 'Voting has ended · Results are being finalized';
      case 'completed':
        return 'Voting ended · Official winners announced';
    }
  })();

  const visibleCaptions = submissions.filter((s) => !s.is_disqualified);

  return (
    <div className="space-y-6">
      {/* Main Challenge Card: Picture + Details */}
      <section className="overflow-hidden rounded-3xl border border-[#FBBF24]/25 bg-[#0D1B38] shadow-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Picture Display */}
          <div className="relative lg:col-span-7 bg-[#061024] flex items-center justify-center">
            <img
              src={challenge.image_url}
              alt={challenge.title}
              referrerPolicy="no-referrer"
              className="max-h-[460px] w-full object-cover"
            />
          </div>

          {/* Challenge Info & Deadlines */}
          <div className="lg:col-span-5 flex flex-col justify-between p-5 sm:p-6 space-y-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#FBBF24] font-semibold">
                <span>{CAPTION_MODE_LABELS[challenge.mode]}</span>
                {challenge.community_name && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{challenge.community_name}</span>
                  </>
                )}
              </div>

              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight text-balance">
                {challenge.title}
              </h2>

              {challenge.description && (
                <p className="text-sm leading-relaxed text-slate-200">{challenge.description}</p>
              )}
            </div>

            <div className="space-y-3 border-t border-white/10 pt-4">
              <div className="flex items-start gap-2.5 text-xs text-[#FBBF24] font-semibold">
                <Clock size={15} className="mt-0.5 shrink-0" />
                <span className="tabular-nums">{statusHeadline}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs text-slate-300">
                <div>
                  <p className="text-slate-400">Submissions Close</p>
                  <p className="mt-0.5 font-semibold text-white tabular-nums">
                    {new Date(challenge.submission_deadline).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Voting Closes</p>
                  <p className="mt-0.5 font-semibold text-white tabular-nums">
                    {new Date(challenge.voting_deadline).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Winner Celebration Podium (When Completed) */}
      {phase === 'completed' && (
        <section className="rounded-3xl border border-[#FBBF24]/45 bg-gradient-to-br from-[#13264D] via-[#0D1B38] to-[#081228] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F59E0B] text-[#061024]">
                <Crown size={22} />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Official Winners
                </h3>
                <p className="text-xs text-[#FBBF24]">
                  {results.length === 0
                    ? 'No eligible captions were submitted for this round.'
                    : 'Bonus points (+30, +20, +10) have been awarded.'}
                </p>
              </div>
            </div>

            {winnerRow && (
              <button
                type="button"
                onClick={() =>
                  onOpenShare({
                    gameName: 'CAPTION THIS!',
                    challengeTitle: challenge.title,
                    imageUrl: challenge.image_url,
                    captionText: winnerRow.caption_text,
                    displayName: winnerRow.display_name,
                    rank: 1,
                    votesCount: winnerRow.votes_count,
                  })
                }
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F59E0B] px-4 text-xs font-bold text-[#061024] hover:bg-[#FBBF24] cursor-pointer"
              >
                <Share2 size={15} />
                <span>Share Winner Card</span>
              </button>
            )}
          </div>

          {results.slice(0, 3).length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {results.slice(0, 3).map((res) => (
                <div
                  key={res.submission_id}
                  className={`rounded-2xl border p-4 space-y-2.5 ${
                    res.rank === 1
                      ? 'border-[#FBBF24]/60 bg-[#0B1733]'
                      : 'border-white/12 bg-[#09142B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-extrabold text-[#FBBF24] tabular-nums">
                      {res.rank === 1 ? '1st Place' : res.rank === 2 ? '2nd Place' : '3rd Place'}
                    </span>
                    <span className="text-xs font-bold text-slate-300 tabular-nums">
                      {res.votes_count} {res.votes_count === 1 ? 'vote' : 'votes'} · +
                      {res.bonus_points} pts
                    </span>
                  </div>

                  <p className="font-display text-sm font-bold text-white leading-snug">
                    &ldquo;{res.caption_text}&rdquo;
                  </p>

                  <button
                    type="button"
                    onClick={() => navigate(`/profile/${res.user_id}`)}
                    className="flex items-center gap-2 pt-1 text-left hover:opacity-85 cursor-pointer"
                  >
                    <Avatar src={res.avatar_url} name={res.display_name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{res.display_name}</p>
                      <p className="truncate text-[11px] text-slate-400">@{res.username}</p>
                    </div>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Submit / Edit Caption Section */}
      <section className="rounded-3xl border border-white/10 bg-[#0D1B38] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-white">Your Caption</h3>
            <p className="text-xs text-slate-300">
              One caption per member per competition · Worth +5 points on submission
            </p>
          </div>
          {mySubmission && !mySubmission.is_disqualified && (
            <button
              type="button"
              onClick={() =>
                onOpenShare({
                  gameName: 'CAPTION THIS!',
                  challengeTitle: challenge.title,
                  imageUrl: challenge.image_url,
                  captionText: mySubmission.caption_text,
                  displayName: currentDisplayName || mySubmission.display_name,
                  rank: results.find((r) => r.user_id === currentUserId)?.rank ?? null,
                  votesCount: mySubmission.votes_count,
                })
              }
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-3.5 text-xs font-semibold text-[#FBBF24] hover:bg-[#FBBF24]/20 cursor-pointer"
            >
              <Share2 size={14} />
              <span>Share My Entry</span>
            </button>
          )}
        </div>

        {mySubmission?.is_disqualified ? (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
            Your entry was disqualified by an administrator
            {mySubmission.disqualified_reason ? `: ${mySubmission.disqualified_reason}` : '.'}
          </div>
        ) : phase === 'submissions_open' ? (
          mySubmission && !isEditing ? (
            <div className="rounded-2xl border border-[#FBBF24]/30 bg-[#09142B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#FBBF24]">Submitted entry</p>
                <p className="font-display text-base font-bold text-white">
                  &ldquo;{mySubmission.caption_text}&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#FBBF24]/40 bg-[#112247] px-4 text-xs font-bold text-[#FBBF24] hover:bg-[#172B57] cursor-pointer"
              >
                <Edit3 size={14} />
                <span>Edit Caption</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleCaptionSubmit} className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <label htmlFor="caption-entry-input" className="font-semibold">
                    Write something hilarious and original
                  </label>
                  <span className="tabular-nums">{captionInput.length} / 240</span>
                </div>
                <textarea
                  id="caption-entry-input"
                  rows={3}
                  maxLength={240}
                  value={captionInput}
                  onChange={(e) => setCaptionInput(e.target.value)}
                  placeholder="Type your winning caption here..."
                  className="w-full rounded-2xl border border-white/15 bg-[#061024] px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:border-[#FBBF24] focus:outline-none resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={submitting || captionInput.trim().length < 2}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-5 text-sm font-bold text-[#061024] hover:bg-[#FBBF24] disabled:opacity-50 cursor-pointer"
                >
                  <Send size={15} />
                  <span>
                    {submitting
                      ? 'Saving...'
                      : mySubmission
                        ? 'Save Updated Caption'
                        : 'Submit Caption (+5 pts)'}
                  </span>
                </button>
                {mySubmission && (
                  <button
                    type="button"
                    onClick={() => {
                      setCaptionInput(mySubmission.caption_text);
                      setIsEditing(false);
                    }}
                    className="flex min-h-[46px] items-center justify-center rounded-xl border border-white/15 px-4 text-sm font-semibold text-slate-200 hover:bg-white/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#09142B] p-4 flex items-start gap-3">
            <Lock size={16} className="mt-0.5 shrink-0 text-[#FBBF24]" />
            <div className="text-sm text-slate-200 space-y-1">
              <p className="font-semibold text-white">
                {phase === 'upcoming'
                  ? 'Submissions have not opened yet.'
                  : phase === 'paused'
                    ? 'Submissions are paused while an administrator updates this challenge.'
                    : 'Submissions have closed for this challenge.'}
              </p>
              {mySubmission && (
                <p className="text-xs text-slate-300">
                  Your entry: &ldquo;{mySubmission.caption_text}&rdquo;
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Voting & Submitted Captions Section */}
      <section className="rounded-3xl border border-white/10 bg-[#0D1B38] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Trophy size={16} className="text-[#FBBF24]" />
              <span>Submitted Captions &amp; Voting</span>
            </h3>
            <p className="text-xs text-slate-300">
              {phase === 'submissions_open' || phase === 'upcoming'
                ? 'Captions stay hidden until submissions close to keep ideas original.'
                : phase === 'voting_open'
                  ? myVotedSubmissionId
                    ? 'You have already voted in this challenge. Voting ends soon!'
                    : 'Voting has started! Pick your favorite caption (1 vote per member, no self-voting).'
                  : 'Final vote tally for all eligible entries.'}
            </p>
          </div>
          <span className="text-xs font-semibold text-[#FBBF24] tabular-nums">
            {visibleCaptions.length} {visibleCaptions.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {phase === 'submissions_open' || phase === 'upcoming' ? (
          <div className="rounded-2xl border border-white/10 bg-[#09142B] p-6 text-center space-y-2">
            <Lock size={22} className="mx-auto text-[#FBBF24]" />
            <p className="font-display text-sm font-bold text-white">
              Captions unlock when voting begins
            </p>
            <p className="text-xs text-slate-300">
              {challenge.submissions_count ?? visibleCaptions.length} captions submitted so far. Come
              back after {new Date(challenge.submission_deadline).toLocaleString()} to vote!
            </p>
          </div>
        ) : visibleCaptions.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#09142B] p-6 text-center text-sm text-slate-300">
            No captions were submitted for this competition yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleCaptions.map((sub) => {
              const isVoted = sub.voted_by_me;
              const canVote = phase === 'voting_open' && !sub.is_mine && !myVotedSubmissionId;

              return (
                <article
                  key={sub.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 space-y-3 transition-colors ${
                    isVoted
                      ? 'border-[#FBBF24]/60 bg-[#13264D]'
                      : 'border-white/10 bg-[#09142B]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/profile/${sub.user_id}`)}
                        className="flex min-w-0 items-center gap-2.5 text-left hover:opacity-85 cursor-pointer"
                      >
                        <Avatar src={sub.avatar_url} name={sub.display_name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-white">
                            {sub.display_name}
                            {sub.is_mine ? ' (You)' : ''}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">@{sub.username}</p>
                        </div>
                      </button>

                      {!sub.is_mine && (
                        <button
                          type="button"
                          onClick={() => setReportTarget(sub)}
                          aria-label={`Report caption by ${sub.display_name}`}
                          className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-amber-300 cursor-pointer"
                        >
                          <Flag size={14} />
                        </button>
                      )}
                    </div>

                    <p className="font-display text-sm sm:text-base font-bold leading-snug text-white">
                      &ldquo;{sub.caption_text}&rdquo;
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-3">
                    <span className="text-xs font-bold text-[#FBBF24] tabular-nums">
                      {sub.votes_count} {sub.votes_count === 1 ? 'vote' : 'votes'}
                    </span>

                    {phase === 'voting_open' && (
                      <button
                        type="button"
                        disabled={!canVote || votingId === sub.id}
                        onClick={() => handleVote(sub)}
                        className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-colors ${
                          isVoted
                            ? 'bg-[#F59E0B] text-[#061024]'
                            : sub.is_mine
                              ? 'border border-white/10 text-slate-400 cursor-not-allowed'
                              : myVotedSubmissionId
                                ? 'border border-white/10 text-slate-400 cursor-not-allowed'
                                : 'bg-[#F59E0B] text-[#061024] hover:bg-[#FBBF24] cursor-pointer'
                        }`}
                      >
                        {isVoted ? (
                          <>
                            <CheckCircle2 size={14} />
                            <span>Voted</span>
                          </>
                        ) : sub.is_mine ? (
                          <span>Your Entry</span>
                        ) : myVotedSubmissionId ? (
                          <span>Vote Used</span>
                        ) : (
                          <>
                            <ThumbsUp size={14} />
                            <span>{votingId === sub.id ? 'Voting...' : 'Vote'}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Report Caption Modal */}
      <AnimatePresence>
        {reportTarget && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Report caption"
            onClick={() => !reporting && setReportTarget(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#030816]/80 backdrop-blur-sm sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#0D1B38] p-5 text-white space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold">Report Caption</h3>
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  aria-label="Close report dialog"
                  className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <p className="rounded-xl bg-[#061024] p-3 text-xs text-slate-200">
                &ldquo;{reportTarget.caption_text}&rdquo; — @{reportTarget.username}
              </p>

              <div className="space-y-2">
                {REPORT_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReportReason(r)}
                    className={`flex min-h-[44px] w-full items-center rounded-xl border px-3.5 text-left text-sm cursor-pointer ${
                      reportReason === r
                        ? 'border-[#FBBF24] bg-[#FBBF24]/15 text-[#FBBF24] font-semibold'
                        : 'border-white/10 text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="flex-1 min-h-[46px] rounded-xl border border-white/15 text-sm font-semibold text-slate-200 hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reporting}
                  onClick={handleSubmitReport}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#F59E0B] text-sm font-bold text-[#061024] hover:bg-[#FBBF24] disabled:opacity-50 cursor-pointer"
                >
                  {reporting ? 'Sending...' : 'Submit Report'}
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
