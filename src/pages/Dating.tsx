import { ArrowLeft, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { useDatingProfile, useIsAdultUser } from '../hooks/useDating';
import { DatingSetup } from './dating/DatingSetup';
import { Discover } from './dating/Discover';
import { Matches } from './dating/Matches';
import { MyDatingProfile } from './dating/MyDatingProfile';
import { Safety } from './dating/Safety';

type DatingTab = 'discover' | 'matches' | 'profile' | 'safety';

export function Dating() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { ready, isAdult } = useIsAdultUser();
  const {
    datingProfile,
    loading,
    error,
    refresh,
    setProfileActive,
    deleteDatingProfile,
  } = useDatingProfile();

  const [editingStep, setEditingStep] = useState<number | null>(null);

  const rawTab = searchParams.get('tab');
  const activeTab: DatingTab =
    rawTab === 'matches'
      ? 'matches'
      : rawTab === 'profile'
        ? 'profile'
        : rawTab === 'safety'
          ? 'safety'
          : 'discover';

  if (!ready) {
    return (
      <MobileShell>
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#EC4899]" aria-label="Checking eligibility" />
        </div>
      </MobileShell>
    );
  }

  // Strictly block under-18 users
  if (!isAdult) {
    return <Navigate to="/home" replace />;
  }

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-4 pt-2.5 pb-2.5 backdrop-blur-md space-y-2.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/home')}
              aria-label="Back to Home"
              className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="font-display text-base font-extrabold text-brand-gradient">
              Dating 💘
            </h1>
            <div className="w-11" aria-hidden="true" />
          </div>

          {datingProfile && editingStep === null && (
            <div
              role="tablist"
              aria-label="Dating sections"
              className="grid grid-cols-4 gap-1 rounded-2xl border border-black/5 dark:border-white/8 bg-black/6 dark:bg-[#15151F] p-1"
            >
              {(
                [
                  { id: 'discover', label: 'Discover' },
                  { id: 'matches', label: 'Matches' },
                  { id: 'profile', label: 'My Profile' },
                  { id: 'safety', label: 'Safety' },
                ] as const
              ).map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setSearchParams(tab.id === 'discover' ? {} : { tab: tab.id })}
                    className={`min-h-[38px] rounded-xl px-1.5 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-brand-gradient text-white shadow-sm'
                        : 'text-[#525266] dark:text-[#9898B0]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </header>

        {loading ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <Loader2 className="h-7 w-7 animate-spin text-[#EC4899]" />
          </div>
        ) : error ? (
          <div className="m-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
            <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
            <GradientButton variant="secondary" fullWidth={false} onClick={refresh}>
              Try again
            </GradientButton>
          </div>
        ) : !datingProfile ? (
          <DatingSetup
            onSaved={() => {
              refresh();
              setSearchParams({});
            }}
            onCancel={() => navigate('/home')}
          />
        ) : editingStep !== null ? (
          <DatingSetup
            existingProfile={datingProfile}
            initialStep={editingStep}
            onSaved={() => {
              setEditingStep(null);
              refresh();
            }}
            onCancel={() => setEditingStep(null)}
          />
        ) : activeTab === 'discover' ? (
          <Discover
            isPaused={!datingProfile.is_active}
            onEditPreferences={() => setEditingStep(5)}
            onNeedSetup={() => refresh()}
            onMatchCreated={() => {
              // Matches tab will load fresh on switch
            }}
          />
        ) : activeTab === 'matches' ? (
          <Matches onGoDiscover={() => setSearchParams({})} />
        ) : activeTab === 'profile' ? (
          <MyDatingProfile
            datingProfile={datingProfile}
            onEdit={() => setEditingStep(1)}
            onToggleActive={setProfileActive}
            onDelete={async () => {
              await deleteDatingProfile();
              setSearchParams({});
            }}
          />
        ) : (
          <Safety />
        )}
      </div>
      <BottomNav />
    </MobileShell>
  );
}
