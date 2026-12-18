import {
  BadgeCheck,
  Ban,
  Crown,
  Eraser,
  Gem,
  HeartOff,
  Search,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { TitleChip } from '../../components/TitleChip';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { AdminUserSearchResult, RingStyle } from '../../lib/types';

type UserFilter = 'all' | 'verified' | 'banned' | 'private';

type PendingUserAction =
  | { type: 'ban'; user: AdminUserSearchResult; ban: boolean }
  | { type: 'verify'; user: AdminUserSearchResult; verify: boolean }
  | { type: 'adjust_xp'; user: AdminUserSearchResult }
  | { type: 'adjust_gems'; user: AdminUserSearchResult }
  | { type: 'style'; user: AdminUserSearchResult }
  | { type: 'clear_profile'; user: AdminUserSearchResult }
  | { type: 'remove_dating'; user: AdminUserSearchResult }
  | { type: 'delete_user'; user: AdminUserSearchResult };

function getAdminActionError(err: unknown): string {
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message).toLowerCase()
      : '';
  if (msg.includes('cannot_ban_admin')) return "You can't ban the founder account";
  if (msg.includes('cannot_delete_founder')) return "You can't delete the founder account";
  if (msg.includes('forbidden_founder_only')) return 'Founder access required in Supabase.';
  if (msg.includes('does not exist') || msg.includes('could not find')) {
    return 'Run the Founder Super-Admin SQL in Stats tab first.';
  }
  return 'Could not complete moderation action right now.';
}

export function AdminUsers() {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [results, setResults] = useState<AdminUserSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  const [pending, setPending] = useState<PendingUserAction | null>(null);
  const [note, setNote] = useState('');
  const [amountInput, setAmountInput] = useState('100');
  const [deltaMode, setDeltaMode] = useState<'add' | 'remove'>('add');
  const [titleDraft, setTitleDraft] = useState('');
  const [ringDraft, setRingDraft] = useState<RingStyle | ''>('');
  const [busy, setBusy] = useState(false);

  const runSearch = useCallback(
    async (q: string) => {
      if (!isSupabaseConfigured) return;
      setLoading(true);
      try {
        const { data, error } = await supabase.rpc('admin_find_user', { q: q.trim() });
        if (error) throw error;
        const rows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;
        setResults(
          rows.map((u) => {
            const rawRing = u.ring_style ? String(u.ring_style) : null;
            const ringStyle =
              rawRing === 'gold' || rawRing === 'fire' || rawRing === 'neon' || rawRing === 'rainbow'
                ? rawRing
                : null;
            return {
              id: String(u.id ?? ''),
              username: String(u.username ?? ''),
              display_name: String(u.display_name ?? ''),
              avatar_url: u.avatar_url ? String(u.avatar_url) : null,
              county: u.county ? String(u.county) : null,
              xp: Number(u.xp ?? 0),
              gems: u.gems !== undefined ? Number(u.gems ?? 0) : undefined,
              email: u.email ? String(u.email) : null,
              ring_style: ringStyle,
              is_verified: Boolean(u.is_verified),
              is_banned: Boolean(u.is_banned),
              is_private: Boolean(u.is_private),
              bio: u.bio ? String(u.bio) : null,
              custom_title: u.custom_title ? String(u.custom_title) : null,
              created_at: String(u.created_at ?? new Date().toISOString()),
            };
          })
        );
      } catch {
        showToast('Could not search users.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runSearch(query);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  const filteredResults = useMemo(() => {
    if (filter === 'verified') return results.filter((u) => u.is_verified);
    if (filter === 'banned') return results.filter((u) => u.is_banned);
    if (filter === 'private') return results.filter((u) => u.is_private);
    return results;
  }, [filter, results]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const openModal = (action: PendingUserAction) => {
    setNote('');
    setAmountInput('100');
    setDeltaMode('add');
    setTitleDraft(action.user.custom_title ?? '');
    setRingDraft(action.user.ring_style ?? '');
    setPending(action);
  };

  const handleConfirm = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const cleanNote = note.trim() || null;
      if (pending.type === 'verify') {
        const { error } = await supabase.rpc('admin_set_verified', {
          uid: pending.user.id,
          v: pending.verify,
        });
        if (error) throw error;
        showToast(pending.verify ? 'User verified ✓' : 'Verification removed', 'success');
      } else if (pending.type === 'ban') {
        const { error } = await supabase.rpc('admin_ban_user', {
          uid: pending.user.id,
          ban: pending.ban,
          note: cleanNote,
        });
        if (error) throw error;
        showToast(pending.ban ? 'User banned 🚫' : 'User unbanned', 'success');
      } else if (pending.type === 'adjust_xp') {
        const amt = Math.max(1, parseInt(amountInput, 10) || 100);
        const signed = deltaMode === 'add' ? amt : -amt;
        const { error } = await supabase.rpc('admin_adjust_xp', {
          uid: pending.user.id,
          delta: signed,
          note: cleanNote,
        });
        if (error) {
          // Graceful fallback if only legacy admin_remove_xp exists
          if (deltaMode === 'remove') {
            const { error: fbErr } = await supabase.rpc('admin_remove_xp', {
              uid: pending.user.id,
              amount: amt,
              note: cleanNote,
            });
            if (fbErr) throw fbErr;
          } else {
            throw error;
          }
        }
        showToast(`${deltaMode === 'add' ? 'Added' : 'Removed'} ${amt} XP ⚡`, 'success');
      } else if (pending.type === 'adjust_gems') {
        const amt = Math.max(1, parseInt(amountInput, 10) || 100);
        const signed = deltaMode === 'add' ? amt : -amt;
        const { error } = await supabase.rpc('admin_adjust_gems', {
          uid: pending.user.id,
          delta: signed,
          note: cleanNote,
        });
        if (error) throw error;
        showToast(`${deltaMode === 'add' ? 'Granted' : 'Deducted'} ${amt} Gems 💎`, 'success');
      } else if (pending.type === 'style') {
        const { error } = await supabase.rpc('admin_set_profile_style', {
          uid: pending.user.id,
          p_title: titleDraft.trim() || null,
          p_ring: ringDraft || null,
        });
        if (error) throw error;
        showToast('Custom title & ring updated ✨', 'success');
      } else if (pending.type === 'clear_profile') {
        const { error } = await supabase.rpc('admin_clear_profile', {
          uid: pending.user.id,
          note: cleanNote,
        });
        if (error) throw error;
        showToast('Profile bio & photo cleared', 'success');
      } else if (pending.type === 'remove_dating') {
        const { error } = await supabase.rpc('admin_remove_dating', {
          uid: pending.user.id,
          note: cleanNote,
        });
        if (error) throw error;
        showToast('Dating profile removed', 'success');
      } else if (pending.type === 'delete_user') {
        const { error } = await supabase.rpc('admin_delete_user', {
          uid: pending.user.id,
          note: cleanNote,
        });
        if (error) throw error;
        showToast(`Account @${pending.user.username} deleted`, 'success');
      }
      setPending(null);
      await runSearch(query);
    } catch (err) {
      showToast(getAdminActionError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="flex items-center rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]"
      >
        <Search size={16} className="shrink-0 text-[#76768C]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search @username, name, county or email…"
          aria-label="Search users"
          className="w-full min-h-[44px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
        />
      </form>

      <div className="grid grid-cols-4 gap-1.5">
        {(
          [
            { id: 'all', label: `All (${results.length})` },
            { id: 'verified', label: `Verified (${results.filter((u) => u.is_verified).length})` },
            { id: 'banned', label: `Banned (${results.filter((u) => u.is_banned).length})` },
            { id: 'private', label: `Private (${results.filter((u) => u.is_private).length})` },
          ] as const
        ).map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`min-h-[34px] rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-brand-gradient text-white shadow-sm'
                  : 'border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7]'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8" />
          ))}
        </div>
      ) : filteredResults.length === 0 ? (
        <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
          No users matched your search.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredResults.map((u) => (
            <div
              key={u.id}
              className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5 space-y-3"
            >
              <Link to={`/profile/${u.id}`} className="flex items-center gap-3">
                <Avatar src={u.avatar_url} name={u.display_name || u.username} size="md" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="flex items-center gap-1 truncate text-sm font-bold">
                      <span className="truncate">{u.display_name}</span>
                      {u.is_verified && <VerifiedBadge size={13} />}
                    </p>
                    {u.custom_title && <TitleChip title={u.custom_title} />}
                    {u.is_banned && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-500">
                        Banned
                      </span>
                    )}
                    {u.is_private && (
                      <span className="text-[11px]" title="Private account">
                        🔒
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                    @{u.username} · {u.xp.toLocaleString()} XP
                    {u.gems !== undefined ? ` · ${u.gems.toLocaleString()} 💎` : ''}
                    {u.county ? ` · ${u.county}` : ''}
                  </p>
                  {u.email && (
                    <p className="truncate font-mono text-[10.5px] text-[#76768C] dark:text-[#8E8EA8]">
                      {u.email}
                    </p>
                  )}
                </div>
              </Link>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => openModal({ type: 'verify', user: u, verify: !u.is_verified })}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 text-[11px] font-bold text-sky-500 cursor-pointer"
                >
                  <BadgeCheck size={12} />
                  <span>{u.is_verified ? 'Unverify' : 'Verify'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'adjust_xp', user: u })}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-500 cursor-pointer"
                >
                  <Zap size={12} />
                  <span>XP +/-</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'adjust_gems', user: u })}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-[#EC4899]/30 bg-[#EC4899]/10 px-2.5 text-[11px] font-bold text-[#EC4899] cursor-pointer"
                >
                  <Gem size={12} />
                  <span>Gems +/-</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'style', user: u })}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-[#7C3AED]/30 bg-[#7C3AED]/10 px-2.5 text-[11px] font-bold text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                >
                  <Crown size={12} />
                  <span>Title &amp; Ring</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'ban', user: u, ban: !u.is_banned })}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500 cursor-pointer"
                >
                  <Ban size={12} />
                  <span>{u.is_banned ? 'Unban' : 'Ban'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'clear_profile', user: u })}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-black/10 dark:border-white/12 px-2.5 text-[11px] font-bold cursor-pointer"
                >
                  <Eraser size={12} />
                  <span>Clear profile</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'remove_dating', user: u })}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-pink-500/30 bg-pink-500/10 px-2.5 text-[11px] font-bold text-pink-500 cursor-pointer"
                >
                  <HeartOff size={12} />
                  <span>Remove dating</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'delete_user', user: u })}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-rose-600/35 bg-rose-600/10 px-2.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !busy && setPending(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {pending.type === 'verify'
                  ? `${pending.verify ? 'Verify' : 'Unverify'} @${pending.user.username}?`
                  : pending.type === 'ban'
                  ? `${pending.ban ? 'Ban' : 'Unban'} @${pending.user.username}?`
                  : pending.type === 'adjust_xp'
                  ? `Adjust XP for @${pending.user.username}`
                  : pending.type === 'adjust_gems'
                  ? `Adjust Gems for @${pending.user.username}`
                  : pending.type === 'style'
                  ? `Style @${pending.user.username}`
                  : pending.type === 'clear_profile'
                  ? `Clear profile of @${pending.user.username}?`
                  : pending.type === 'remove_dating'
                  ? `Remove dating profile of @${pending.user.username}?`
                  : `Permanently delete @${pending.user.username}?`}
              </h3>
              <button
                type="button"
                onClick={() => !busy && setPending(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            {(pending.type === 'adjust_xp' || pending.type === 'adjust_gems') && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F6F6FA] dark:bg-[#0B0B12] p-1">
                  <button
                    type="button"
                    onClick={() => setDeltaMode('add')}
                    className={`min-h-[36px] rounded-xl text-xs font-bold cursor-pointer ${
                      deltaMode === 'add'
                        ? 'bg-emerald-500 text-white'
                        : 'text-[#525266] dark:text-[#9898B0]'
                    }`}
                  >
                    + Give {pending.type === 'adjust_xp' ? 'XP' : 'Gems'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeltaMode('remove')}
                    className={`min-h-[36px] rounded-xl text-xs font-bold cursor-pointer ${
                      deltaMode === 'remove'
                        ? 'bg-rose-500 text-white'
                        : 'text-[#525266] dark:text-[#9898B0]'
                    }`}
                  >
                    - Deduct {pending.type === 'adjust_xp' ? 'XP' : 'Gems'}
                  </button>
                </div>

                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm font-bold focus:border-[#EC4899] focus:outline-none"
                />
              </div>
            )}

            {pending.type === 'style' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
                    Custom Title (e.g. Founder 👑, Top Creator)
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    placeholder="Leave empty to clear title"
                    className="w-full min-h-[44px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
                    Avatar Ring Style
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(['', 'gold', 'fire', 'neon', 'rainbow'] as const).map((r) => (
                      <button
                        key={r || 'none'}
                        type="button"
                        onClick={() => setRingDraft(r)}
                        className={`min-h-[36px] rounded-xl text-[11px] font-bold capitalize cursor-pointer ${
                          ringDraft === r
                            ? 'bg-brand-gradient text-white'
                            : 'border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12]'
                        }`}
                      >
                        {r || 'None'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {pending.type === 'delete_user' && (
              <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-500">
                Warning: This permanently deletes @{pending.user.username}&apos;s account, posts,
                messages, and profile from Supabase.
              </p>
            )}

            {pending.type !== 'verify' && pending.type !== 'style' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
                  Moderator note (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  placeholder="Reason for audit log..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
                />
              </div>
            )}

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setPending(null)}>
                Cancel
              </GradientButton>
              <GradientButton loading={busy} onClick={handleConfirm}>
                <span className="inline-flex items-center gap-1">
                  <Sparkles size={14} />
                  <span>Confirm</span>
                </span>
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
