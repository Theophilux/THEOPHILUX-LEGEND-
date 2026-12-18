export type CaptionMode = 'daily' | 'weekly' | 'friends' | 'community' | 'special';
export type CaptionChallengeStatus = 'draft' | 'published' | 'paused' | 'closed' | 'completed';
export type CaptionLifecyclePhase =
  | 'draft'
  | 'paused'
  | 'upcoming'
  | 'submissions_open'
  | 'voting_open'
  | 'voting_ended'
  | 'completed';

export interface CaptionWinnerSummary {
  user_id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
  caption_text: string;
  votes_count: number;
}

export interface CaptionChallenge {
  id: string;
  game_id?: string | number | null;
  image_url: string;
  title: string;
  description: string;
  mode: CaptionMode;
  status: CaptionChallengeStatus;
  community_id: string | null;
  community_name?: string | null;
  created_by?: string;
  starts_at: string;
  submission_deadline: string;
  voting_deadline: string;
  winners_announced_at: string | null;
  created_at?: string;
  can_manage: boolean;
  can_view_all_captions?: boolean;
  submissions_count?: number;
  votes_count?: number;
  my_submission_id?: string | null;
  my_vote_submission_id?: string | null;
  winner?: CaptionWinnerSummary | null;
}

export interface CaptionSubmission {
  id: string;
  challenge_id: string;
  user_id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
  caption_text: string;
  votes_count: number;
  is_disqualified: boolean;
  disqualified_reason: string | null;
  created_at: string;
  updated_at: string;
  is_mine: boolean;
  voted_by_me: boolean;
}

export interface CaptionResultEntry {
  rank: number;
  submission_id: string;
  user_id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
  caption_text: string;
  votes_count: number;
  bonus_points: number;
}

export interface CaptionReportItem {
  id: string;
  challenge_id?: string;
  challenge_title?: string;
  submission_id: string;
  caption_text: string;
  author_username: string;
  reporter_username: string;
  reason: string;
  status: 'pending' | 'dismissed' | 'actioned';
  created_at: string;
}

export interface CaptionChallengeDetail {
  challenge: CaptionChallenge;
  submissions: CaptionSubmission[];
  results: CaptionResultEntry[];
  reports: CaptionReportItem[];
}

export interface CaptionPermissions {
  is_founder: boolean;
  is_global_admin: boolean;
  is_community_admin: boolean;
  manageable_communities: Array<{ id: string; name: string }>;
}

export interface CaptionLeaderboardPerson {
  user_id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
  points: number;
}

export interface CaptionCommunityLeaderboardEntry {
  community_id: string;
  community_name: string;
  cover_url: string | null;
  points: number;
  players_count: number;
}

export interface CaptionChampionEntry {
  user_id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
  wins: number;
  podiums: number;
  votes: number;
}

export interface CaptionBadge {
  code: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlocked_at: string | null;
}

export interface CaptionLeaderboardsBundle {
  my_points: number;
  weekly_leaderboard: CaptionLeaderboardPerson[];
  all_time_leaderboard: CaptionLeaderboardPerson[];
  community_leaderboard: CaptionCommunityLeaderboardEntry[];
  weekly_champions: CaptionChampionEntry[];
  all_time_champions: CaptionChampionEntry[];
  badges: CaptionBadge[];
}

export interface CaptionAdminEntry {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: 'founder' | 'global_admin' | 'community_admin';
  community_id: string | null;
  community_name: string | null;
  can_manage_all: boolean;
  created_at: string;
}

export interface CaptionAuditLogEntry {
  id: string;
  actor_username: string;
  target_username: string | null;
  challenge_title: string | null;
  action: string;
  delta_points: number | null;
  reason: string;
  created_at: string;
}

export interface CaptionPictureItem {
  id: string;
  image_url: string;
  title: string;
  created_at: string;
}

export interface CaptionAdminDashboardData {
  reports: CaptionReportItem[];
  audit_logs: CaptionAuditLogEntry[];
  admins: CaptionAdminEntry[];
  pictures: CaptionPictureItem[];
}
