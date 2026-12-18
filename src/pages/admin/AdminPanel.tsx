import {
  ArrowLeft,
  Crown,
  Database,
  Flag,
  Globe,
  Home,
  Layers,
  LayoutDashboard,
  ScrollText,
  Shield,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { MobileShell } from '../../components/MobileShell';
import { useIsAdmin } from '../../hooks/useIsAdmin';
import { AdminCommunity } from './Community';
import { AdminContent } from './Content';
import { AdminDashboard, type AdminDashboardTabJump } from './Dashboard';
import { AdminLog } from './Log';
import { AdminReports } from './Reports';
import { AdminSeedUsers } from './SeedUsers';
import { AdminUsers } from './Users';

type AdminTab = AdminDashboardTabJump;

const VALID_TABS: AdminTab[] = [
  'dashboard',
  'content',
  'users',
  'community',
  'reports',
  'seed',
  'log',
];

export function AdminPanel() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAdmin, checking, rpcReady, recheckAdmin } = useIsAdmin();

  const initialTab = VALID_TABS.includes(searchParams.get('tab') as AdminTab)
    ? (searchParams.get('tab') as AdminTab)
    : 'dashboard';

  const [tab, setTab] = useState<AdminTab>(initialTab);

  const selectTab = (next: AdminTab) => {
    setTab(next);
    setSearchParams(next === 'dashboard' ? {} : { tab: next }, { replace: true });
  };

  if (checking) {
    return (
      <MobileShell>
        <div className="flex flex-1 items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#EC4899] border-t-transparent" />
        </div>
      </MobileShell>
    );
  }

  // Strictly lock to founder account (mogakatheophilus310@gmail.com) — silently redirect everyone else
  if (!isAdmin) {
    return <Navigate to="/home" replace />;
  }

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col pb-8">
        <header className="sticky top-0 z-30 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between px-4 gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="flex h-10 w-10 -ml-2 shrink-0 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <div className="flex items-center gap-1.5 min-w-0">
                <Shield size={18} className="shrink-0 text-[#EC4899]" />
                <h1 className="font-display truncate text-base font-bold">Theophilux Admin</h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/home')}
                aria-label="Open app feed"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-2.5 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Home size={13} />
                <span>App</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/games/caption-this?tab=admin')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 text-xs font-bold text-[#F59E0B] hover:bg-[#F59E0B]/20 cursor-pointer"
              >
                <Crown size={13} />
                <span>Studio</span>
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Admin sections"
            className="flex overflow-x-auto no-scrollbar border-t border-black/6 dark:border-white/6 px-1"
          >
            {(
              [
                { id: 'dashboard', label: 'Stats', Icon: LayoutDashboard },
                { id: 'content', label: 'Content', Icon: Layers },
                { id: 'users', label: 'Users', Icon: Users },
                { id: 'community', label: 'Community', Icon: Globe },
                { id: 'reports', label: 'Reports', Icon: Flag },
                { id: 'seed', label: 'Seed 200', Icon: Database },
                { id: 'log', label: 'Log', Icon: ScrollText },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectTab(id)}
                  className={`relative flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 px-3 text-[11.5px] font-bold transition-colors cursor-pointer ${
                    active
                      ? 'text-[#111118] dark:text-white'
                      : 'text-[#76768C] dark:text-[#9898B0]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{label}</span>
                  {active && (
                    <span className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full bg-brand-gradient" />
                  )}
                </button>
              );
            })}
          </div>
        </header>

        <main className="flex-1 p-4">
          {tab === 'dashboard' && (
            <AdminDashboard
              rpcReady={rpcReady}
              onRecheckRpc={recheckAdmin}
              onJumpTab={selectTab}
            />
          )}
          {tab === 'content' && <AdminContent />}
          {tab === 'users' && <AdminUsers />}
          {tab === 'community' && <AdminCommunity />}
          {tab === 'reports' && <AdminReports />}
          {tab === 'seed' && <AdminSeedUsers />}
          {tab === 'log' && <AdminLog />}
        </main>
      </div>
    </MobileShell>
  );
}
