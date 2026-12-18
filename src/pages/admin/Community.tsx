import {
  BellRing,
  Edit3,
  ExternalLink,
  Flame,
  GraduationCap,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { GradientButton } from '../../components/GradientButton';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { AdminChallengeItem, AdminClassItem } from '../../lib/types';

type CommunitySection = 'broadcast' | 'classes' | 'dares';

function getErrorMessage(err: unknown): string {
  const raw =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : '';
  const lower = raw.toLowerCase();
  if (lower.includes('target_user_not_found')) return 'No user found with that @username.';
  if (lower.includes('forbidden_founder_only')) return 'Founder access required in Supabase.';
  if (lower.includes('does not exist') || lower.includes('could not find')) {
    return 'Run the Founder Super-Admin SQL in Stats tab first.';
  }
  return 'Could not complete community action right now.';
}

export function AdminCommunity() {
  const { showToast } = useToast();
  const [section, setSection] = useState<CommunitySection>('broadcast');

  // Broadcast state
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'user'>('all');
  const [targetUsername, setTargetUsername] = useState('');
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Classes state
  const [classQuery, setClassQuery] = useState('');
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [editingClass, setEditingClass] = useState<AdminClassItem | null>(null);
  const [classNameDraft, setClassNameDraft] = useState('');
  const [classDescDraft, setClassDescDraft] = useState('');
  const [deletingClass, setDeletingClass] = useState<AdminClassItem | null>(null);
  const [classBusy, setClassBusy] = useState(false);

  // Challenges / Dares state
  const [challenges, setChallenges] = useState<AdminChallengeItem[]>([]);
  const [challengesLoading, setChallengesLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState('Fun');
  const [newDifficulty, setNewDifficulty] = useState(1);
  const [newXp, setNewXp] = useState('50');
  const [newAdultOnly, setNewAdultOnly] = useState(false);
  const [creatingChallenge, setCreatingChallenge] = useState(false);

  const loadClasses = useCallback(async (q: string) => {
    if (!isSupabaseConfigured) return;
    setClassesLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_classes', {
        q: q.trim(),
        lim: 60,
      });
      if (!error && Array.isArray(data)) {
        setClasses(
          (data as Array<Record<string, unknown>>).map((row) => ({
            id: String(row.id ?? ''),
            name: String(row.name ?? 'Class'),
            description: row.description ? String(row.description) : null,
            cover_url: row.cover_url ? String(row.cover_url) : null,
            created_by: String(row.created_by ?? ''),
            creator_username: row.creator_username ? String(row.creator_username) : null,
            member_count: Number(row.member_count ?? 0),
            created_at: String(row.created_at ?? new Date().toISOString()),
          }))
        );
        return;
      }

      const { data: fbData, error: fbErr } = await supabase
        .from('classes')
        .select('id, name, description, cover_url, created_by, created_at, class_members(count)')
        .order('created_at', { ascending: false })
        .limit(60);
      if (fbErr) throw fbErr;

      setClasses(
        ((fbData ?? []) as Array<Record<string, unknown>>).map((row) => {
          const rawCount = row.class_members as Array<{ count?: number }> | undefined;
          return {
            id: String(row.id ?? ''),
            name: String(row.name ?? 'Class'),
            description: row.description ? String(row.description) : null,
            cover_url: row.cover_url ? String(row.cover_url) : null,
            created_by: String(row.created_by ?? ''),
            creator_username: null,
            member_count: Array.isArray(rawCount) && rawCount[0] ? Number(rawCount[0].count ?? 0) : 0,
            created_at: String(row.created_at ?? new Date().toISOString()),
          };
        })
      );
    } catch {
      showToast('Could not load classes.', 'error');
    } finally {
      setClassesLoading(false);
    }
  }, [showToast]);

  const loadChallenges = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setChallengesLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_challenges');
      if (!error && Array.isArray(data)) {
        setChallenges(
          (data as Array<Record<string, unknown>>).map((row) => ({
            id: String(row.id ?? ''),
            title: String(row.title ?? 'Challenge'),
            description: String(row.description ?? ''),
            category: String(row.category ?? 'Fun'),
            difficulty: Number(row.difficulty ?? 1),
            xp: Number(row.xp ?? 50),
            adult_only: Boolean(row.adult_only),
            completions_count: Number(row.completions_count ?? 0),
          }))
        );
        return;
      }

      const { data: fbData, error: fbErr } = await supabase
        .from('challenges_status')
        .select('id, title, description, category, difficulty, xp, adult_only, completions_count');
      if (fbErr) throw fbErr;
      setChallenges(
        ((fbData ?? []) as Array<Record<string, unknown>>).map((row) => ({
          id: String(row.id ?? ''),
          title: String(row.title ?? 'Challenge'),
          description: String(row.description ?? ''),
          category: String(row.category ?? 'Fun'),
          difficulty: Number(row.difficulty ?? 1),
          xp: Number(row.xp ?? 50),
          adult_only: Boolean(row.adult_only),
          completions_count: Number(row.completions_count ?? 0),
        }))
      );
    } catch {
      showToast('Could not load challenges.', 'error');
    } finally {
      setChallengesLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (section === 'classes') {
      const timer = window.setTimeout(() => void loadClasses(classQuery), 260);
      return () => window.clearTimeout(timer);
    }
    if (section === 'dares') {
      void loadChallenges();
    }
  }, [classQuery, loadChallenges, loadClasses, section]);

  const handleSendBroadcast = async (e: FormEvent) => {
    e.preventDefault();
    if (!broadcastMsg.trim() || sendingBroadcast) return;
    if (broadcastTarget === 'user' && !targetUsername.trim()) {
      showToast('Enter a @username to notify.', 'warning');
      return;
    }

    setSendingBroadcast(true);
    try {
      const { data, error } = await supabase.rpc('admin_broadcast_notification', {
        msg: broadcastMsg.trim(),
        target_username: broadcastTarget === 'user' ? targetUsername.trim() : null,
      });
      if (error) throw error;
      const count = Number(data ?? 0);
      showToast(
        broadcastTarget === 'user'
          ? `Notification sent to @${targetUsername.replace(/^@/, '')} 📢`
          : `Announcement sent to ${count} ${count === 1 ? 'member' : 'members'} 📢`,
        'success'
      );
      setBroadcastMsg('');
      setTargetUsername('');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleSaveClassEdit = async () => {
    if (!editingClass || !classNameDraft.trim() || classBusy) return;
    setClassBusy(true);
    try {
      const { error } = await supabase.rpc('admin_update_class', {
        cid: editingClass.id,
        new_name: classNameDraft.trim(),
        new_desc: classDescDraft.trim() || null,
      });
      if (error) throw error;
      setClasses((prev) =>
        prev.map((c) =>
          c.id === editingClass.id
            ? { ...c, name: classNameDraft.trim(), description: classDescDraft.trim() || null }
            : c
        )
      );
      setEditingClass(null);
      showToast('Class updated ✓', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setClassBusy(false);
    }
  };

  const handleDeleteClass = async () => {
    if (!deletingClass || classBusy) return;
    setClassBusy(true);
    try {
      const { error } = await supabase.rpc('admin_delete_class', {
        cid: deletingClass.id,
        note: `Deleted class ${deletingClass.name}`,
      });
      if (error) throw error;
      setClasses((prev) => prev.filter((c) => c.id !== deletingClass.id));
      setDeletingClass(null);
      showToast('Class deleted permanently', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setClassBusy(false);
    }
  };

  const handleCreateChallenge = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || creatingChallenge) return;
    setCreatingChallenge(true);
    try {
      const xpNum = Math.max(5, parseInt(newXp, 10) || 50);
      const { error } = await supabase.rpc('admin_create_challenge', {
        p_title: newTitle.trim(),
        p_description: newDesc.trim(),
        p_category: newCategory,
        p_difficulty: newDifficulty,
        p_xp: xpNum,
        p_adult_only: newAdultOnly,
      });
      if (error) throw error;
      setNewTitle('');
      setNewDesc('');
      setCreateOpen(false);
      showToast('New challenge published 🔥', 'success');
      await loadChallenges();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setCreatingChallenge(false);
    }
  };

  const handleDeleteChallenge = async (ch: AdminChallengeItem) => {
    try {
      const { error } = await supabase.rpc('admin_delete_challenge', {
        cid: ch.id,
        note: `Deleted dare ${ch.title}`,
      });
      if (error) throw error;
      setChallenges((prev) => prev.filter((x) => x.id !== ch.id));
      showToast('Challenge deleted', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-1">
        {(
          [
            { id: 'broadcast', label: 'Broadcast' },
            { id: 'classes', label: 'Classes' },
            { id: 'dares', label: 'Dares' },
          ] as const
        ).map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-brand-gradient text-white shadow-sm'
                  : 'text-[#525266] dark:text-[#9898B0]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* BROADCAST ANNOUNCEMENTS */}
      {section === 'broadcast' && (
        <form
          onSubmit={handleSendBroadcast}
          className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EC4899]/12 text-[#EC4899]">
              <BellRing size={19} />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold">Send System Announcement</h2>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                Delivers a notification directly inside the Notifications tab.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F6F6FA] dark:bg-[#0B0B12] p-1">
            <button
              type="button"
              onClick={() => setBroadcastTarget('all')}
              className={`min-h-[36px] rounded-xl text-xs font-bold cursor-pointer ${
                broadcastTarget === 'all'
                  ? 'bg-brand-gradient text-white'
                  : 'text-[#525266] dark:text-[#9898B0]'
              }`}
            >
              All Users
            </button>
            <button
              type="button"
              onClick={() => setBroadcastTarget('user')}
              className={`min-h-[36px] rounded-xl text-xs font-bold cursor-pointer ${
                broadcastTarget === 'user'
                  ? 'bg-brand-gradient text-white'
                  : 'text-[#525266] dark:text-[#9898B0]'
              }`}
            >
              Specific @User
            </button>
          </div>

          {broadcastTarget === 'user' && (
            <input
              type="text"
              value={targetUsername}
              onChange={(e) => setTargetUsername(e.target.value)}
              placeholder="@username"
              className="w-full min-h-[44px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
            />
          )}

          <textarea
            rows={4}
            maxLength={320}
            value={broadcastMsg}
            onChange={(e) => setBroadcastMsg(e.target.value)}
            placeholder="Write your announcement, event update, or direct admin notice..."
            className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3.5 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
          />

          <GradientButton type="submit" disabled={!broadcastMsg.trim()} loading={sendingBroadcast}>
            <span className="inline-flex items-center gap-1.5">
              <Send size={15} />
              <span>
                {broadcastTarget === 'all' ? 'Broadcast to All Members' : 'Send to User'}
              </span>
            </span>
          </GradientButton>
        </form>
      )}

      {/* CLASSES MANAGER */}
      {section === 'classes' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]">
              <Search size={15} className="shrink-0 text-[#76768C]" />
              <input
                type="search"
                value={classQuery}
                onChange={(e) => setClassQuery(e.target.value)}
                placeholder="Search classes or groups…"
                className="w-full min-h-[42px] bg-transparent px-2 text-sm focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadClasses(classQuery)}
              aria-label="Refresh classes"
              className="flex h-[42px] w-[42px] items-center justify-center rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] cursor-pointer"
            >
              <RefreshCw size={15} className={classesLoading ? 'animate-spin' : ''} />
            </button>
          </div>

          {classesLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8" />
              ))}
            </div>
          ) : classes.length === 0 ? (
            <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-10 text-center space-y-2">
              <GraduationCap size={24} className="mx-auto text-[#7C3AED]" />
              <p className="font-display text-sm font-bold">No classes found</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {classes.map((cls) => (
                <div
                  key={cls.id}
                  className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    {cls.cover_url ? (
                      <img
                        src={cls.cover_url}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED]/12 text-[#7C3AED]">
                        <GraduationCap size={20} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{cls.name}</p>
                      <p className="line-clamp-1 text-xs text-[#76768C] dark:text-[#9898B0]">
                        {cls.description || 'No description'}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#EC4899] inline-flex items-center gap-1">
                        <Users size={11} />
                        <span>{cls.member_count} members</span>
                        {cls.creator_username && <span>· by @{cls.creator_username}</span>}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Link
                      to={`/classes/${cls.id}`}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-black/10 dark:border-white/12 px-2.5 text-[11px] font-bold"
                    >
                      <ExternalLink size={11} />
                      <span>Open</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setClassNameDraft(cls.name);
                        setClassDescDraft(cls.description ?? '');
                        setEditingClass(cls);
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 text-[11px] font-bold text-sky-500 cursor-pointer"
                    >
                      <Edit3 size={11} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingClass(cls)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500 cursor-pointer"
                    >
                      <Trash2 size={11} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DARES & CHALLENGES MANAGER */}
      {section === 'dares' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
              Community challenges ({challenges.length})
            </p>
            <button
              type="button"
              onClick={() => setCreateOpen((prev) => !prev)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-brand-gradient px-3.5 text-xs font-bold text-white shadow-sm cursor-pointer"
            >
              <Plus size={13} />
              <span>{createOpen ? 'Close' : 'New Dare'}</span>
            </button>
          </div>

          {createOpen && (
            <form
              onSubmit={handleCreateChallenge}
              className="rounded-3xl border border-[#EC4899]/35 bg-white dark:bg-[#15151F] p-4 space-y-3"
            >
              <h3 className="font-display text-sm font-bold">Publish New Challenge</h3>
              <input
                type="text"
                required
                maxLength={80}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Challenge title (e.g. Weekend Hustle Flex 💼)"
                className="w-full min-h-[42px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 text-sm focus:border-[#EC4899] focus:outline-none"
              />
              <textarea
                rows={3}
                maxLength={280}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="What should members do to earn this XP?"
                className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-2.5 text-xs font-semibold"
                >
                  {['Fun', 'Kenya Vibes', 'Hustle', 'Creative', 'Brain', 'Fitness', 'Friendship'].map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
                <select
                  value={newDifficulty}
                  onChange={(e) => setNewDifficulty(Number(e.target.value))}
                  className="min-h-[40px] rounded-xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-2.5 text-xs font-semibold"
                >
                  <option value={1}>Easy ★</option>
                  <option value={2}>Medium ★★</option>
                  <option value={3}>Hard ★★★</option>
                </select>
                <input
                  type="number"
                  min={5}
                  max={5000}
                  value={newXp}
                  onChange={(e) => setNewXp(e.target.value)}
                  placeholder="XP"
                  className="min-h-[40px] rounded-xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3 text-xs font-bold"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAdultOnly}
                  onChange={(e) => setNewAdultOnly(e.target.checked)}
                  className="h-4 w-4 accent-[#EC4899]"
                />
                <span>18+ Adult Only</span>
              </label>
              <GradientButton type="submit" loading={creatingChallenge}>
                Publish Challenge
              </GradientButton>
            </form>
          )}

          {challengesLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8" />
              ))}
            </div>
          ) : challenges.length === 0 ? (
            <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-10 text-center space-y-2">
              <Flame size={24} className="mx-auto text-[#F59E0B]" />
              <p className="font-display text-sm font-bold">No challenges yet</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {challenges.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-bold">{ch.title}</p>
                    <p className="line-clamp-2 text-xs text-[#525266] dark:text-[#B4B4C7]">
                      {ch.description}
                    </p>
                    <p className="text-[11px] font-semibold text-[#F59E0B]">
                      {ch.category} · +{ch.xp} XP · {ch.completions_count} completions
                      {ch.adult_only ? ' · 18+' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteChallenge(ch)}
                    aria-label="Delete challenge"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Class Modal */}
      {editingClass && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !classBusy && setEditingClass(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Edit Class</h3>
              <button
                type="button"
                onClick={() => !classBusy && setEditingClass(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>
            <input
              type="text"
              value={classNameDraft}
              onChange={(e) => setClassNameDraft(e.target.value)}
              placeholder="Class name"
              className="w-full min-h-[44px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
            />
            <textarea
              rows={3}
              value={classDescDraft}
              onChange={(e) => setClassDescDraft(e.target.value)}
              placeholder="Description"
              className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
            />
            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setEditingClass(null)}>
                Cancel
              </GradientButton>
              <GradientButton loading={classBusy} onClick={handleSaveClassEdit}>
                Save
              </GradientButton>
            </div>
          </div>
        </div>
      )}

      {/* Delete Class Confirm Modal */}
      {deletingClass && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !classBusy && setDeletingClass(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-3xl border border-rose-500/35 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-base font-bold text-rose-500">
              Delete "{deletingClass.name}"?
            </h3>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              This permanently removes the class and its membership list.
            </p>
            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setDeletingClass(null)}>
                Cancel
              </GradientButton>
              <button
                type="button"
                disabled={classBusy}
                onClick={handleDeleteClass}
                className="min-h-[48px] flex-1 rounded-full bg-rose-600 px-4 text-sm font-bold text-white cursor-pointer"
              >
                {classBusy ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
