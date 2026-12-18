import { ArrowLeft, Lock, MessageCircle, Plus, Shield, Users } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { CommentsSheet } from '../components/CommentsSheet';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { PostCard } from '../components/PostCard';
import { useAuth } from '../hooks/useAuth';
import { usePostMusicMap } from '../hooks/useContentMusic';
import { useToast } from '../hooks/useToast';
import { deleteMedia } from '../lib/mediaDelete';
import { getSeedClasses, getSeedClassMembers, getSeedClassPosts } from '../lib/seedUsers200';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ClassItem, ClassMemberItem, FeedPost } from '../lib/types';

type ClassTab = 'posts' | 'members' | 'chat';

export function ClassPage() {
  const { classId = '' } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [cls, setCls] = useState<ClassItem | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [members, setMembers] = useState<ClassMemberItem[]>([]);
  const [tab, setTab] = useState<ClassTab>('posts');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [membershipBusy, setMembershipBusy] = useState(false);
  const [activeCommentsPost, setActiveCommentsPost] = useState<FeedPost | null>(null);
  const classPostIds = useMemo(() => posts.map((p) => p.id), [posts]);
  const { musicMap, refreshPostMusic, removePostMusicLocal } = usePostMusicMap(classPostIds);

  const loadClassData = useCallback(async () => {
    const loadSeedClass = () => {
      const found = getSeedClasses().find((c) => c.id === classId);
      if (!found) return false;
      setCls(found);
      setMembers(getSeedClassMembers(classId));
      setPosts(getSeedClassPosts(classId));
      return true;
    };

    if (!classId || !user || !isSupabaseConfigured) {
      if (classId) loadSeedClass();
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [classRes, memberRes, postsRes] = await Promise.all([
        supabase
          .from('classes')
          .select('id, name, description, cover_url, created_by, conversation_id')
          .eq('id', classId)
          .maybeSingle(),
        supabase
          .from('class_members')
          .select('user_id, role, profiles(username, display_name, avatar_url)')
          .eq('class_id', classId),
        supabase
          .from('feed_posts')
          .select(
            'id, user_id, class_id, media_url, caption, created_at, username, display_name, avatar_url, county, likes_count, comments_count, liked_by_me'
          )
          .eq('class_id', classId)
          .order('created_at', { ascending: false }),
      ]);

      if (classRes.error) throw classRes.error;
      if (!classRes.data) {
        if (!loadSeedClass()) {
          setError('This class could not be found.');
        }
        return;
      }

      const rawMembers = (memberRes.data ?? []) as Array<Record<string, unknown>>;
      const mappedMembers: ClassMemberItem[] = rawMembers.map((m) => {
        const rawProf = m.profiles as
          | { username?: string; display_name?: string; avatar_url?: string | null }
          | Array<{ username?: string; display_name?: string; avatar_url?: string | null }>
          | null
          | undefined;
        const prof = Array.isArray(rawProf) ? rawProf[0] : rawProf;
        return {
          user_id: String(m.user_id),
          role: String(m.role ?? 'member'),
          username: String(prof?.username ?? 'member'),
          display_name: String(prof?.display_name ?? prof?.username ?? 'Member'),
          avatar_url: prof?.avatar_url ? String(prof.avatar_url) : null,
        };
      });

      const isMember = mappedMembers.some((m) => m.user_id === user.id);

      setMembers(mappedMembers);
      setPosts((postsRes.data ?? []) as FeedPost[]);
      setCls({
        id: String(classRes.data.id),
        name: String(classRes.data.name),
        description: classRes.data.description ? String(classRes.data.description) : null,
        cover_url: classRes.data.cover_url ? String(classRes.data.cover_url) : null,
        created_by: String(classRes.data.created_by),
        conversation_id: classRes.data.conversation_id ? String(classRes.data.conversation_id) : null,
        member_count: mappedMembers.length,
        is_member: isMember,
      });
    } catch {
      if (!loadSeedClass()) {
        setError('Could not load this class right now.');
      }
    } finally {
      setLoading(false);
    }
  }, [classId, user]);

  useEffect(() => {
    loadClassData();
  }, [loadClassData]);

  const handleToggleMembership = async () => {
    if (!cls || !user || !isSupabaseConfigured || membershipBusy) return;
    const joining = !cls.is_member;

    setMembershipBusy(true);
    try {
      const { error: rpcErr } = await supabase.rpc(joining ? 'join_class' : 'leave_class', {
        cid: cls.id,
      });
      if (rpcErr) throw rpcErr;

      showToast(joining ? `Joined ${cls.name} 🎓` : `Left ${cls.name}`, 'info');
      await loadClassData();
    } catch {
      showToast('Could not update class membership right now.', 'error');
    } finally {
      setMembershipBusy(false);
    }
  };

  const handleTabClick = (nextTab: ClassTab) => {
    if (nextTab === 'chat' && cls?.is_member && cls.conversation_id) {
      navigate(`/chats/${cls.conversation_id}`);
      return;
    }
    setTab(nextTab);
  };

  const handlePostToggleLike = async (postId: string) => {
    if (!user || !isSupabaseConfigured) return;
    const target = posts.find((p) => p.id === postId);
    if (!target) return;

    const nextLiked = !target.liked_by_me;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              liked_by_me: nextLiked,
              likes_count: Math.max(0, p.likes_count + (nextLiked ? 1 : -1)),
            }
          : p
      )
    );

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
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, liked_by_me: target.liked_by_me, likes_count: target.likes_count }
            : p
        )
      );
      showToast('Could not update like right now.', 'error');
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!user || !isSupabaseConfigured) return;
    const prev = posts;
    const targetPost = prev.find((p) => p.id === postId);
    setPosts((curr) => curr.filter((p) => p.id !== postId));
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
      setPosts(prev);
      showToast('Could not delete post right now.', 'error');
    }
  };

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => navigate('/chats?tab=classes')}
            aria-label="Back to classes"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-base font-bold truncate px-2">
            {cls ? cls.name : 'Class'}
          </h1>
          <div className="w-11" aria-hidden="true" />
        </header>

        {loading ? (
          <div className="p-4 space-y-4 animate-pulse">
            <div className="h-36 w-full rounded-2xl bg-black/8 dark:bg-white/10" />
            <div className="h-5 w-44 rounded bg-black/8 dark:bg-white/10" />
            <div className="h-4 w-64 rounded bg-black/6 dark:bg-white/8" />
          </div>
        ) : error || !cls ? (
          <div className="m-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
            <p className="text-sm text-rose-500 dark:text-rose-200">{error || 'Class unavailable'}</p>
            <GradientButton variant="secondary" fullWidth={false} onClick={loadClassData}>
              Try again
            </GradientButton>
          </div>
        ) : (
          <main className="flex-1">
            {/* Cover + Class Info */}
            <section className="px-4 pt-4 pb-4 space-y-4">
              <div className="relative h-36 w-full overflow-hidden rounded-2xl bg-brand-gradient flex items-center justify-center">
                {cls.cover_url ? (
                  <img
                    src={cls.cover_url}
                    alt={cls.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-5xl" aria-hidden="true">
                    🎓
                  </span>
                )}
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="font-display text-xl font-bold">{cls.name}</h2>
                  {cls.description && (
                    <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                      {cls.description}
                    </p>
                  )}
                  <p className="flex items-center gap-1.5 pt-1 text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    <Users size={13} />
                    <span>
                      {cls.member_count} {cls.member_count === 1 ? 'member' : 'members'}
                    </span>
                  </p>
                </div>

                <GradientButton
                  fullWidth={false}
                  variant={cls.is_member ? 'secondary' : 'primary'}
                  loading={membershipBusy}
                  onClick={handleToggleMembership}
                >
                  {cls.is_member ? 'Leave' : 'Join'}
                </GradientButton>
              </div>
            </section>

            {/* Tabs: Posts | Members | Chat */}
            <div
              role="tablist"
              className="grid grid-cols-3 border-y border-black/6 dark:border-white/8"
            >
              {(
                [
                  { id: 'posts', label: 'Posts' },
                  { id: 'members', label: 'Members' },
                  { id: 'chat', label: 'Chat' },
                ] as const
              ).map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleTabClick(t.id)}
                    className={`relative flex min-h-[46px] items-center justify-center text-sm font-semibold cursor-pointer ${
                      active
                        ? 'text-[#111118] dark:text-white'
                        : 'text-[#76768C] dark:text-[#9898B0]'
                    }`}
                  >
                    <span>{t.label}</span>
                    {active && (
                      <span className="absolute bottom-0 left-5 right-5 h-[2.5px] rounded-full bg-brand-gradient" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            {tab === 'posts' && (
              <div>
                {cls.is_member && (
                  <div className="px-4 py-3 border-b border-black/6 dark:border-white/8 flex justify-end">
                    <button
                      type="button"
                      onClick={() => navigate(`/add?classId=${cls.id}`)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-brand-gradient px-4 text-xs font-semibold text-white shadow-brand-glow cursor-pointer"
                    >
                      <Plus size={15} />
                      <span>Post to class</span>
                    </button>
                  </div>
                )}

                {posts.length === 0 ? (
                  <div className="m-5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
                    <p className="font-display text-base font-bold">No class posts yet 📸</p>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                      {cls.is_member
                        ? 'Share the first post in this class!'
                        : 'Join this class to post and connect with members.'}
                    </p>
                  </div>
                ) : (
                  posts.map((p) => (
                    <PostCard
                      key={p.id}
                      post={p}
                      musicAttachment={musicMap[p.id] ?? null}
                      onMusicUpdated={refreshPostMusic}
                      onMusicRemoved={removePostMusicLocal}
                      onToggleLike={handlePostToggleLike}
                      onOpenComments={setActiveCommentsPost}
                      onDeletePost={handleDeletePost}
                      onUserBlocked={(blockedId) =>
                        setPosts((curr) => curr.filter((x) => x.user_id !== blockedId))
                      }
                    />
                  ))
                )}
              </div>
            )}

            {tab === 'members' && (
              <div className="p-4 space-y-2">
                {members.map((m) => {
                  const isAdmin =
                    m.role.toLowerCase() === 'admin' ||
                    m.role.toLowerCase() === 'creator' ||
                    m.user_id === cls.created_by;

                  return (
                    <button
                      key={m.user_id}
                      type="button"
                      onClick={() => navigate(`/profile/${m.user_id}`)}
                      className="flex min-h-[58px] w-full items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] px-3.5 py-2 text-left cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                    >
                      <Avatar src={m.avatar_url} name={m.display_name} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{m.display_name}</p>
                        <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                          @{m.username}
                        </p>
                      </div>
                      {isAdmin && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F59E0B]">
                          <Shield size={13} />
                          <span>Admin</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'chat' && (
              <div className="m-5 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-4">
                {!cls.is_member ? (
                  <>
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-black/5 dark:bg-white/8 text-[#F59E0B]">
                      <Lock size={24} />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display text-lg font-bold">Join to chat</h3>
                      <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
                        Become a member of {cls.name} to jump into the class group chat.
                      </p>
                    </div>
                    <div className="flex justify-center">
                      <GradientButton
                        fullWidth={false}
                        loading={membershipBusy}
                        onClick={handleToggleMembership}
                      >
                        Join class
                      </GradientButton>
                    </div>
                  </>
                ) : cls.conversation_id ? (
                  <>
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
                      <MessageCircle size={24} />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display text-lg font-bold">Class chat is ready</h3>
                      <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
                        Chat live with everyone in {cls.name}.
                      </p>
                    </div>
                    <div className="flex justify-center">
                      <GradientButton
                        fullWidth={false}
                        onClick={() => navigate(`/chats/${cls.conversation_id}`)}
                      >
                        Open class chat
                      </GradientButton>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#76768C]">
                    Chat room is not linked for this class yet.
                  </p>
                )}
              </div>
            )}
          </main>
        )}
      </div>

      <BottomNav />

      <AnimatePresence>
        {activeCommentsPost && (
          <CommentsSheet
            post={activeCommentsPost}
            onClose={() => setActiveCommentsPost(null)}
            onCommentCountChange={(postId, delta) =>
              setPosts((prev) =>
                prev.map((p) =>
                  p.id === postId
                    ? { ...p, comments_count: Math.max(0, p.comments_count + delta) }
                    : p
                )
              )
            }
          />
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
