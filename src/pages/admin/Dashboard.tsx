import {
  Activity,
  BellRing,
  CheckCircle2,
  Copy,
  Crown,
  Database,
  Download,
  FileText,
  Film,
  Flag,
  Gem,
  GraduationCap,
  Heart,
  Layers,
  RefreshCw,
  ShieldCheck,
  Target,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { StorageCard } from '../../components/admin/StorageCard';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { AdminStats } from '../../lib/types';

export type AdminDashboardTabJump =
  | 'dashboard'
  | 'content'
  | 'users'
  | 'community'
  | 'reports'
  | 'seed'
  | 'log';

const FOUNDER_SQL_ASSET = '/assets/aistudio/founder_super_admin.sql';
const UPLOAD_RLS_FIX_SQL_ASSET = '/assets/aistudio/fix_comments_upload_rls.sql';

export function AdminDashboard({
  rpcReady,
  onRecheckRpc,
  onJumpTab,
}: {
  rpcReady: boolean | null;
  onRecheckRpc: () => Promise<void>;
  onJumpTab: (tab: AdminDashboardTabJump) => void;
}) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sqlBusy, setSqlBusy] = useState<'copy' | 'download' | 'rls-copy' | 'rls-download' | null>(
    null
  );
  const [pullOffset, setPullOffset] = useState(0);
  const startYRef = useRef<number | null>(null);

  const loadStats = useCallback(
    async (isManual = false) => {
      if (!isSupabaseConfigured) {
        setLoading(false);
        return;
      }
      if (isManual) setRefreshing(true);
      try {
        const { data, error } = await supabase.rpc('admin_stats');
        if (error) throw error;
        const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
        if (row) {
          setStats({
            total_users: Number(row.total_users ?? 0),
            active_today: Number(row.active_today ?? 0),
            posts_today: Number(row.posts_today ?? 0),
            total_posts: row.total_posts !== undefined ? Number(row.total_posts ?? 0) : undefined,
            active_stories:
              row.active_stories !== undefined ? Number(row.active_stories ?? 0) : undefined,
            total_classes:
              row.total_classes !== undefined ? Number(row.total_classes ?? 0) : undefined,
            dares_completed: Number(row.dares_completed ?? 0),
            open_reports: Number(row.open_reports ?? 0),
            new_signups_week: Number(row.new_signups_week ?? 0),
            active_dating_profiles: Number(row.active_dating_profiles ?? 0),
            total_xp: Number(row.total_xp ?? 0),
            total_gems: row.total_gems !== undefined ? Number(row.total_gems ?? 0) : undefined,
          });
        }
      } catch {
        // Fallback count queries if admin_stats RPC hasn't been installed yet
        try {
          const [uRes, pRes, rRes] = await Promise.all([
            supabase.from('profiles').select('id', { count: 'exact', head: true }),
            supabase.from('posts').select('id', { count: 'exact', head: true }),
            supabase.from('classes').select('id', { count: 'exact', head: true }),
          ]);
          setStats({
            total_users: Number(uRes.count ?? 0),
            active_today: 0,
            posts_today: 0,
            total_posts: Number(pRes.count ?? 0),
            total_classes: Number(rRes.count ?? 0),
            dares_completed: 0,
            open_reports: 0,
            new_signups_week: 0,
            active_dating_profiles: 0,
            total_xp: 0,
          });
        } catch {
          showToast('Could not load admin stats.', 'error');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void loadStats(false);
  }, [loadStats]);

  const handleCopySql = async () => {
    if (sqlBusy) return;
    setSqlBusy('copy');
    try {
      const res = await fetch(FOUNDER_SQL_ASSET);
      if (!res.ok) throw new Error('missing');
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      showToast('Founder Super-Admin SQL copied! Paste in Supabase SQL Editor & Run.', 'success');
    } catch {
      showToast('Could not copy SQL — use Download .sql instead.', 'error');
    } finally {
      setSqlBusy(null);
    }
  };

  const handleDownloadSql = async () => {
    if (sqlBusy) return;
    setSqlBusy('download');
    try {
      const res = await fetch(FOUNDER_SQL_ASSET);
      if (!res.ok) throw new Error('missing');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'founder_super_admin.sql';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Downloaded founder_super_admin.sql', 'success');
    } catch {
      showToast('Could not download SQL file.', 'error');
    } finally {
      setSqlBusy(null);
    }
  };

  const handleCopyRlsFixSql = async () => {
    if (sqlBusy) return;
    setSqlBusy('rls-copy');
    try {
      const res = await fetch(UPLOAD_RLS_FIX_SQL_ASSET);
      if (!res.ok) throw new Error('missing');
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      showToast('Upload & Comments RLS Fix SQL copied! Run in Supabase SQL Editor.', 'success');
    } catch {
      showToast('Could not copy SQL — use Download instead.', 'error');
    } finally {
      setSqlBusy(null);
    }
  };

  const handleDownloadRlsFixSql = async () => {
    if (sqlBusy) return;
    setSqlBusy('rls-download');
    try {
      const res = await fetch(UPLOAD_RLS_FIX_SQL_ASSET);
      if (!res.ok) throw new Error('missing');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fix_comments_upload_rls.sql';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Downloaded fix_comments_upload_rls.sql', 'success');
    } catch {
      showToast('Could not download SQL file.', 'error');
    } finally {
      setSqlBusy(null);
    }
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (window.scrollY <= 4) {
      startYRef.current = e.touches[0].clientY;
    } else {
      startYRef.current = null;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const dy = e.touches[0].clientY - startYRef.current;
    if (dy > 0) setPullOffset(Math.min(72, dy * 0.45));
  };

  const handleTouchEnd = () => {
    if (pullOffset > 44) {
      void loadStats(true);
    }
    setPullOffset(0);
    startYRef.current = null;
  };

  const cards = [
    {
      label: 'Total users',
      value: stats?.total_users ?? 0,
      Icon: Users,
      accent: 'text-[#7C3AED] bg-[#7C3AED]/12',
      onClick: () => onJumpTab('users'),
    },
    {
      label: 'Active today',
      value: stats?.active_today ?? 0,
      Icon: Activity,
      accent: 'text-emerald-500 bg-emerald-500/12',
    },
    {
      label: 'Total posts',
      value: stats?.total_posts ?? stats?.posts_today ?? 0,
      Icon: Layers,
      accent: 'text-[#EC4899] bg-[#EC4899]/12',
      onClick: () => onJumpTab('content'),
    },
    {
      label: 'Posts today',
      value: stats?.posts_today ?? 0,
      Icon: FileText,
      accent: 'text-fuchsia-500 bg-fuchsia-500/12',
      onClick: () => onJumpTab('content'),
    },
    {
      label: 'Active stories',
      value: stats?.active_stories ?? 0,
      Icon: Film,
      accent: 'text-orange-500 bg-orange-500/12',
      onClick: () => onJumpTab('content'),
    },
    {
      label: 'Classes',
      value: stats?.total_classes ?? 0,
      Icon: GraduationCap,
      accent: 'text-indigo-500 bg-indigo-500/12',
      onClick: () => onJumpTab('community'),
    },
    {
      label: 'Open reports',
      value: stats?.open_reports ?? 0,
      Icon: Flag,
      accent: 'text-rose-500 bg-rose-500/12',
      onClick: () => onJumpTab('reports'),
    },
    {
      label: 'Dares completed',
      value: stats?.dares_completed ?? 0,
      Icon: Target,
      accent: 'text-[#F59E0B] bg-[#F59E0B]/12',
      onClick: () => onJumpTab('community'),
    },
    {
      label: 'New signups (7d)',
      value: stats?.new_signups_week ?? 0,
      Icon: UserPlus,
      accent: 'text-sky-500 bg-sky-500/12',
    },
    {
      label: 'Dating profiles',
      value: stats?.active_dating_profiles ?? 0,
      Icon: Heart,
      accent: 'text-pink-500 bg-pink-500/12',
    },
    {
      label: 'Total XP earned',
      value: stats?.total_xp ?? 0,
      Icon: Zap,
      accent: 'text-amber-500 bg-amber-500/12',
    },
    {
      label: 'Total Gems',
      value: stats?.total_gems ?? 0,
      Icon: Gem,
      accent: 'text-cyan-500 bg-cyan-500/12',
    },
  ];

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="space-y-4"
    >
      {/* Founder Identity & Refresh Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-500">
            <Crown size={12} />
            <span>Theophilux Founder Only</span>
          </span>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => {
            void loadStats(true);
            void onRecheckRpc();
          }}
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
          <span>{pullOffset > 20 ? 'Release…' : 'Refresh'}</span>
        </button>
      </div>

      {/* Quick Control Shortcuts */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onJumpTab('content')}
          className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3 text-center hover:border-[#EC4899]/40 cursor-pointer"
        >
          <Layers size={18} className="text-[#EC4899]" />
          <span className="text-[11px] font-bold">Posts &amp; Stories</span>
        </button>
        <button
          type="button"
          onClick={() => onJumpTab('community')}
          className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3 text-center hover:border-[#7C3AED]/40 cursor-pointer"
        >
          <BellRing size={18} className="text-[#7C3AED]" />
          <span className="text-[11px] font-bold">Broadcast &amp; Dares</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/games/caption-this?tab=admin')}
          className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-3 text-center hover:bg-[#F59E0B]/15 cursor-pointer"
        >
          <Crown size={18} className="text-[#F59E0B]" />
          <span className="text-[11px] font-bold text-[#F59E0B]">Caption Studio</span>
        </button>
      </div>

      {/* Stats Cards */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {cards.map((card) => {
            const Icon = card.Icon;
            const Wrapper = card.onClick ? 'button' : 'div';
            return (
              <Wrapper
                key={card.label}
                type={card.onClick ? 'button' : undefined}
                onClick={card.onClick}
                className={`rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 text-left space-y-2 ${
                  card.onClick ? 'cursor-pointer hover:border-[#EC4899]/40' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.accent}`}
                  >
                    <Icon size={17} />
                  </span>
                </div>
                <div>
                  <p className="font-display text-2xl font-extrabold tabular-nums">
                    {card.value.toLocaleString()}
                  </p>
                  <p className="text-xs font-medium text-[#76768C] dark:text-[#9898B0]">
                    {card.label}
                  </p>
                </div>
              </Wrapper>
            );
          })}
        </div>
      )}

      {/* Storage Card (R2 / Supabase + Sweep) */}
      <StorageCard />

      {/* Founder Super-Admin SQL Bridge */}
      <section className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED]/12 text-[#7C3AED]">
              <Database size={18} />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold">Founder Database Permissions SQL</h3>
              <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                Locked exclusively to mogakatheophilus310@gmail.com
              </p>
            </div>
          </div>

          {rpcReady === true ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-extrabold text-emerald-500">
              <CheckCircle2 size={11} />
              <span>Active</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[10.5px] font-extrabold text-amber-500">
              <ShieldCheck size={11} />
              <span>Setup SQL</span>
            </span>
          )}
        </div>

        <p className="text-[11.5px] leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
          Run this idempotent SQL once in{' '}
          <strong className="text-[#111118] dark:text-white">
            Supabase Dashboard &rarr; SQL Editor
          </strong>{' '}
          to enable every admin action (posts, stories, XP, Gems, classes, broadcasts, bans &amp;
          deletions) strictly for your account.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={sqlBusy !== null}
            onClick={handleCopySql}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-brand-gradient px-3 text-xs font-bold text-white shadow-sm cursor-pointer active:scale-[0.98]"
          >
            <Copy size={13} />
            <span>{sqlBusy === 'copy' ? 'Copying…' : 'Copy Admin SQL'}</span>
          </button>

          <button
            type="button"
            disabled={sqlBusy !== null}
            onClick={handleDownloadSql}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-black/12 dark:border-white/15 px-3 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer active:scale-[0.98]"
          >
            <Download size={13} />
            <span>{sqlBusy === 'download' ? 'Downloading…' : 'Download .sql'}</span>
          </button>
        </div>

        <div className="pt-2 border-t border-black/8 dark:border-white/8 space-y-2">
          <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
            Fix Post Upload &amp; Comments RLS (<code className="font-mono">42501</code>):
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={sqlBusy !== null}
              onClick={handleCopyRlsFixSql}
              className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#EC4899]/35 bg-[#EC4899]/10 px-3 text-[11px] font-bold text-[#EC4899] hover:bg-[#EC4899]/15 cursor-pointer active:scale-[0.98]"
            >
              <Copy size={12} />
              <span>{sqlBusy === 'rls-copy' ? 'Copying…' : 'Copy RLS Fix SQL'}</span>
            </button>

            <button
              type="button"
              disabled={sqlBusy !== null}
              onClick={handleDownloadRlsFixSql}
              className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-black/12 dark:border-white/15 px-3 text-[11px] font-bold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer active:scale-[0.98]"
            >
              <Download size={12} />
              <span>{sqlBusy === 'rls-download' ? 'Downloading…' : 'Download RLS Fix'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
