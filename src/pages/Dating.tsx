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

type LoungeTab = 'lounge' | 'connections' | 'card' | 'safety';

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

  const [editingCard, setEditingCard] = useState(false);

  const rawTab = searchParams.get('tab');
  const activeTab: LoungeTab =
    rawTab === 'connections' || rawTab === 'matches'
      ? 'connections'
      : rawTab === 'card' || rawTab === 'profile'
        ? 'card'
        : rawTab === 'safety'
          ? 'safety'
          : 'lounge';

  if (!ready) {
    return (
      <MobileShell>
        <div className="flex flex-1 items-center justify-center">
          <Loader2
            className="h-7 w-7 animate-spin text-[#D4AF37]"
            aria-label="Checking eligibility"
          />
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
      <div className="flex flex-1 flex-col bg-[#FAF9F7] dark:bg-[#0B0B12]">
        {/* Classic Editorial Lounge Header */}
        <header className="sticky top-0 z-30 border-b border-black/8 dark:border-white/8 bg-[#FAF9F7]/94 dark:bg-[#0B0B12]/94 px-4 pt-2.5 pb-2.5 backdrop-blur-md space-y-2.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => (editingCard ? setEditingCard(false) : navigate('/home'))}
              aria-label={editingCard ? 'Back to Lounge' : 'Back to Home'}
              className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>

            <div className="text-center">
              <h1 className="font-editorial text-[24px] font-semibold leading-none tracking-tight lounge-gold-text">
                Theophilux Lounge
              </h1>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-[#76768C] dark:text-[#9898B0]">
                Open Meetup · 18+
              </p>
            </div>

            <div className="w-11" aria-hidden="true" />
          </div>

          {!editingCard && (
            <nav
              role="tablist"
              aria-label="Lounge sections"
              className="grid grid-cols-4 border-t border-black/6 dark:border-white/6 pt-1.5"
            >
              {(
                [
                  { id: 'lounge', label: 'Lounge' },
                  { id: 'connections', label: 'Connections' },
                  { id: 'card', label: 'My Card' },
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
                    onClick={() =>
                      setSearchParams(tab.id === 'lounge' ? {} : { tab: tab.id })
                    }
                    className={`relative min-h-[38px] px-1 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'text-[#9F1239] dark:text-[#F3D98B]'
                        : 'text-[#76768C] dark:text-[#8E8EA8] hover:text-[#111118] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-4 -bottom-2.5 h-[2px] rounded-full bg-gradient-to-r from-[#D4AF37] to-[#BE123C]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        {loading ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <Loader2 className="h-7 w-7 animate-spin text-[#D4AF37]" />
          </div>
        ) : error ? (
          <div className="m-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
            <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
            <GradientButton variant="secondary" fullWidth={false} onClick={refresh}>
              Try again
            </GradientButton>
          </div>
        ) : editingCard ? (
          <DatingSetup
            existingProfile={datingProfile}
            onSaved={() => {
              setEditingCard(false);
              void refresh();
            }}
            onCancel={() => setEditingCard(false)}
          />
        ) : activeTab === 'lounge' ? (
          <Discover
            myDatingProfile={datingProfile}
            isPaused={Boolean(datingProfile && !datingProfile.is_active)}
            onCreateOrEditCard={() => setEditingCard(true)}
          />
        ) : activeTab === 'connections' ? (
          <Matches onGoDiscover={() => setSearchParams({})} />
        ) : activeTab === 'card' ? (
          datingProfile ? (
            <MyDatingProfile
              datingProfile={datingProfile}
              onEdit={() => setEditingCard(true)}
              onToggleActive={setProfileActive}
              onDelete={async () => {
                await deleteDatingProfile();
                setSearchParams({});
              }}
            />
          ) : (
            <DatingSetup
              onSaved={() => {
                void refresh();
                setSearchParams({ tab: 'card' });
              }}
              onCancel={() => setSearchParams({})}
            />
          )
        ) : (
          <Safety />
        )}
      </div>
      <BottomNav />
    </MobileShell>
  );
}
