import { Ban, Flag, ShieldCheck, UserCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { DATING_REPORT_REASONS } from '../../lib/datingConstants';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { BlockedUserItem } from '../../lib/types';

const SAFETY_TIPS = [
  {
    emoji: '☕',
    title: 'Meet in busy public places',
    body: 'Choose a well-known cafe, mall, or restaurant for your first meet-up.',
  },
  {
    emoji: '🗣️',
    title: 'Tell a friend or family member',
    body: 'Share where you are going, who you are meeting, and when you expect to be back.',
  },
  {
    emoji: '📹',
    title: 'Video chat first',
    body: 'Do a quick call before meeting in person so you know they match their photos.',
  },
  {
    emoji: '💸',
    title: 'Never send M-Pesa or money',
    body: 'Never send money, fare, or airtime to anyone you have not met in person.',
  },
  {
    emoji: '🏠',
    title: "Don't share your home address",
    body: 'Keep your estate, hostel, or workplace private until genuine trust is built.',
  },
  {
    emoji: '🚨',
    title: 'Trust your gut & report',
    body: 'If something feels off, leave immediately and block/report the profile.',
  },
] as const;

export function Safety() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(true);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);
  const [showBlockList, setShowBlockList] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(DATING_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const loadBlocks = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setBlocksLoading(false);
      return;
    }

    setBlocksLoading(true);
    try {
      const { data: blockRows, error: bErr } = await supabase
        .from('blocks')
        .select('blocked_id')
        .eq('blocker_id', user.id);
      if (bErr) throw bErr;

      const ids = (blockRows ?? []).map((b) => String(b.blocked_id));
      if (ids.length === 0) {
        setBlockedUsers([]);
        return;
      }

      const { data: profData } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .in('id', ids);

      const map = new Map<string, BlockedUserItem>();
      for (const p of (profData ?? []) as Array<Record<string, unknown>>) {
        const id = String(p.id);
        map.set(id, {
          blocked_id: id,
          username: String(p.username ?? 'member'),
          display_name: String(p.display_name ?? p.username ?? 'Member'),
          avatar_url: p.avatar_url ? String(p.avatar_url) : null,
        });
      }

      setBlockedUsers(
        ids.map(
          (id) =>
            map.get(id) ?? {
              blocked_id: id,
              username: 'user',
              display_name: 'Blocked Member',
              avatar_url: null,
            }
        )
      );
    } catch {
      setBlockedUsers([]);
    } finally {
      setBlocksLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadBlocks();
  }, [loadBlocks]);

  const handleUnblock = async (blockedId: string) => {
    if (!user || !isSupabaseConfigured || unblockingId) return;
    setUnblockingId(blockedId);
    const prev = blockedUsers;
    setBlockedUsers((curr) => curr.filter((b) => b.blocked_id !== blockedId));

    try {
      const { error: delErr } = await supabase
        .from('blocks')
        .delete()
        .eq('blocker_id', user.id)
        .eq('blocked_id', blockedId);
      if (delErr) throw delErr;
      showToast('User unblocked.', 'info');
    } catch {
      setBlockedUsers(prev);
      showToast('Could not unblock right now.', 'error');
    } finally {
      setUnblockingId(null);
    }
  };

  const handleSubmitProblem = async () => {
    if (!user || !isSupabaseConfigured || reportBusy) return;
    setReportBusy(true);
    try {
      const composedReason = reportDetails.trim()
        ? `${reportReason}: ${reportDetails.trim()}`
        : reportReason;

      const { error: repErr } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: user.id,
        reason: `[Dating Safety] ${composedReason}`,
      });
      if (repErr) throw repErr;

      setReportOpen(false);
      setReportDetails('');
      showToast('Report received. Our safety team will review it 💜', 'success');
    } catch {
      showToast('Could not send report right now.', 'error');
    } finally {
      setReportBusy(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col px-4 pt-3 pb-6 space-y-4">
      <div className="rounded-[24px] border border-[#D4AF37]/30 bg-gradient-to-br from-[#16141C] via-[#26111B] to-[#1A1612] p-5 text-[#F5F3EE] lounge-card-shadow space-y-1.5">
        <div className="flex items-center gap-2">
          <ShieldCheck size={20} className="text-[#F3D98B]" />
          <h2 className="font-editorial text-[26px] font-semibold leading-none">
            Open Lounge Safety
          </h2>
        </div>
        <p className="text-xs text-white/80 leading-relaxed">
          Your peace of mind always comes first in Theophilux Lounge. Keep these habits in mind whenever chatting or meeting someone new.
        </p>
      </div>

      <div className="space-y-2.5">
        {SAFETY_TIPS.map((tip) => (
          <div
            key={tip.title}
            className="flex items-start gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5"
          >
            <span className="text-xl leading-none pt-0.5" aria-hidden="true">
              {tip.emoji}
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold">{tip.title}</p>
              <p className="text-xs text-[#525266] dark:text-[#B4B4C7] leading-relaxed">
                {tip.body}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <GradientButton variant="secondary" onClick={() => setReportOpen(true)}>
          <span className="inline-flex items-center gap-1.5">
            <Flag size={15} className="text-amber-500" />
            <span>Report a problem</span>
          </span>
        </GradientButton>

        <GradientButton variant="secondary" onClick={() => setShowBlockList(true)}>
          <span className="inline-flex items-center gap-1.5">
            <Ban size={15} className="text-rose-500" />
            <span>Block list ({blockedUsers.length})</span>
          </span>
        </GradientButton>
      </div>

      {/* Block List Sheet */}
      {showBlockList && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Block list"
          onClick={() => setShowBlockList(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-[70dvh] w-full max-w-[440px] flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
              <h3 className="font-display text-base font-bold">Blocked accounts</h3>
              <button
                type="button"
                onClick={() => setShowBlockList(false)}
                aria-label="Close block list"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {blocksLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-14 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8"
                    />
                  ))}
                </div>
              ) : blockedUsers.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <UserCheck size={28} className="mx-auto text-emerald-500" />
                  <p className="text-sm font-semibold">No blocked users</p>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                    Anyone you block will appear here so you can unblock them later.
                  </p>
                </div>
              ) : (
                blockedUsers.map((person) => (
                  <div
                    key={person.blocked_id}
                    className="flex items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 p-2.5"
                  >
                    <Avatar
                      src={person.avatar_url}
                      name={person.display_name}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{person.display_name}</p>
                      <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                        @{person.username}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={unblockingId === person.blocked_id}
                      onClick={() => handleUnblock(person.blocked_id)}
                      className="min-h-[38px] shrink-0 rounded-full border border-black/12 dark:border-white/15 px-4 text-xs font-semibold hover:border-[#EC4899] cursor-pointer"
                    >
                      {unblockingId === person.blocked_id ? '...' : 'Unblock'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report a Problem Modal */}
      {reportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report a problem"
          onClick={() => setReportOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Report a safety issue</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                aria-label="Close report"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              {DATING_REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReportReason(r)}
                  className={`flex min-h-[42px] w-full items-center rounded-2xl border px-4 text-xs font-semibold cursor-pointer ${
                    reportReason === r
                      ? 'border-[#EC4899] bg-[#EC4899]/10 text-[#EC4899]'
                      : 'border-black/10 dark:border-white/10'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              maxLength={300}
              placeholder="Tell us what happened (optional)..."
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 py-2.5 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
            />

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setReportOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleSubmitProblem} loading={reportBusy}>
                Submit
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
