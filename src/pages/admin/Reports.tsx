import { Ban, CheckCircle2, Eraser, Flag, Trash2, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { useToast } from '../../hooks/useToast';
import { deleteMedia } from '../../lib/mediaDelete';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { formatTimeAgo } from '../../lib/timeUtils';
import type { AdminReport } from '../../lib/types';

type ReportStatusFilter = 'open' | 'resolved';

type PendingAction =
  | { type: 'delete_post'; report: AdminReport }
  | { type: 'ban_user'; report: AdminReport; ban: boolean }
  | { type: 'remove_xp'; report: AdminReport }
  | { type: 'clear_profile'; report: AdminReport }
  | { type: 'resolve'; report: AdminReport };

function getAdminActionError(err: unknown): string {
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message).toLowerCase()
      : '';
  if (msg.includes('cannot_ban_admin')) return "You can't ban an admin";
  return 'Could not complete moderation action right now.';
}

export function AdminReports() {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>('open');
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [note, setNote] = useState('');
  const [xpAmount, setXpAmount] = useState('50');
  const [busy, setBusy] = useState(false);

  const loadReports = useCallback(
    async (st: ReportStatusFilter) => {
      if (!isSupabaseConfigured) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const { data, error } = await supabase.rpc('admin_reports', { st });
        if (error) throw error;
        const rows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;
        setReports(
          rows.map((r) => ({
            id: String(r.id ?? ''),
            reporter_id: String(r.reporter_id ?? ''),
            reporter_username: r.reporter_username ? String(r.reporter_username) : null,
            target_user_id: r.target_user_id ? String(r.target_user_id) : null,
            target_username: r.target_username ? String(r.target_username) : null,
            target_display_name: r.target_display_name ? String(r.target_display_name) : null,
            target_avatar_url: r.target_avatar_url ? String(r.target_avatar_url) : null,
            target_is_banned: Boolean(r.target_is_banned),
            target_is_verified: Boolean(r.target_is_verified),
            post_id: r.post_id ? String(r.post_id) : null,
            post_caption: r.post_caption ? String(r.post_caption) : null,
            post_media_url: r.post_media_url ? String(r.post_media_url) : null,
            reason: String(r.reason ?? 'Reported'),
            status: String(r.status ?? st),
            created_at: String(r.created_at ?? new Date().toISOString()),
          }))
        );
      } catch {
        showToast('Could not load reports.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void loadReports(statusFilter);
  }, [loadReports, statusFilter]);

  const openActionModal = (action: PendingAction) => {
    setNote('');
    setXpAmount('50');
    setPending(action);
  };

  const handleConfirmAction = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const cleanNote = note.trim() || null;
      if (pending.type === 'delete_post' && pending.report.post_id) {
        const { error } = await supabase.rpc('admin_delete_post', {
          pid: pending.report.post_id,
          note: cleanNote,
        });
        if (error) throw error;
        if (pending.report.post_media_url) {
          void deleteMedia([pending.report.post_media_url]);
        }
        showToast('Post deleted by admin', 'success');
      } else if (pending.type === 'ban_user' && pending.report.target_user_id) {
        const { error } = await supabase.rpc('admin_ban_user', {
          uid: pending.report.target_user_id,
          ban: pending.ban,
          note: cleanNote,
        });
        if (error) throw error;
        showToast(pending.ban ? 'User banned 🚫' : 'User unbanned', 'success');
      } else if (pending.type === 'remove_xp' && pending.report.target_user_id) {
        const amt = Math.max(1, parseInt(xpAmount, 10) || 50);
        const { error } = await supabase.rpc('admin_remove_xp', {
          uid: pending.report.target_user_id,
          amount: amt,
          note: cleanNote,
        });
        if (error) throw error;
        showToast(`Removed ${amt} XP`, 'success');
      } else if (pending.type === 'clear_profile' && pending.report.target_user_id) {
        const { error } = await supabase.rpc('admin_clear_profile', {
          uid: pending.report.target_user_id,
          note: cleanNote,
        });
        if (error) throw error;
        showToast('Profile bio & photo cleared', 'success');
      } else if (pending.type === 'resolve') {
        const { error } = await supabase.rpc('admin_resolve_report', {
          rid: pending.report.id,
          res: cleanNote || 'Resolved by moderator',
        });
        if (error) throw error;
        showToast('Report marked resolved', 'success');
      }
      setPending(null);
      await loadReports(statusFilter);
    } catch (err) {
      showToast(getAdminActionError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white dark:bg-[#15151F] border border-black/8 dark:border-white/10 p-1">
        {(['open', 'resolved'] as const).map((st) => {
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[38px] rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                active
                  ? 'bg-brand-gradient text-white shadow-sm'
                  : 'text-[#525266] dark:text-[#9898B0]'
              }`}
            >
              {st}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8" />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-10 text-center space-y-2">
          <Flag size={24} className="mx-auto text-[#EC4899]" />
          <p className="font-display text-sm font-bold">
            No {statusFilter} reports
          </p>
          <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
            The community feed is looking clean.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <div
              key={report.id}
              className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold text-rose-500">
                    Reason: {report.reason}
                  </p>
                  <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                    Reported by @{report.reporter_username || report.reporter_id.slice(0, 6)} ·{' '}
                    {formatTimeAgo(report.created_at)}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-black/6 dark:bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase">
                  {report.status}
                </span>
              </div>

              {report.target_user_id && (
                <Link
                  to={`/profile/${report.target_user_id}`}
                  className="flex items-center gap-2.5 rounded-xl bg-[#F6F6FA] dark:bg-[#0B0B12] p-2.5"
                >
                  <Avatar
                    src={report.target_avatar_url}
                    name={report.target_display_name || report.target_username || 'User'}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold">
                      {report.target_display_name || report.target_username || 'Target user'}
                    </p>
                    <p className="truncate text-[11px] text-[#76768C] dark:text-[#9898B0]">
                      @{report.target_username || report.target_user_id.slice(0, 8)}
                      {report.target_is_banned ? ' · Banned' : ''}
                    </p>
                  </div>
                </Link>
              )}

              {report.post_id && (
                <Link
                  to={`/post/${report.post_id}`}
                  className="flex items-center gap-2.5 rounded-xl border border-black/6 dark:border-white/8 p-2"
                >
                  {report.post_media_url && (
                    <img
                      src={report.post_media_url}
                      alt="Reported post"
                      loading="lazy"
                      className="h-12 w-12 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <p className="line-clamp-2 text-xs text-[#525266] dark:text-[#B4B4C7]">
                    {report.post_caption || `Post #${report.post_id.slice(0, 6)}`}
                  </p>
                </Link>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1">
                {report.post_id && (
                  <button
                    type="button"
                    onClick={() => openActionModal({ type: 'delete_post', report })}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500 cursor-pointer"
                  >
                    <Trash2 size={12} />
                    <span>Delete post</span>
                  </button>
                )}

                {report.target_user_id && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        openActionModal({
                          type: 'ban_user',
                          report,
                          ban: !report.target_is_banned,
                        })
                      }
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500 cursor-pointer"
                    >
                      <Ban size={12} />
                      <span>{report.target_is_banned ? 'Unban' : 'Ban user'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openActionModal({ type: 'remove_xp', report })}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-500 cursor-pointer"
                    >
                      <Zap size={12} />
                      <span>Remove XP</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openActionModal({ type: 'clear_profile', report })}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-black/10 dark:border-white/12 px-2.5 text-[11px] font-bold cursor-pointer"
                    >
                      <Eraser size={12} />
                      <span>Clear profile</span>
                    </button>
                  </>
                )}

                {statusFilter === 'open' && (
                  <button
                    type="button"
                    onClick={() => openActionModal({ type: 'resolve', report })}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-emerald-500/15 px-2.5 text-[11px] font-bold text-emerald-500 cursor-pointer"
                  >
                    <CheckCircle2 size={12} />
                    <span>Resolve</span>
                  </button>
                )}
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
            className="w-full max-w-[380px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {pending.type === 'delete_post'
                  ? 'Delete reported post?'
                  : pending.type === 'ban_user'
                  ? pending.ban
                    ? 'Ban user?'
                    : 'Unban user?'
                  : pending.type === 'remove_xp'
                  ? 'Remove XP'
                  : pending.type === 'clear_profile'
                  ? 'Clear bio & photo?'
                  : 'Resolve report'}
              </h3>
              <button
                type="button"
                onClick={() => !busy && setPending(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            {pending.type === 'remove_xp' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
                  XP amount to deduct
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={xpAmount}
                  onChange={(e) => setXpAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
                Moderator note (optional)
              </label>
              <textarea
                rows={3}
                maxLength={240}
                placeholder="Reason or audit note..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
              />
            </div>

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setPending(null)}>
                Cancel
              </GradientButton>
              <GradientButton loading={busy} onClick={handleConfirmAction}>
                Confirm
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
