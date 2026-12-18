import { compressCanvasToBudget, loadImageElement, readFileAsObjectOrDataUrl } from './imageUtils';
import { uploadMedia } from './mediaUpload';
import { isSupabaseConfigured, supabase } from './supabase';
import type {
  CaptionAdminDashboardData,
  CaptionChallenge,
  CaptionChallengeDetail,
  CaptionChallengeStatus,
  CaptionLeaderboardsBundle,
  CaptionLifecyclePhase,
  CaptionMode,
  CaptionPermissions,
} from './captionTypes';

export const CAPTION_MODE_LABELS: Record<CaptionMode, string> = {
  daily: 'Daily Challenge',
  weekly: 'Weekly Championship',
  friends: 'Friends Competition',
  community: 'Community Battle',
  special: 'Special Admin Event',
};

export function getChallengeLifecyclePhase(
  ch: Pick<CaptionChallenge, 'status' | 'starts_at' | 'submission_deadline' | 'voting_deadline'>,
  nowMs = Date.now()
): CaptionLifecyclePhase {
  if (ch.status === 'draft') return 'draft';
  if (ch.status === 'paused') return 'paused';
  if (ch.status === 'completed') return 'completed';
  if (ch.status === 'closed') return 'voting_ended';

  const startMs = new Date(ch.starts_at).getTime();
  const subMs = new Date(ch.submission_deadline).getTime();
  const voteMs = new Date(ch.voting_deadline).getTime();

  if (nowMs < startMs) return 'upcoming';
  if (nowMs < subMs) return 'submissions_open';
  if (nowMs < voteMs) return 'voting_open';
  return 'voting_ended';
}

export function formatCountdown(targetIso: string, nowMs = Date.now()): string {
  const diff = new Date(targetIso).getTime() - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return 'Ended';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  if (mins > 0) return `${mins}m ${secs}s left`;
  return `${secs}s left`;
}

export function isMigrationMissingError(err: unknown): boolean {
  const msg = extractErrorText(err).toLowerCase();
  return (
    msg.includes('could not find the function') ||
    msg.includes('does not exist') ||
    msg.includes('42883') ||
    msg.includes('42p01') ||
    msg.includes('pgrst202')
  );
}

function extractErrorText(err: unknown): string {
  if (!err) return '';
  if (typeof err === 'string') return err;
  if (typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    return `${String(rec.code ?? '')} ${String(rec.message ?? '')} ${String(rec.details ?? '')}`;
  }
  return String(err);
}

export function mapCaptionError(err: unknown): string {
  const msg = extractErrorText(err).toLowerCase();
  if (msg.includes('not_authenticated')) return 'Please sign in to join Caption This!';
  if (msg.includes('profile_required')) return 'Finish your profile setup before submitting.';
  if (msg.includes('invalid_caption_length')) return 'Your caption must be between 2 and 240 characters.';
  if (msg.includes('submissions_closed')) return 'Submissions have closed for this competition.';
  if (msg.includes('challenge_not_started')) return 'This challenge has not opened for submissions yet.';
  if (msg.includes('entry_disqualified')) return 'Your entry was disqualified by an administrator.';
  if (msg.includes('voting_not_started')) return 'Voting starts right after submissions close.';
  if (msg.includes('voting_closed')) return 'Voting has ended for this competition.';
  if (msg.includes('cannot_self_vote')) return "You can't vote for your own caption — rally your friends instead!";
  if (msg.includes('already_voted')) return 'You have already voted in this challenge.';
  if (msg.includes('submission_disqualified')) return 'That entry is disqualified and cannot receive votes.';
  if (msg.includes('forbidden')) return 'You do not have permission for that competition or action.';
  if (msg.includes('founder_only')) return 'Only the founder can manage administrator permissions.';
  if (msg.includes('community_required')) return 'Select a community for a Community Caption Competition.';
  if (msg.includes('invalid_title')) return 'Challenge title must be between 3 and 120 characters.';
  if (msg.includes('picture_required')) return 'Please upload or choose a valid challenge picture.';
  if (msg.includes('invalid_deadlines')) {
    return 'Submission deadline must be after start time, and voting deadline must be after submission deadline.';
  }
  if (msg.includes('invalid_points_delta')) return 'Point adjustment must be between -500 and +500 (non-zero).';
  if (msg.includes('reason_required')) return 'Please enter a short audit reason (at least 3 characters).';
  if (msg.includes('invalid_reason')) return 'Please enter a clear report reason (3–300 characters).';
  if (isMigrationMissingError(err)) {
    return 'Caption This! database setup is not applied yet. Run the SQL migration in Supabase to activate live competitions.';
  }
  return 'Something went wrong. Please try again.';
}

function assertConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured yet.');
  }
}

export async function fetchCaptionPermissions(): Promise<CaptionPermissions> {
  assertConfigured();
  const { data, error } = await supabase.rpc('caption_my_permissions');
  if (error) throw error;
  return data as CaptionPermissions;
}

export async function fetchCaptionChallenges(): Promise<CaptionChallenge[]> {
  assertConfigured();
  const { data, error } = await supabase.rpc('caption_get_challenges');
  if (error) throw error;
  return (Array.isArray(data) ? data : []) as CaptionChallenge[];
}

export async function fetchCaptionChallengeDetail(
  challengeId: string
): Promise<CaptionChallengeDetail> {
  assertConfigured();
  const { data, error } = await supabase.rpc('caption_get_challenge_detail', {
    p_challenge_id: challengeId,
  });
  if (error) throw error;
  return data as CaptionChallengeDetail;
}

export async function submitCaptionEntry(
  challengeId: string,
  captionText: string
): Promise<{ submission_id: string; edited: boolean; points_awarded: number }> {
  assertConfigured();
  const { data, error } = await supabase.rpc('caption_submit_caption', {
    p_challenge_id: challengeId,
    p_caption_text: captionText,
  });
  if (error) throw error;
  return data as { submission_id: string; edited: boolean; points_awarded: number };
}

export async function castCaptionVote(
  challengeId: string,
  submissionId: string
): Promise<{ vote_id: string; submission_id: string }> {
  assertConfigured();
  const { data, error } = await supabase.rpc('caption_cast_vote', {
    p_challenge_id: challengeId,
    p_submission_id: submissionId,
  });
  if (error) throw error;
  return data as { vote_id: string; submission_id: string };
}

export async function reportCaptionSubmission(
  submissionId: string,
  reason: string
): Promise<void> {
  assertConfigured();
  const { error } = await supabase.rpc('caption_report_submission', {
    p_submission_id: submissionId,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function fetchCaptionLeaderboards(): Promise<CaptionLeaderboardsBundle> {
  assertConfigured();
  const { data, error } = await supabase.rpc('caption_get_leaderboards');
  if (error) throw error;
  return data as CaptionLeaderboardsBundle;
}

export async function fetchCaptionAdminDashboard(): Promise<CaptionAdminDashboardData> {
  assertConfigured();
  const { data, error } = await supabase.rpc('caption_get_admin_dashboard');
  if (error) throw error;
  return data as CaptionAdminDashboardData;
}

export async function upsertCaptionChallenge(params: {
  challengeId?: string | null;
  title: string;
  description: string;
  imageUrl: string;
  mode: CaptionMode;
  communityId?: string | null;
  startsAt: string;
  submissionDeadline: string;
  votingDeadline: string;
  status: Extract<CaptionChallengeStatus, 'draft' | 'published' | 'paused' | 'closed'>;
}): Promise<string> {
  assertConfigured();
  const { data, error } = await supabase.rpc('caption_upsert_challenge', {
    p_challenge_id: params.challengeId || null,
    p_title: params.title,
    p_description: params.description,
    p_image_url: params.imageUrl,
    p_mode: params.mode,
    p_community_id: params.communityId || null,
    p_starts_at: params.startsAt,
    p_submission_deadline: params.submissionDeadline,
    p_voting_deadline: params.votingDeadline,
    p_status: params.status,
  });
  if (error) throw error;
  return String(data);
}

export async function setCaptionChallengeStatus(
  challengeId: string,
  status: Extract<CaptionChallengeStatus, 'draft' | 'published' | 'paused' | 'closed'>
): Promise<void> {
  assertConfigured();
  const { error } = await supabase.rpc('caption_set_challenge_status', {
    p_challenge_id: challengeId,
    p_status: status,
  });
  if (error) throw error;
}

export async function deleteCaptionChallenge(challengeId: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.rpc('caption_delete_challenge', {
    p_challenge_id: challengeId,
  });
  if (error) throw error;
}

export async function moderateCaptionSubmission(
  submissionId: string,
  action: 'disqualify' | 'reinstate' | 'delete',
  reason: string
): Promise<void> {
  assertConfigured();
  const { error } = await supabase.rpc('caption_moderate_submission', {
    p_submission_id: submissionId,
    p_action: action,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function resolveCaptionReport(
  reportId: string,
  status: 'dismissed' | 'actioned',
  note: string
): Promise<void> {
  assertConfigured();
  const { error } = await supabase.rpc('caption_resolve_report', {
    p_report_id: reportId,
    p_status: status,
    p_note: note,
  });
  if (error) throw error;
}

export async function finalizeCaptionChallenge(
  challengeId: string,
  forceAdmin = true
): Promise<void> {
  assertConfigured();
  const { error } = await supabase.rpc('caption_finalize_challenge', {
    p_challenge_id: challengeId,
    p_force_admin: forceAdmin,
  });
  if (error) throw error;
}

export async function adjustCaptionPoints(params: {
  targetUserId: string;
  deltaPoints: number;
  reason: string;
  challengeId?: string | null;
}): Promise<void> {
  assertConfigured();
  const { error } = await supabase.rpc('caption_adjust_points', {
    p_target_user_id: params.targetUserId,
    p_delta_points: params.deltaPoints,
    p_reason: params.reason,
    p_challenge_id: params.challengeId || null,
  });
  if (error) throw error;
}

export async function manageCaptionAdmin(params: {
  targetUserId: string;
  role: 'global_admin' | 'community_admin' | 'revoke';
  communityId?: string | null;
  canManageAll?: boolean;
}): Promise<void> {
  assertConfigured();
  const { error } = await supabase.rpc('caption_manage_admin', {
    p_target_user_id: params.targetUserId,
    p_role: params.role,
    p_community_id: params.communityId || null,
    p_can_manage_all: Boolean(params.canManageAll),
  });
  if (error) throw error;
}

export async function uploadCaptionChallengeImage(
  _userId: string,
  file: File
): Promise<string> {
  assertConfigured();
  const { src, revoke } = await readFileAsObjectOrDataUrl(file);
  try {
    const img = await loadImageElement(src);

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await compressCanvasToBudget(canvas);
    return uploadMedia(blob, 'post_media', undefined, { fileName: 'caption-challenge.jpg' });
  } finally {
    revoke();
  }
}
