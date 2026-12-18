import {
  Archive,
  ArrowLeft,
  Ban,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Film,
  Flag,
  Grid3X3,
  Layers,
  Lock,
  MapPin,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Pin,
  Play,
  QrCode,
  Settings as SettingsIcon,
  Share2,
  Star,
  Tag,
  UserCheck,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { AvatarRing } from '../components/AvatarRing';
import { BottomNav } from '../components/BottomNav';
import { Chip } from '../components/Chip';
import { CommentsSheet } from '../components/CommentsSheet';
import { GradientButton } from '../components/GradientButton';
import { LevelBadge } from '../components/LevelBadge';
import { MobileShell } from '../components/MobileShell';
import { PostCard } from '../components/PostCard';
import { RichText } from '../components/RichText';
import { CloseFriendsManager } from '../components/stories/CloseFriendsManager';
import { HighlightsRow } from '../components/stories/HighlightsRow';
import { TextInput } from '../components/TextInput';
import { TitleChip } from '../components/TitleChip';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { useAuth } from '../hooks/useAuth';
import { usePostMusicMap } from '../hooks/useContentMusic';
import { notifyInboxRefresh } from '../hooks/useConversations';
import { useIsAdultUser } from '../hooks/useDating';
import {
  cancelFollowRequestRpc,
  fetchRelationshipStatus,
  followUserRpc,
  getFriendlyFollowError,
  unfollowUser,
} from '../hooks/useFollow';
import { seedProfileStyles, useProfileStyle } from '../hooks/useProfileStyles';
import { isFounderIdentity, useSuperProgress } from '../hooks/useSuperPerks';
import { getSuperPerkById } from '../lib/superPerks';
import { useToast } from '../hooks/useToast';
import { buildAppShareUrl } from '../lib/cache';
import { deleteMedia } from '../lib/mediaDelete';
import { fetchCaptionPermissions } from '../lib/captionThis';
import {
  cropAndCompressSquareAvatar,
  isImageFile,
  readFileAsObjectOrDataUrl,
} from '../lib/imageUtils';
import { ensureFreshSessionUserId, MediaUploadError } from '../lib/mediaUpload';
import { getBadgesForCount } from '../lib/levels';
import {
  getSeedFeedPostsForUser,
  getSeedFollowList,
  getSeedProfileStats,
  getSeedUserRecord,
  isSeedUserId,
  toSeedProfile,
} from '../lib/seedUsers200';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  FeedPost,
  FollowRelationStatus,
  PersonSummary,
  Profile,
  ProfileStats,
  RelationOption,
  RelationshipStatus,
} from '../lib/types';

type ProfileTab = 'posts' | 'reels' | 'tagged' | 'saved';

const FEED_POST_SELECT =
  'id, user_id, class_id, media_url, media, caption, location, is_reel, comments_off, hide_likes, pinned, is_verified, saved_by_me, created_at, username, display_name, avatar_url, county, likes_count, comments_count, liked_by_me';

const REPORT_REASONS = [
  'Spam or fake account',
  'Harassment or bullying',
  'Inappropriate profile or posts',
  'Impersonation',
  'Something else',
] as const;

function getAdminStartupFollowerBoost(): number {
  const key = 'tc_admin_startup_followers_v1';
  try {
    const saved = window.localStorage.getItem(key);
    if (saved) {
      const n = Number(saved);
      if (Number.isFinite(n) && n >= 10200 && n < 10300) return n;
    }
    const generated = 10200 + Math.floor(Math.random() * 90) + 10;
    window.localStorage.setItem(key, String(generated));
    return generated;
  } catch {
    return 10237;
  }
}

export function Profile() {
  const { userId: paramUserId } = useParams<{ userId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const { user, isOwner, refreshProfile } = useAuth();
  const userId = user?.id ?? null;
  const { ready: adultReady, isAdult } = useIsAdultUser();
  const { showToast } = useToast();

  const targetUserId = paramUserId || userId || '';
  const isOwnProfile = Boolean(userId && targetUserId === userId);
  const [hasAdminAccess, setHasAdminAccess] = useState(isOwner);
  const targetSuperProgress = useSuperProgress(targetUserId || null, {
    isFounder: isFounderIdentity({
      isOwner: isOwnProfile && isOwner,
      username: isOwnProfile && isOwner ? 'theophilux' : undefined,
    }),
  });
  const activeProfileTheme = getSuperPerkById(targetSuperProgress?.active_profile_theme);
  const activeSuperBadge = getSuperPerkById(targetSuperProgress?.active_super_badge);

  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    initialTabParam === 'saved' && isOwnProfile
      ? 'saved'
      : initialTabParam === 'reels'
      ? 'reels'
      : initialTabParam === 'tagged'
      ? 'tagged'
      : 'posts'
  );

  useEffect(() => {
    if (searchParams.get('tab') === 'saved' && isOwnProfile) {
      setActiveTab('saved');
    }
  }, [isOwnProfile, searchParams]);

  useEffect(() => {
    if (!isOwnProfile || !userId || !isSupabaseConfigured) {
      setHasAdminAccess(false);
      return;
    }
    if (isOwner) setHasAdminAccess(true);
    let active = true;
    fetchCaptionPermissions()
      .then((p) => {
        if (active) {
          setHasAdminAccess(
            isOwner || p.is_founder || p.is_global_admin || p.is_community_admin
          );
        }
      })
      .catch(() => {
        if (active) setHasAdminAccess(isOwner);
      });
    return () => {
      active = false;
    };
  }, [isOwnProfile, isOwner, userId]);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [relation, setRelation] = useState<RelationOption | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [taggedPosts, setTaggedPosts] = useState<FeedPost[]>([]);
  const [savedPosts, setSavedPosts] = useState<FeedPost[]>([]);
  const [tabLoading, setTabLoading] = useState(false);

  const [completedChallengesCount, setCompletedChallengesCount] = useState<number>(0);
  const [whatsappNumber, setWhatsappNumber] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSeedFallback, setIsSeedFallback] = useState(false);

  const [relStatus, setRelStatus] = useState<RelationshipStatus>({
    status: 'none',
    can_view: true,
    is_private: false,
  });
  const [followBusy, setFollowBusy] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [ownMenuOpen, setOwnMenuOpen] = useState(false);
  const [closeFriendsOpen, setCloseFriendsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [actionBusy, setActionBusy] = useState(false);

  // Share Profile + QR modal
  const [shareProfileOpen, setShareProfileOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedProfileLink, setCopiedProfileLink] = useState(false);

  // Followers / Following sheet
  const [listSheetType, setListSheetType] = useState<'followers' | 'following' | null>(null);
  const [listPeople, setListPeople] = useState<PersonSummary[]>([]);
  const [listFollowStatus, setListFollowStatus] = useState<Record<string, FollowRelationStatus>>({});
  const [listLoading, setListLoading] = useState(false);

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editAvatarBlob, setEditAvatarBlob] = useState<Blob | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const editFileRef = useRef<HTMLInputElement>(null);

  // Post viewer modal
  const [viewerPostId, setViewerPostId] = useState<string | null>(() => searchParams.get('post'));
  const [activeCommentsPost, setActiveCommentsPost] = useState<FeedPost | null>(null);
  const viewerItemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const loadProfileData = useCallback(async () => {
    if (!targetUserId) {
      setLoading(false);
      return;
    }

    const loadSeedFallback = () => {
      const seedProf = toSeedProfile(targetUserId);
      if (!seedProf) return false;
      const seedRec = getSeedUserRecord(targetUserId);
      const seedPosts = getSeedFeedPostsForUser(targetUserId);
      const seedStats = getSeedProfileStats(targetUserId);
      setIsSeedFallback(true);
      setProfile(seedProf);
      setRelation(seedProf.relation ?? null);
      setStats({ ...seedStats, posts_count: seedPosts.length });
      setPosts(seedPosts);
      setCompletedChallengesCount((seedRec?.num ?? 1) % 6);
      setWhatsappNumber(seedRec?.whatsapp ?? null);
      setRelStatus({ status: 'none', can_view: true, is_private: false });
      seedProfileStyles([
        {
          id: seedProf.id,
          ring_style: seedProf.ring_style,
          custom_title: seedProf.custom_title,
        },
      ]);
      return true;
    };

    if (!isSupabaseConfigured) {
      if (!loadSeedFallback()) {
        setError('This profile could not be found.');
      }
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setIsSeedFallback(false);

    try {
      const [profileRes, statsRes, postsRes, submissionsRes, relRes] = await Promise.all([
        supabase
          .from('profiles')
          .select(
            'id, username, display_name, avatar_url, bio, county, relation_id, xp, is_verified, is_private, ring_style, custom_title'
          )
          .eq('id', targetUserId)
          .maybeSingle(),
        supabase
          .from('profile_stats')
          .select('user_id, followers_count, following_count, posts_count, i_follow')
          .eq('user_id', targetUserId)
          .maybeSingle(),
        supabase
          .from('feed_posts')
          .select(FEED_POST_SELECT)
          .eq('user_id', targetUserId)
          .order('created_at', { ascending: false }),
        supabase
          .from('challenge_submissions')
          .select('challenge_id', { count: 'exact', head: true })
          .eq('user_id', targetUserId),
        !isOwnProfile && userId
          ? fetchRelationshipStatus(targetUserId).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (profileRes.error) throw profileRes.error;
      if (!profileRes.data) {
        if (loadSeedFallback()) {
          setLoading(false);
          return;
        }
        setError('This profile could not be found.');
        setLoading(false);
        return;
      }

      const loadedProfile = profileRes.data as Profile;
      setProfile(loadedProfile);
      seedProfileStyles([
        {
          id: loadedProfile.id,
          ring_style: loadedProfile.ring_style,
          custom_title: loadedProfile.custom_title,
        },
      ]);

      const nextStats: ProfileStats = (statsRes.data as ProfileStats | null) ?? {
        user_id: targetUserId,
        followers_count: 0,
        following_count: 0,
        posts_count: (postsRes.data ?? []).length,
        i_follow: false,
      };
      setStats(nextStats);

      if (isOwnProfile) {
        setRelStatus({
          status: 'none',
          can_view: true,
          is_private: Boolean(loadedProfile.is_private),
        });
      } else if (relRes) {
        setRelStatus({
          status: relRes.status,
          can_view: relRes.can_view,
          is_private: relRes.is_private || Boolean(loadedProfile.is_private),
        });
      } else {
        const isPriv = Boolean(loadedProfile.is_private);
        setRelStatus({
          status: nextStats.i_follow ? 'following' : 'none',
          can_view: !isPriv || nextStats.i_follow,
          is_private: isPriv,
        });
      }

      if (loadedProfile.relation_id) {
        const { data: relData } = await supabase
          .from('relation_options')
          .select('id, label, emoji, adult_only')
          .eq('id', loadedProfile.relation_id)
          .maybeSingle();
        setRelation((relData as RelationOption | null) ?? null);
      } else {
        setRelation(null);
      }

      setPosts((postsRes.data ?? []) as FeedPost[]);
      setCompletedChallengesCount(Math.max(0, Number(submissionsRes.count ?? 0) || 0));

      const { data: contactRow } = await supabase
        .from('contacts')
        .select('whatsapp')
        .eq('user_id', targetUserId)
        .maybeSingle();

      const rawWa = contactRow?.whatsapp ? String(contactRow.whatsapp).trim() : '';
      setWhatsappNumber(rawWa || null);
    } catch {
      if (!loadSeedFallback()) {
        setError('Could not load this profile right now.');
      }
    } finally {
      setLoading(false);
    }
  }, [isOwnProfile, targetUserId, userId]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  // Open edit modal if navigated from Settings -> Edit profile (?edit=1)
  useEffect(() => {
    if (searchParams.get('edit') === '1' && isOwnProfile && profile && !loading) {
      setEditDisplayName(profile.display_name || '');
      setEditBio(profile.bio || '');
      setEditWhatsapp(whatsappNumber || '');
      setEditAvatarBlob(null);
      setEditAvatarPreview(profile.avatar_url);
      setEditOpen(true);
    }
  }, [isOwnProfile, loading, profile, searchParams, whatsappNumber]);

  // Fetch Tagged or Saved tabs when activated
  useEffect(() => {
    if (!targetUserId || !isSupabaseConfigured) return;
    if (!isOwnProfile && relStatus.is_private && !relStatus.can_view) return;

    if (activeTab === 'tagged') {
      let cancelled = false;
      setTabLoading(true);
      (async () => {
        try {
          const { data } = await supabase.rpc('tagged_posts', {
            uid: targetUserId,
            lim: 36,
            skip: 0,
          });
          if (!cancelled && Array.isArray(data)) {
            setTaggedPosts(data as FeedPost[]);
          }
        } finally {
          if (!cancelled) setTabLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    if (activeTab === 'saved' && isOwnProfile) {
      let cancelled = false;
      setTabLoading(true);
      (async () => {
        try {
          const { data } = await supabase.rpc('saved_posts_list', { lim: 36, skip: 0 });
          if (!cancelled && Array.isArray(data)) {
            setSavedPosts(data as FeedPost[]);
          }
        } finally {
          if (!cancelled) setTabLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }
  }, [activeTab, isOwnProfile, relStatus.can_view, relStatus.is_private, targetUserId]);

  // Generate QR code when Share Profile opens
  const profileShareUrl = buildAppShareUrl(`/profile/${targetUserId}`);
  useEffect(() => {
    if (loading) return;
    if (searchParams.get('section') === 'highlights') {
      window.setTimeout(() => {
        document
          .getElementById('profile-highlights')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  }, [loading, searchParams]);
  useEffect(() => {
    if (!shareProfileOpen || !targetUserId) return;
    QRCode.toDataURL(profileShareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#111118', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(null));
  }, [profileShareUrl, shareProfileOpen, targetUserId]);

  useEffect(() => {
    if (!viewerPostId) return;
    const timer = window.setTimeout(() => {
      viewerItemRefs.current[viewerPostId]?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [viewerPostId]);

  // Pinned posts first in Posts grid
  const sortedPosts = useMemo(() => {
    return [...posts].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [posts]);

  const reelPosts = useMemo(() => {
    return posts.filter((p) => Boolean(p.is_reel));
  }, [posts]);

  const activeGridPosts = useMemo(() => {
    if (activeTab === 'reels') return reelPosts;
    if (activeTab === 'tagged') return taggedPosts;
    if (activeTab === 'saved') return savedPosts;
    return sortedPosts;
  }, [activeTab, reelPosts, savedPosts, sortedPosts, taggedPosts]);

  const viewerPostIds = useMemo(
    () => (viewerPostId ? activeGridPosts.map((p) => p.id) : []),
    [activeGridPosts, viewerPostId]
  );
  const {
    musicMap: viewerMusicMap,
    refreshPostMusic,
    removePostMusicLocal,
  } = usePostMusicMap(viewerPostIds);

  const handleToggleFollow = async () => {
    if (!user || !profile || !stats || isOwnProfile || followBusy) return;

    if (isSeedFallback || !isSupabaseConfigured) {
      const nextFollowing = relStatus.status !== 'following';
      setRelStatus({ ...relStatus, status: nextFollowing ? 'following' : 'none', can_view: true });
      setStats({
        ...stats,
        i_follow: nextFollowing,
        followers_count: Math.max(0, stats.followers_count + (nextFollowing ? 1 : -1)),
      });
      showToast(
        nextFollowing ? `Following @${profile.username} 💜` : `Unfollowed @${profile.username}`,
        'info'
      );
      return;
    }

    const prevStats = stats;
    const prevRel = relStatus;
    setFollowBusy(true);

    try {
      if (relStatus.status === 'requested') {
        setRelStatus({ ...relStatus, status: 'none' });
        await cancelFollowRequestRpc(profile.id);
        showToast('Follow request cancelled', 'info');
      } else if (relStatus.status === 'following' || stats.i_follow) {
        setRelStatus({
          ...relStatus,
          status: 'none',
          can_view: !relStatus.is_private,
        });
        setStats({
          ...stats,
          i_follow: false,
          followers_count: Math.max(0, stats.followers_count - 1),
        });
        await unfollowUser(user.id, profile.id);
      } else {
        const resultStatus = await followUserRpc(profile.id);
        if (resultStatus === 'requested') {
          setRelStatus({ ...relStatus, status: 'requested' });
          setStats({ ...stats, i_follow: false });
          showToast('Follow request sent 🔒', 'info');
        } else {
          setRelStatus({ ...relStatus, status: 'following', can_view: true });
          setStats({
            ...stats,
            i_follow: true,
            followers_count: stats.followers_count + 1,
          });
          if (!prevRel.can_view) {
            void loadProfileData();
          }
        }
      }
    } catch (err) {
      setStats(prevStats);
      setRelStatus(prevRel);
      showToast(getFriendlyFollowError(err), 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleMessageUser = async () => {
    if (!user || !profile || isOwnProfile || messageBusy || !isSupabaseConfigured) return;
    if (isSeedFallback) {
      showToast('Run the Seed 200 SQL in Admin -> Seed 200 to unlock live DMs with this member.', 'info');
      return;
    }

    setMessageBusy(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('get_or_create_dm', {
        other: profile.id,
      });
      if (rpcErr) throw rpcErr;
      if (!data) throw new Error('No conversation id returned');

      notifyInboxRefresh();
      navigate(`/chats/${String(data)}`);
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message).toLowerCase()
          : '';

      if (msg.includes('not_allowed')) {
        showToast('You can message this person once you follow each other 💛', 'info');
      } else if (msg.includes('blocked')) {
        showToast("You can't message this person.", 'error');
      } else {
        showToast('Could not start chat right now. Please try again.', 'error');
      }
    } finally {
      setMessageBusy(false);
    }
  };

  const openFollowList = async (type: 'followers' | 'following') => {
    if (!targetUserId || !user) return;
    if (!isOwnProfile && relStatus.is_private && !relStatus.can_view) {
      showToast('This account is private 🔒. Follow to see their connections.', 'info');
      return;
    }
    setListSheetType(type);
    setListLoading(true);
    setListPeople([]);

    if (isSeedFallback || !isSupabaseConfigured) {
      const seedList = getSeedFollowList(targetUserId, type);
      setListPeople(seedList);
      setListLoading(false);
      return;
    }

    try {
      const columnToSelect = type === 'followers' ? 'follower_id' : 'following_id';
      const filterColumn = type === 'followers' ? 'following_id' : 'follower_id';

      const { data: followRows, error: fErr } = await supabase
        .from('follows')
        .select(columnToSelect)
        .eq(filterColumn, targetUserId);

      if (fErr) throw fErr;

      const ids = (followRows ?? []).map((r) => String((r as Record<string, unknown>)[columnToSelect]));
      if (ids.length === 0) {
        if (isSeedUserId(targetUserId)) {
          setListPeople(getSeedFollowList(targetUserId, type));
        } else {
          setListPeople([]);
        }
        return;
      }

      const [{ data: profilesData }, { data: myFollowingRows }] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, county, is_verified')
          .in('id', ids),
        supabase.from('follows').select('following_id').eq('follower_id', user.id),
      ]);

      const myFollowingSet = new Set((myFollowingRows ?? []).map((r) => String(r.following_id)));
      const nextMap: Record<string, FollowRelationStatus> = {};
      const mapped = ((profilesData ?? []) as PersonSummary[]).map((p) => {
        const following = myFollowingSet.has(p.id);
        nextMap[p.id] = following ? 'following' : 'none';
        return { ...p, i_follow: following };
      });
      setListFollowStatus(nextMap);
      setListPeople(mapped);
    } catch {
      if (isSeedUserId(targetUserId)) {
        setListPeople(getSeedFollowList(targetUserId, type));
      } else {
        showToast('Could not load list right now.', 'error');
      }
    } finally {
      setListLoading(false);
    }
  };

  const handleToggleFollowInList = async (person: PersonSummary) => {
    if (!user || person.id === user.id || !isSupabaseConfigured) return;
    const prevStatus: FollowRelationStatus =
      listFollowStatus[person.id] ?? (person.i_follow ? 'following' : 'none');

    try {
      if (prevStatus === 'requested') {
        setListFollowStatus((prev) => ({ ...prev, [person.id]: 'none' }));
        await cancelFollowRequestRpc(person.id);
      } else if (prevStatus === 'following') {
        setListFollowStatus((prev) => ({ ...prev, [person.id]: 'none' }));
        setListPeople((prev) =>
          prev.map((p) => (p.id === person.id ? { ...p, i_follow: false } : p))
        );
        await unfollowUser(user.id, person.id);
        if (isOwnProfile && listSheetType === 'following' && stats) {
          setStats({
            ...stats,
            following_count: Math.max(0, stats.following_count - 1),
          });
        }
      } else {
        setListFollowStatus((prev) => ({ ...prev, [person.id]: 'following' }));
        const nextStatus = await followUserRpc(person.id);
        setListFollowStatus((prev) => ({ ...prev, [person.id]: nextStatus }));
        setListPeople((prev) =>
          prev.map((p) => (p.id === person.id ? { ...p, i_follow: nextStatus === 'following' } : p))
        );
        if (nextStatus === 'following' && isOwnProfile && listSheetType === 'following' && stats) {
          setStats({
            ...stats,
            following_count: stats.following_count + 1,
          });
        }
      }
    } catch (err) {
      setListFollowStatus((prev) => ({ ...prev, [person.id]: prevStatus }));
      setListPeople((prev) =>
        prev.map((p) =>
          p.id === person.id ? { ...p, i_follow: prevStatus === 'following' } : p
        )
      );
      showToast(getFriendlyFollowError(err), 'error');
    }
  };

  const handleOpenEdit = () => {
    if (!profile) return;
    setEditDisplayName(profile.display_name || '');
    setEditBio(profile.bio || '');
    setEditWhatsapp(whatsappNumber || '');
    setEditAvatarBlob(null);
    setEditAvatarPreview(profile.avatar_url);
    setEditOpen(true);
  };

  const handleEditAvatarPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isImageFile(file)) {
      showToast('Choose a JPG, PNG, or WebP image.', 'error');
      return;
    }

    try {
      const { src, revoke } = await readFileAsObjectOrDataUrl(file);
      try {
        const { blob, previewUrl } = await cropAndCompressSquareAvatar(src);
        setEditAvatarBlob(blob);
        setEditAvatarPreview(previewUrl);
      } finally {
        revoke();
      }
    } catch (err) {
      console.error('UPLOAD_ERROR', err);
      showToast('Could not prepare that image.', 'error');
    }
  };

  const handleSaveProfile = async () => {
    if (!user || !profile || !isSupabaseConfigured) return;
    const cleanName = editDisplayName.trim();
    if (cleanName.length < 2) {
      showToast('Display name needs at least 2 characters.', 'warning');
      return;
    }

    setSavingProfile(true);
    try {
      let nextAvatarUrl = profile.avatar_url;

      if (editAvatarBlob) {
        const freshUserId = await ensureFreshSessionUserId(false);
        const path = `${freshUserId}/avatar.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from('avatars')
          .upload(path, editAvatarBlob, { upsert: true, contentType: 'image/jpeg' });
        if (uploadErr) throw uploadErr;

        const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
        nextAvatarUrl = `${urlData.publicUrl}?t=${Date.now()}`;
      }

      const { error: updateErr } = await supabase
        .from('profiles')
        .update({
          display_name: cleanName,
          bio: editBio.trim() || null,
          avatar_url: nextAvatarUrl,
        })
        .eq('id', user.id);

      if (updateErr) throw updateErr;

      const cleanWa = editWhatsapp.trim();
      if (cleanWa !== (whatsappNumber || '')) {
        await supabase.from('contacts').upsert(
          {
            user_id: user.id,
            whatsapp: cleanWa || null,
          },
          { onConflict: 'user_id' }
        );
      }

      await refreshProfile();
      await loadProfileData();
      setEditOpen(false);
      showToast('Profile updated! ✨', 'success');
    } catch (err) {
      console.error('UPLOAD_ERROR', err);
      showToast(
        err instanceof MediaUploadError
          ? err.message
          : 'Could not save your changes right now.',
        'error'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBlockUser = async () => {
    if (!user || !profile || isOwnProfile || !isSupabaseConfigured) return;
    setActionBusy(true);
    try {
      const { error: blockErr } = await supabase.from('blocks').insert({
        blocker_id: user.id,
        blocked_id: profile.id,
      });
      if (blockErr && !String(blockErr.message).toLowerCase().includes('duplicate')) {
        throw blockErr;
      }
      setMenuOpen(false);
      showToast(`Blocked @${profile.username}`, 'info');
      navigate('/home', { replace: true });
    } catch {
      showToast('Could not block user right now.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!user || !profile || isOwnProfile || !isSupabaseConfigured) return;
    setActionBusy(true);
    try {
      const { error: repErr } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: profile.id,
        reason: reportReason,
      });
      if (repErr) throw repErr;
      setReportOpen(false);
      showToast('Report submitted. Thanks for keeping the vibe safe.', 'success');
    } catch {
      showToast('Could not send report right now.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handlePostToggleLike = async (postId: string) => {
    if (!user) return;
    const target = activeGridPosts.find((p) => p.id === postId);
    if (!target) return;

    const nextLiked = !target.liked_by_me;
    const applyPatch = (list: FeedPost[]) =>
      list.map((p) =>
        p.id === postId
          ? {
              ...p,
              liked_by_me: nextLiked,
              likes_count: Math.max(0, p.likes_count + (nextLiked ? 1 : -1)),
            }
          : p
      );

    setPosts(applyPatch);
    setTaggedPosts(applyPatch);
    setSavedPosts(applyPatch);

    if (isSeedFallback || !isSupabaseConfigured) return;

    try {
      if (nextLiked) {
        const { error: lErr } = await supabase
          .from('post_likes')
          .insert({ post_id: postId, user_id: user.id });
        if (lErr) throw lErr;
      } else {
        const { error: uErr } = await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id);
        if (uErr) throw uErr;
      }
    } catch {
      showToast('Could not update like right now.', 'error');
    }
  };

  const handlePostToggleSave = async (postId: string) => {
    if (!user || !isSupabaseConfigured) return;
    const target = activeGridPosts.find((p) => p.id === postId);
    if (!target) return;

    const nextSaved = !target.saved_by_me;
    const applyPatch = (list: FeedPost[]) =>
      list.map((p) => (p.id === postId ? { ...p, saved_by_me: nextSaved } : p));

    setPosts(applyPatch);
    setTaggedPosts(applyPatch);
    if (!nextSaved) {
      setSavedPosts((prev) => prev.filter((p) => p.id !== postId));
    }

    try {
      if (nextSaved) {
        await supabase.from('saved_posts').insert({ user_id: user.id, post_id: postId });
        showToast('Saved to bookmarks 🔖', 'success');
      } else {
        await supabase.from('saved_posts').delete().eq('user_id', user.id).eq('post_id', postId);
        showToast('Removed from saved', 'info');
      }
    } catch {
      showToast('Could not update saved state.', 'error');
    }
  };

  const handlePostUpdated = (postId: string, patch: Partial<FeedPost>) => {
    const applyPatch = (list: FeedPost[]) =>
      list.map((p) => (p.id === postId ? { ...p, ...patch } : p));
    setPosts(applyPatch);
    setTaggedPosts(applyPatch);
    setSavedPosts(applyPatch);
  };

  const handleDeletePost = async (postId: string) => {
    if (!user || !isSupabaseConfigured) return;
    const prevPosts = posts;
    const targetPost =
      prevPosts.find((p) => p.id === postId) || savedPosts.find((p) => p.id === postId);
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setSavedPosts((prev) => prev.filter((p) => p.id !== postId));
    if (stats) {
      setStats({ ...stats, posts_count: Math.max(0, stats.posts_count - 1) });
    }

    try {
      const { error: delErr } = await supabase
        .from('posts')
        .delete()
        .eq('id', postId)
        .eq('user_id', user.id);
      if (delErr) throw delErr;
      if (targetPost) {
        void deleteMedia([
          targetPost.media_url,
          ...(targetPost.media?.map((m) => m.url) ?? []),
        ]);
      }
      showToast('Post deleted', 'info');
    } catch {
      setPosts(prevPosts);
      showToast('Could not delete post right now.', 'error');
    }
  };

  const whatsappClean = whatsappNumber ? whatsappNumber.replace(/[^\d]/g, '') : '';

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col pb-6">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-4 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            {paramUserId && (
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
            )}
            <h1 className="flex items-center gap-1 font-display text-base font-bold truncate">
              <span className="truncate">{profile ? `@${profile.username}` : 'Profile'}</span>
              {profile?.is_verified && <VerifiedBadge size={15} />}
            </h1>
          </div>

          <div className="flex items-center gap-1">
            {profile && (
              <button
                type="button"
                onClick={() => setShareProfileOpen(true)}
                aria-label="Share profile"
                className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <QrCode size={19} />
              </button>
            )}

            {isOwnProfile ? (
              <div className="flex items-center gap-0.5 relative">
                <button
                  type="button"
                  onClick={() => navigate('/settings')}
                  aria-label="Settings"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <SettingsIcon size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => setOwnMenuOpen((p) => !p)}
                  aria-label="Profile menu"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Menu size={20} />
                </button>

                {ownMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setOwnMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 top-11 z-30 w-52 overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-xl py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setOwnMenuOpen(false);
                          navigate('/story-archive');
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                      >
                        <Archive size={16} className="text-[#EC4899]" />
                        <span>Story archive</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOwnMenuOpen(false);
                          setCloseFriendsOpen(true);
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                      >
                        <Star size={16} className="text-[#10B981] fill-[#10B981]" />
                        <span>Close Friends</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOwnMenuOpen(false);
                          setActiveTab('saved');
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                      >
                        <Bookmark size={16} className="text-[#F59E0B]" />
                        <span>Saved posts</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : profile ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((p) => !p)}
                  aria-label="User options"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <MoreHorizontal size={20} />
                </button>

                {menuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 top-11 z-30 w-44 overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-xl py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setReportOpen(true);
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                      >
                        <Flag size={16} className="text-amber-500" />
                        <span>Report</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleBlockUser}
                        className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Ban size={16} />
                        <span>Block</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </header>

        {loading ? (
          <div className="p-5 space-y-5 animate-pulse">
            <div className="flex flex-col items-center gap-3">
              <div className="h-28 w-28 rounded-full bg-black/8 dark:bg-white/10" />
              <div className="h-5 w-40 rounded bg-black/8 dark:bg-white/10" />
              <div className="h-3.5 w-28 rounded bg-black/6 dark:bg-white/8" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-square rounded-lg bg-black/8 dark:bg-white/10" />
              ))}
            </div>
          </div>
        ) : error || !profile ? (
          <div className="m-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
            <p className="text-sm text-rose-500 dark:text-rose-200">
              {error || 'Profile unavailable.'}
            </p>
            <GradientButton variant="secondary" fullWidth={false} onClick={loadProfileData}>
              Try again
            </GradientButton>
          </div>
        ) : (
          <main className="space-y-5">
            {/* Profile Header (Upgraded when user equips a Super Profile Theme!) */}
            <section className="px-5 pt-5 space-y-4">
              <div
                className={`flex flex-col items-center text-center space-y-3 ${
                  activeProfileTheme?.containerClass
                    ? `rounded-3xl p-5 shadow-2xl ${activeProfileTheme.containerClass}`
                    : ''
                }`}
              >
                {activeProfileTheme && (
                  <div className="flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-widest text-amber-200 backdrop-blur-md">
                    <Crown size={11} />
                    <span>{activeProfileTheme.name} Super Profile</span>
                  </div>
                )}

                <ProfileAvatarWithRing
                  userId={profile.id}
                  src={profile.avatar_url}
                  name={profile.display_name}
                  fallbackRingStyle={profile.ring_style}
                />

                <div className="space-y-1">
                  <h2
                    className={`flex items-center justify-center gap-1.5 font-display text-xl font-bold ${
                      activeProfileTheme ? 'text-white drop-shadow-sm' : ''
                    }`}
                  >
                    <span>{profile.display_name}</span>
                    {profile.is_verified && <VerifiedBadge size={17} />}
                    {activeSuperBadge && (
                      <span
                        title={activeSuperBadge.name}
                        className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2 py-0.5 text-xs font-extrabold text-amber-200"
                      >
                        {activeSuperBadge.emoji}
                      </span>
                    )}
                  </h2>
                  <ProfileTitleDisplay
                    userId={profile.id}
                    fallbackTitle={profile.custom_title}
                  />
                  <div
                    className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs ${
                      activeProfileTheme
                        ? 'text-white/85'
                        : 'text-[#525266] dark:text-[#9898B0]'
                    }`}
                  >
                    <span>@{profile.username}</span>
                    {profile.county && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} className="text-[#F59E0B]" />
                          {profile.county}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#F59E0B] tabular-nums">
                      <Zap size={12} className="fill-[#F59E0B]" />
                      {profile.xp ?? 0} XP
                    </span>
                  </div>
                </div>

                {(targetSuperProgress?.tournament_points ?? 0) > 0 && (
                  <div
                    className={`flex items-center justify-center gap-3 rounded-full px-3.5 py-1 text-[11px] font-bold tabular-nums ${
                      activeProfileTheme
                        ? 'bg-black/30 text-amber-200 backdrop-blur-md'
                        : 'bg-amber-500/12 text-[#F59E0B]'
                    }`}
                  >
                    <span>🏆 {targetSuperProgress?.tournament_points.toLocaleString()} pts</span>
                    <span aria-hidden="true">·</span>
                    <span>{targetSuperProgress?.tournaments_won ?? 0} wins</span>
                    <span aria-hidden="true">·</span>
                    <span>{targetSuperProgress?.finals_reached ?? 0} finals</span>
                  </div>
                )}

                {relation && (
                  <div className="w-full max-w-[230px]">
                    <Chip emoji={relation.emoji} label={relation.label} selected />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  <LevelBadge xp={profile.xp} />
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      activeProfileTheme
                        ? 'text-white/90'
                        : 'text-[#525266] dark:text-[#B4B4C7]'
                    }`}
                  >
                    {completedChallengesCount}{' '}
                    {completedChallengesCount === 1 ? 'challenge' : 'challenges'} completed
                  </span>
                </div>

                {profile.bio && (
                  <p
                    className={`max-w-sm text-sm leading-relaxed ${
                      activeProfileTheme
                        ? 'text-white/95'
                        : 'text-[#111118] dark:text-[#E8E8F2]'
                    }`}
                  >
                    <RichText text={profile.bio} allowLinks inverted={Boolean(activeProfileTheme)} />
                  </p>
                )}

                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => navigate('/games/super-tournament?tab=vault')}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-bold transition-transform active:scale-95 cursor-pointer ${
                      activeProfileTheme
                        ? 'bg-white/20 text-white hover:bg-white/30 backdrop-blur-md'
                        : 'bg-brand-gradient text-white shadow-sm'
                    }`}
                  >
                    <Crown size={13} />
                    <span>Super Vault &amp; Tournament</span>
                  </button>
                )}
              </div>

              {/* Achievement Badges Row */}
              <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">Badges</span>
                  <span className="text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    {getBadgesForCount(completedChallengesCount).filter((b) => b.unlocked).length} / 6
                  </span>
                </div>
                <div className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-0.5">
                  {getBadgesForCount(completedChallengesCount).map((badge) => (
                    <div
                      key={badge.id}
                      title={`${badge.name} (${badge.threshold} challenges)`}
                      className={`flex min-w-[82px] shrink-0 flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-all ${
                        badge.unlocked
                          ? 'border-[#EC4899]/40 bg-gradient-to-b from-[#7C3AED]/10 to-[#EC4899]/10'
                          : 'border-black/6 dark:border-white/6 bg-black/[0.02] dark:bg-white/[0.02] opacity-40 grayscale'
                      }`}
                    >
                      <span className="text-xl leading-none" aria-hidden="true">
                        {badge.emoji}
                      </span>
                      <span className="mt-1.5 text-[10.5px] font-bold leading-tight whitespace-nowrap">
                        {badge.name}
                      </span>
                      <span className="text-[9.5px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                        {badge.threshold}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Stats Row */}
              <div className="grid grid-cols-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] py-3 text-center">
                <div className="px-2">
                  <p className="font-display text-lg font-bold tabular-nums">
                    {stats?.posts_count ?? posts.length}
                  </p>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">Posts</p>
                </div>

                <button
                  type="button"
                  onClick={() => openFollowList('followers')}
                  className="border-x border-black/6 dark:border-white/8 px-2 cursor-pointer hover:opacity-80"
                >
                  <p className="font-display text-lg font-bold tabular-nums">
                    {(
                      (stats?.followers_count ?? 0) +
                      (profile.username?.toLowerCase() === 'theophilux' ||
                      (isOwnProfile && isOwner)
                        ? getAdminStartupFollowerBoost()
                        : 0)
                    ).toLocaleString()}
                  </p>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">Followers</p>
                </button>

                <button
                  type="button"
                  onClick={() => openFollowList('following')}
                  className="px-2 cursor-pointer hover:opacity-80"
                >
                  <p className="font-display text-lg font-bold tabular-nums">
                    {stats?.following_count ?? 0}
                  </p>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">Following</p>
                </button>
              </div>

              {/* Primary Action Buttons */}
              {isOwnProfile ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <GradientButton variant="secondary" onClick={handleOpenEdit}>
                      Edit profile
                    </GradientButton>
                    <GradientButton
                      variant="secondary"
                      onClick={() => setShareProfileOpen(true)}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Share2 size={15} />
                        <span>Share profile</span>
                      </span>
                    </GradientButton>
                  </div>

                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => navigate('/admin')}
                      className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-[#EC4899]/40 bg-gradient-to-r from-[#1A0E2E] via-[#2B123F] to-[#1A0E2E] px-4 py-3 text-left text-white transition-transform active:scale-[0.99] cursor-pointer shadow-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-brand-glow"
                        >
                          <Crown size={20} />
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-white">
                            Founder Admin Panel 🛡️
                          </p>
                          <p className="text-xs text-[#F9A8D4] truncate">
                            Manage users, posts, stories, XP, Gems, classes, broadcasts &amp; R2
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={18} className="shrink-0 text-[#F9A8D4]" />
                    </button>
                  )}

                  {hasAdminAccess && (
                    <button
                      type="button"
                      onClick={() => navigate('/games/caption-this?tab=admin')}
                      className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-[#F59E0B]/40 bg-gradient-to-r from-[#0D1B38] via-[#13264D] to-[#0D1B38] px-4 py-2.5 text-left text-white transition-transform active:scale-[0.99] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F59E0B] text-[#061024]"
                        >
                          <Crown size={18} />
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-white">
                            Caption This! Studio
                          </p>
                          <p className="text-xs text-[#FBBF24] truncate">
                            Create competitions, pick winners &amp; adjust game points
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={18} className="shrink-0 text-[#FBBF24]" />
                    </button>
                  )}

                  {adultReady && isAdult && (
                    <button
                      type="button"
                      onClick={() => navigate('/dating')}
                      className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-[#EC4899]/35 bg-gradient-to-r from-[#7C3AED]/12 via-[#EC4899]/12 to-[#F59E0B]/12 px-4 py-3 text-left transition-transform active:scale-[0.99] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-lg text-white shadow-brand-glow"
                        >
                          💘
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold">Dating 💘</p>
                          <p className="text-xs text-[#525266] dark:text-[#B4B4C7] truncate">
                            Discover 18+ matches &amp; Date Dares
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={18} className="shrink-0 text-[#EC4899]" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <GradientButton
                      variant={
                        relStatus.status === 'following' || relStatus.status === 'requested'
                          ? 'secondary'
                          : 'primary'
                      }
                      onClick={handleToggleFollow}
                      loading={followBusy}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {relStatus.status === 'following' ? (
                          <UserCheck size={16} />
                        ) : relStatus.status === 'requested' ? (
                          <Clock size={16} />
                        ) : (
                          <UserPlus size={16} />
                        )}
                        <span>
                          {relStatus.status === 'following'
                            ? 'Following'
                            : relStatus.status === 'requested'
                            ? 'Requested'
                            : 'Follow'}
                        </span>
                      </span>
                    </GradientButton>

                    <GradientButton
                      variant="secondary"
                      loading={messageBusy}
                      onClick={handleMessageUser}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <MessageCircle size={16} />
                        <span>Message</span>
                      </span>
                    </GradientButton>
                  </div>

                  {whatsappClean && (
                    <a
                      href={`https://wa.me/${whatsappClean}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition-all hover:bg-emerald-500 active:scale-[0.98]"
                    >
                      <MessageCircle size={17} />
                      <span>Chat on WhatsApp</span>
                    </a>
                  )}
                </div>
              )}
            </section>

            {!isOwnProfile && relStatus.is_private && !relStatus.can_view ? (
              <section className="mx-5 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-6 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7C3AED]/15 text-[#EC4899]">
                  <Lock size={22} />
                </div>
                <p className="font-display text-sm font-bold text-[#111118] dark:text-white">
                  This account is private 🔒
                </p>
                <p className="text-xs leading-relaxed text-[#525266] dark:text-[#9898B0]">
                  Follow to see their posts.
                </p>
                <div className="flex justify-center pt-1">
                  <GradientButton
                    fullWidth={false}
                    variant={relStatus.status === 'requested' ? 'secondary' : 'primary'}
                    loading={followBusy}
                    onClick={handleToggleFollow}
                  >
                    {relStatus.status === 'requested' ? 'Requested' : 'Follow'}
                  </GradientButton>
                </div>
              </section>
            ) : (
              <>
                <div id="profile-highlights" className="scroll-mt-16">
                  <HighlightsRow
                    profileUserId={profile.id}
                    profileUsername={profile.username}
                    profileDisplayName={profile.display_name}
                    profileAvatarUrl={profile.avatar_url}
                    profileVerified={profile.is_verified}
                    isOwnProfile={isOwnProfile}
                  />
                </div>

                {/* Profile Tabs: Posts | Reels | Tagged | Saved (own only) */}
                <section className="border-t border-black/6 dark:border-white/8">
              <div
                role="tablist"
                aria-label="Profile content tabs"
                className={`grid ${isOwnProfile ? 'grid-cols-4' : 'grid-cols-3'}`}
              >
                {(
                  [
                    { id: 'posts', label: 'Posts', Icon: Grid3X3 },
                    { id: 'reels', label: 'Reels', Icon: Film },
                    { id: 'tagged', label: 'Tagged', Icon: Tag },
                    ...(isOwnProfile
                      ? [{ id: 'saved' as const, label: 'Saved', Icon: Bookmark }]
                      : []),
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(id)}
                      className={`relative flex min-h-[48px] items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'text-[#111118] dark:text-white'
                          : 'text-[#76768C] dark:text-[#9898B0]'
                      }`}
                    >
                      <Icon size={16} />
                      <span className="hidden xs:inline">{label}</span>
                      {active && (
                        <span className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-full bg-brand-gradient" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 3-Column Grid */}
              {tabLoading ? (
                <div className="grid grid-cols-3 gap-0.5 pt-0.5">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-square animate-pulse bg-black/8 dark:bg-white/8"
                    />
                  ))}
                </div>
              ) : activeGridPosts.length === 0 ? (
                <div className="mx-5 mt-4 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
                  <p className="text-sm font-semibold">
                    {activeTab === 'reels'
                      ? 'No reels shared yet'
                      : activeTab === 'tagged'
                      ? 'No tagged posts yet'
                      : activeTab === 'saved'
                      ? 'Nothing saved yet 🔖'
                      : isOwnProfile
                      ? 'Share your first post 📸'
                      : 'No posts yet'}
                  </p>
                  {isOwnProfile && activeTab === 'posts' && (
                    <div className="flex justify-center">
                      <GradientButton fullWidth={false} onClick={() => navigate('/add')}>
                        Create post
                      </GradientButton>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-0.5 px-0.5 pt-0.5">
                  {activeGridPosts.map((p) => {
                    const isMulti = Array.isArray(p.media) && p.media.length > 1;
                    const isVid =
                      p.is_reel ||
                      (Array.isArray(p.media) && p.media[0]?.kind === 'video') ||
                      p.media_url.includes('video');

                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setViewerPostId(p.id)}
                        className="relative aspect-square overflow-hidden bg-[#15151F] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
                      >
                        <img
                          src={p.media_url}
                          alt={p.caption || 'Post thumbnail'}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-200 hover:scale-105"
                        />

                        {p.pinned && activeTab === 'posts' && (
                          <span className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-[#EC4899] backdrop-blur-sm">
                            <Pin size={12} />
                          </span>
                        )}

                        {(isMulti || isVid) && (
                          <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm">
                            {isVid ? (
                              <Play size={12} className="fill-white ml-0.5" />
                            ) : (
                              <Layers size={12} />
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
                </section>
              </>
            )}
          </main>
        )}
      </div>

      <BottomNav />

      {/* Share Profile & QR Modal */}
      {shareProfileOpen && profile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share profile"
          onClick={() => setShareProfileOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-6 text-center space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">Share profile</h2>
              <button
                type="button"
                onClick={() => setShareProfileOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mx-auto inline-flex flex-col items-center rounded-2xl bg-white p-4 shadow-md border border-black/8">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={`QR code for @${profile.username}`} className="h-44 w-44" />
              ) : (
                <div className="h-44 w-44 animate-pulse rounded-xl bg-black/10" />
              )}
              <p className="mt-2 font-display text-sm font-extrabold text-[#111118]">
                @{profile.username}
              </p>
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(profileShareUrl);
                  setCopiedProfileLink(true);
                  showToast('Profile link copied! 🔗', 'success');
                  window.setTimeout(() => setCopiedProfileLink(false), 2000);
                } catch {
                  showToast('Could not copy link.', 'error');
                }
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-brand-gradient px-5 text-sm font-bold text-white shadow-brand-glow cursor-pointer"
            >
              {copiedProfileLink ? <Check size={16} /> : <Copy size={16} />}
              <span>{copiedProfileLink ? 'Link copied!' : 'Copy profile link'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Post Viewer Overlay */}
      {viewerPostId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="User posts"
          className="fixed inset-0 z-50 flex justify-center bg-[#F6F6FA] dark:bg-[#0B0B12]"
        >
          <div className="flex h-full w-full max-w-[480px] flex-col">
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-black/6 dark:border-white/8 px-4">
              <button
                type="button"
                onClick={() => setViewerPostId(null)}
                aria-label="Back to profile grid"
                className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h2 className="font-display text-sm font-bold">
                {profile ? `@${profile.username}` : 'Posts'}
              </h2>
              <div className="w-11" aria-hidden="true" />
            </header>

            <div className="flex-1 overflow-y-auto pb-8">
              {activeGridPosts.map((p) => (
                <div
                  key={p.id}
                  ref={(el) => {
                    viewerItemRefs.current[p.id] = el;
                  }}
                >
                  <PostCard
                    post={p}
                    musicAttachment={viewerMusicMap[p.id] ?? null}
                    onMusicUpdated={refreshPostMusic}
                    onMusicRemoved={removePostMusicLocal}
                    onToggleLike={handlePostToggleLike}
                    onToggleSave={handlePostToggleSave}
                    onOpenComments={setActiveCommentsPost}
                    onPostUpdated={handlePostUpdated}
                    onDeletePost={handleDeletePost}
                    onUserBlocked={() => {
                      setViewerPostId(null);
                      navigate('/home', { replace: true });
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {activeCommentsPost && (
          <CommentsSheet
            post={activeCommentsPost}
            onClose={() => setActiveCommentsPost(null)}
            onCommentCountChange={(postId, delta) => {
              const update = (list: FeedPost[]) =>
                list.map((p) =>
                  p.id === postId
                    ? { ...p, comments_count: Math.max(0, p.comments_count + delta) }
                    : p
                );
              setPosts(update);
              setTaggedPosts(update);
              setSavedPosts(update);
            }}
          />
        )}
      </AnimatePresence>

      {/* Followers / Following Sheet */}
      {listSheetType && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={listSheetType === 'followers' ? 'Followers' : 'Following'}
          onClick={() => setListSheetType(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-[70dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
              <div className="w-10" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold capitalize">{listSheetType}</h2>
              <button
                type="button"
                onClick={() => setListSheetType(null)}
                aria-label="Close list"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {listLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-14 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8" />
                  ))}
                </div>
              ) : listPeople.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
                  {listSheetType === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
                </p>
              ) : (
                listPeople.map((person) => (
                  <div
                    key={person.id}
                    className="flex items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setListSheetType(null);
                        navigate(`/profile/${person.id}`);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                    >
                      <Avatar
                        src={person.avatar_url}
                        name={person.display_name || person.username}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1 truncate text-sm font-bold">
                          <span className="truncate">{person.display_name}</span>
                          {person.is_verified && <VerifiedBadge size={12} />}
                        </p>
                        <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                          @{person.username}
                        </p>
                      </div>
                    </button>

                    {user && person.id !== user.id && (() => {
                      const st: FollowRelationStatus =
                        listFollowStatus[person.id] ?? (person.i_follow ? 'following' : 'none');
                      return (
                        <button
                          type="button"
                          onClick={() => handleToggleFollowInList(person)}
                          className={`min-h-[38px] shrink-0 rounded-full px-4 text-xs font-semibold cursor-pointer ${
                            st === 'following' || st === 'requested'
                              ? 'border border-black/12 dark:border-white/15'
                              : 'bg-brand-gradient text-white shadow-brand-glow'
                          }`}
                        >
                          {st === 'following'
                            ? 'Following'
                            : st === 'requested'
                            ? 'Requested'
                            : 'Follow'}
                        </button>
                      );
                    })()}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Sheet */}
      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-[420px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">Edit profile</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="Close edit profile"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <input
              ref={editFileRef}
              type="file"
              accept="image/*"
              onChange={handleEditAvatarPick}
              className="hidden"
            />

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => editFileRef.current?.click()}
                className="relative group cursor-pointer"
              >
                <Avatar src={editAvatarPreview} name={editDisplayName || 'You'} size="xl" ring />
                <span className="absolute right-0 bottom-0 flex h-9 w-9 items-center justify-center rounded-full bg-brand-gradient text-white shadow-md">
                  <Camera size={16} />
                </span>
              </button>
              <span className="text-xs text-[#76768C] dark:text-[#9898B0]">
                Tap photo to update
              </span>
            </div>

            <TextInput
              label="Display name"
              value={editDisplayName}
              maxLength={40}
              onChange={(e) => setEditDisplayName(e.target.value)}
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="edit-bio" className="text-sm font-medium">
                  Bio
                </label>
                <span className="text-[#76768C] tabular-nums">{editBio.length} / 160</span>
              </div>
              <textarea
                id="edit-bio"
                rows={3}
                maxLength={160}
                placeholder="Tell your friends what you're about..."
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0B0B12] px-4 py-3 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none resize-none"
              />
            </div>

            <TextInput
              label="WhatsApp number (optional)"
              type="tel"
              placeholder="e.g. 254712345678"
              value={editWhatsapp}
              maxLength={20}
              onChange={(e) => setEditWhatsapp(e.target.value)}
            />

            <div className="flex gap-2.5 pt-1">
              <GradientButton variant="secondary" onClick={() => setEditOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleSaveProfile} loading={savingProfile}>
                Save changes
              </GradientButton>
            </div>
          </div>
        </div>
      )}

      {/* Report Profile Modal */}
      {reportOpen && profile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report user"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-[420px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Report @{profile.username}</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                aria-label="Close report dialog"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              {REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReportReason(r)}
                  className={`flex min-h-[44px] w-full items-center rounded-2xl border px-4 text-sm font-medium cursor-pointer ${
                    reportReason === r
                      ? 'border-[#EC4899] bg-[#EC4899]/10 text-[#EC4899]'
                      : 'border-black/10 dark:border-white/10'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setReportOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleSubmitReport} loading={actionBusy}>
                Submit report
              </GradientButton>
            </div>
          </div>
        </div>
      )}
      <CloseFriendsManager
        open={closeFriendsOpen}
        onClose={() => setCloseFriendsOpen(false)}
      />
    </MobileShell>
  );
}

function ProfileAvatarWithRing({
  userId,
  src,
  name,
  fallbackRingStyle,
}: {
  userId: string;
  src?: string | null;
  name: string;
  fallbackRingStyle?: Profile['ring_style'];
}) {
  const style = useProfileStyle(userId, { ring_style: fallbackRingStyle });
  return (
    <AvatarRing
      src={src}
      name={name}
      size="xl"
      ringStyle={style.ring_style}
      fallbackBrandRing
    />
  );
}

function ProfileTitleDisplay({
  userId,
  fallbackTitle,
}: {
  userId: string;
  fallbackTitle?: string | null;
}) {
  const style = useProfileStyle(userId, { custom_title: fallbackTitle });
  if (!style.custom_title) return null;
  return (
    <div className="flex justify-center pt-0.5">
      <TitleChip title={style.custom_title} />
    </div>
  );
}
