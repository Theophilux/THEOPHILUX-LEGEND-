export type WhatsappVisibility = 'private' | 'friends' | 'everyone';

export interface RelationOption {
  id: string | number;
  label: string;
  emoji: string;
  adult_only: boolean;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio?: string | null;
  county: string | null;
  date_of_birth: string | null;
  relation_id: string | null;
  xp: number;
  is_verified?: boolean;
  is_private?: boolean;
  is_banned?: boolean;
  ring_style?: RingStyle | null;
  custom_title?: string | null;
  created_at?: string;
  relation?: RelationOption | null;
}

export interface Contact {
  user_id: string;
  phone: string | null;
  whatsapp: string | null;
  whatsapp_visibility: WhatsappVisibility;
}

export interface PostMediaItem {
  id?: string;
  url: string;
  kind: 'image' | 'video';
  position?: number;
}

export interface PostTagUser {
  user_id: string;
  username: string;
  display_name?: string;
  avatar_url?: string | null;
  is_verified?: boolean;
}

export interface FeedPost {
  id: string;
  user_id: string;
  class_id?: string | null;
  media_url: string;
  media?: PostMediaItem[] | null;
  caption: string | null;
  location?: string | null;
  is_reel?: boolean;
  comments_off?: boolean;
  hide_likes?: boolean;
  pinned?: boolean;
  is_verified?: boolean;
  saved_by_me?: boolean;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  county: string | null;
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
  audio_title?: string | null;
  audio_artist?: string | null;
  audio_url?: string | null;
  media_type?: 'image' | 'video';
  is_boosted?: boolean;
}

export interface PostComment {
  id: string;
  post_id: string;
  user_id: string;
  parent_id?: string | null;
  body: string;
  created_at: string;
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
  is_verified?: boolean;
  likes_count?: number;
  liked_by_me?: boolean;
  profiles?: {
    username: string;
    avatar_url: string | null;
    is_verified?: boolean;
  } | null;
}

export type NotificationType =
  | 'like'
  | 'comment'
  | 'reply'
  | 'follow'
  | 'follow_request'
  | 'follow_accepted'
  | 'mention'
  | 'tag'
  | 'comment_like'
  | 'dare'
  | 'dare_submitted'
  | 'dare_approved'
  | 'dare_rejected'
  | 'dare_verify'
  | 'message'
  | 'dating_match'
  | 'tournament'
  | 'broadcast';

export type FollowRelationStatus = 'none' | 'following' | 'requested';

export interface RelationshipStatus {
  status: FollowRelationStatus;
  can_view: boolean;
  is_private: boolean;
}

export interface FollowRequestItem {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  requested_at: string;
}

export interface AdminStats {
  total_users: number;
  active_today: number;
  posts_today: number;
  total_posts?: number;
  active_stories?: number;
  total_classes?: number;
  dares_completed: number;
  open_reports: number;
  new_signups_week: number;
  active_dating_profiles: number;
  total_xp: number;
  total_gems?: number;
}

export interface AdminReport {
  id: string;
  reporter_id: string;
  reporter_username?: string | null;
  target_user_id: string | null;
  target_username?: string | null;
  target_display_name?: string | null;
  target_avatar_url?: string | null;
  target_is_banned?: boolean;
  target_is_verified?: boolean;
  post_id: string | null;
  post_caption?: string | null;
  post_media_url?: string | null;
  reason: string;
  status: string;
  created_at: string;
}

export interface AdminUserSearchResult {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  county: string | null;
  xp: number;
  gems?: number;
  email?: string | null;
  ring_style?: RingStyle | null;
  is_verified: boolean;
  is_banned: boolean;
  is_private: boolean;
  bio: string | null;
  custom_title: string | null;
  created_at: string;
}

export interface AdminPostItem {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  media_url: string;
  caption: string | null;
  is_reel: boolean;
  pinned: boolean;
  comments_off: boolean;
  is_boosted: boolean;
  likes_count: number;
  comments_count: number;
  created_at: string;
}

export interface AdminStoryItem {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  media_url: string;
  caption: string | null;
  audience: StoryAudience | string;
  created_at: string;
  expires_at: string;
}

export interface AdminClassItem {
  id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  created_by: string;
  creator_username: string | null;
  member_count: number;
  created_at: string;
}

export interface AdminChallengeItem {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: number;
  xp: number;
  adult_only: boolean;
  completions_count: number;
}

export interface AdminLogEntry {
  id: string;
  admin_id: string;
  admin_username?: string | null;
  action: string;
  target_id: string | null;
  target_username?: string | null;
  note: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  post_id: string | null;
  comment_id: string | null;
  message: string | null;
  is_read: boolean;
  created_at: string;
  actor_id: string;
  actor_username: string;
  actor_name: string | null;
  actor_avatar: string | null;
  actor_verified?: boolean;
  post_thumb: string | null;
  i_follow_actor: boolean;
}

export type ThemePreference = 'dark' | 'light' | 'system';

export interface UserSettings {
  user_id: string;
  theme: ThemePreference;
  notify_likes: boolean;
  notify_comments: boolean;
  notify_follows: boolean;
  notify_mentions: boolean;
  notify_dares: boolean;
  notify_messages?: boolean;
  notify_matches?: boolean;
  notify_tournaments?: boolean;
  show_activity_status: boolean;
}

export interface HashtagItem {
  tag: string;
  uses: number;
}

export type StoryAudience = 'everyone' | 'close_friends';

export interface StoryItem {
  id: string;
  user_id: string;
  media_url: string;
  caption: string | null;
  created_at: string;
  expires_at: string;
  audience?: StoryAudience;
  poll_question?: string | null;
  poll_a?: string | null;
  poll_b?: string | null;
  seen_by_me?: boolean;
  views_count?: number;
  my_reaction?: string | null;
}

export interface StoryGroup {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified?: boolean;
  stories: StoryItem[];
  hasUnviewed: boolean;
  hasCloseFriendsUnviewed?: boolean;
}

export interface StoryViewerItem {
  viewer_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  viewed_at: string;
  emoji: string | null;
}

export interface StoryPollResults {
  a_count: number;
  b_count: number;
  my_choice: 'a' | 'b' | null;
}

export interface HighlightItem {
  id: string;
  highlight_id: string;
  media_url: string;
  caption: string | null;
  position: number;
}

export interface HighlightGroup {
  id: string;
  user_id: string;
  title: string;
  cover_url: string | null;
  items?: HighlightItem[];
}

export interface ProfileStats {
  user_id: string;
  followers_count: number;
  following_count: number;
  posts_count: number;
  i_follow: boolean;
}

export interface PersonSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  county: string | null;
  is_verified?: boolean;
  i_follow?: boolean;
  ring_style?: RingStyle | null;
  custom_title?: string | null;
  is_spotlight?: boolean;
}

export type ConversationLastKind = 'text' | 'photo' | 'voice' | 'post' | 'story';

export interface ConversationInboxItem {
  conversation_id: string;
  is_group: boolean;
  title: string | null;
  last_body: string | null;
  last_kind?: ConversationLastKind | string | null;
  last_sender_id?: string | null;
  last_at: string | null;
  unread_count: number;
  pinned?: boolean;
  muted?: boolean;
  other_user_id: string | null;
  other_username: string | null;
  other_display_name: string | null;
  other_avatar_url: string | null;
  other_is_verified?: boolean;
}

export interface MessageReaction {
  message_id: string;
  user_id: string;
  emoji: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  media_url: string | null;
  reply_to?: string | null;
  audio_url?: string | null;
  audio_seconds?: number | null;
  story_id?: string | null;
  post_id?: string | null;
  edited_at?: string | null;
  created_at: string;
  clientStatus?: 'sending' | 'failed';
  localPreviewUrl?: string;
  pendingBlob?: Blob;
  pendingAudioBlob?: Blob;
  pendingAudioMime?: string;
}

export interface ConversationReadState {
  user_id: string;
  last_read_at: string;
}

export interface PresenceRow {
  user_id: string;
  last_seen_at: string;
}

export interface ChatMemberProfile {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified?: boolean;
}

export interface ClassItem {
  id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  created_by: string;
  conversation_id: string | null;
  member_count: number;
  is_member: boolean;
}

export interface ClassMemberItem {
  user_id: string;
  role: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface SignUpFormData {
  email: string;
  password: string;
  confirmPassword: string;
  displayName: string;
  username: string;
  dateOfBirth: string;
  county: string;
  isAdult: boolean;
  relationId: string;
  relationOption: RelationOption | null;
  avatarBlob: Blob | null;
  avatarPreviewUrl: string | null;
  countryCode: string;
  phoneRaw: string;
  phoneNormalized: string;
  sameAsPhone: boolean;
  whatsappCountryCode: string;
  whatsappRaw: string;
  whatsappNormalized: string;
  whatsappVisibility: WhatsappVisibility;
  agreedToTerms: boolean;
}

export interface ChallengeStatus {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: number;
  xp: number;
  adult_only: boolean;
  completed: boolean;
  completions_count: number;
}

export interface ChallengeSubmissionRow {
  challenge_id: string;
  user_id?: string;
  post_id?: string | null;
  note?: string | null;
  created_at: string;
}

export type AssignmentStatus =
  | 'pending'
  | 'accepted'
  | 'submitted'
  | 'completed'
  | 'rejected'
  | 'declined';

export interface AssignmentItem {
  id: string;
  challenge_id: string;
  status: AssignmentStatus;
  message: string | null;
  due_at: string | null;
  created_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  completed_at: string | null;
  review_note: string | null;
  attempts: number;
  self_requested: boolean;
  proof_url: string | null;
  proof_note: string | null;
  post_id: string | null;
  title: string;
  description: string | null;
  category: string;
  xp: number;
  difficulty: number;
  from_user: string;
  from_username: string;
  from_name: string | null;
  from_avatar: string | null;
  to_user: string;
  to_username: string;
  to_name: string | null;
  to_avatar: string | null;
}

export interface LeaderboardEntry {
  pos: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  points: number;
  xp?: number;
}

export interface GameItem {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  best_score?: number | null;
}

export type GamePromptKind = 'truth' | 'dare' | 'wyr' | 'emoji' | 'sheng';

export interface GamePromptItem {
  id: string;
  game_id: string;
  kind: GamePromptKind;
  prompt: string;
  options: string[] | null;
  answer: string | null;
}

export interface GameLeaderboardEntry {
  pos: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  best_score: number;
}

export type DatingGender = 'man' | 'woman';
export type DatingIntent = 'relationship' | 'casual_dating' | 'friends_first' | 'not_sure';

export interface DatingProfile {
  user_id: string;
  is_active: boolean;
  gender: DatingGender;
  show_me: DatingGender[];
  intent: DatingIntent;
  headline: string;
  about: string;
  interests: string[];
  photos: string[];
  min_age: number;
  max_age: number;
  same_county_only: boolean;
}

export interface DatingCandidate {
  user_id: string;
  username: string;
  display_name: string;
  age_years: number;
  county: string | null;
  headline: string | null;
  about: string | null;
  interests: string[];
  photos: string[];
  intent: DatingIntent | string | null;
  avatar_url: string | null;
  super_liked_me: boolean;
}

export interface DatingMatch {
  match_id: string;
  convo: string;
  matched_at: string;
  other_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  headline: string | null;
  photo: string | null;
  age_years: number | null;
}

export interface LoungeMember {
  user_id: string;
  username: string;
  display_name: string;
  age_years: number;
  county: string | null;
  bio: string | null;
  headline: string | null;
  about: string | null;
  interests: string[];
  photos: string[];
  intent: DatingIntent | string | null;
  gender: DatingGender | null;
  avatar_url: string | null;
  has_dating_profile: boolean;
  is_verified: boolean;
  last_seen_at: string | null;
  created_at?: string | null;
}

export interface LoungeWaveItem {
  id: string;
  direction: 'received' | 'sent';
  actor_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  county?: string | null;
  age_years?: number | null;
  is_verified: boolean;
  message: string | null;
  status: 'pending' | 'accepted' | 'dismissed';
  created_at: string;
  is_read: boolean;
}

export interface BlockedUserItem {
  blocked_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export type RingStyle = 'gold' | 'fire' | 'neon' | 'rainbow';

export type ShopItemKind = 'boost' | 'consumable' | 'cosmetic';

export interface WalletData {
  gems: number;
  xp: number;
  level: number;
  discount_pct: number;
  daily_streak: number;
  can_claim_daily: boolean;
  dating_boost_until: string | null;
  spotlight_until: string | null;
  see_likes_until: string | null;
  rewind_tokens: number;
  ring_style: RingStyle | null;
  custom_title: string | null;
  owned: string[];
}

export interface ClaimDailyResult {
  gems_gained: number;
  streak: number;
  already_claimed: boolean;
}

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  emoji: string;
  price: number;
  kind: ShopItemKind;
  adult_only: boolean;
  min_level: number;
  sort: number;
}

export interface GemLedgerEntry {
  id?: string;
  amount: number;
  reason: string;
  created_at: string;
}

export interface ProfileStyleInfo {
  ring_style: RingStyle | null;
  custom_title: string | null;
}

export interface DatingLikeMeItem {
  user_id: string;
  username: string;
  display_name: string;
  age_years: number;
  county: string | null;
  photo: string | null;
  super_like: boolean;
  liked_at: string;
}

export interface PeopleDirectoryItem {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  county: string | null;
  xp?: number;
  is_verified?: boolean;
  i_follow?: boolean;
  ring_style?: RingStyle | null;
  custom_title?: string | null;
  is_spotlight?: boolean;
}



