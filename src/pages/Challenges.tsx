import { CheckCircle2, Flame, Search, ShieldCheck, Sparkles, Target } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AvatarRing } from '../components/AvatarRing';
import { BottomNav } from '../components/BottomNav';
import { ChallengeCard } from '../components/ChallengeCard';
import { ChallengeFriendSheet } from '../components/ChallengeFriendSheet';
import { GemsChip } from '../components/GemsChip';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { useAssignments } from '../hooks/useAssignments';
import { useAuth } from '../hooks/useAuth';
import { useChallenges } from '../hooks/useChallenges';
import { useProfileStyle } from '../hooks/useProfileStyles';
import { useXP } from '../hooks/useXP';
import type { ChallengeStatus } from '../lib/types';
import { ForMe } from './challenges/ForMe';
import { Sent } from './challenges/Sent';
import { Games } from './Games';
import { Leaderboard } from './Leaderboard';

type MainTab = 'challenges' | 'leaderboard' | 'games';
type ChallengesSubTab = 'for_me' | 'sent' | 'explore';

const BASE_CATEGORIES = [
  'All',
  'Fun',
  'Creative',
  'Friendship',
  'Kenya Vibes',
  'Hustle',
  'Fitness',
  'Brain',
] as const;

export function Challenges() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: MainTab =
    rawTab === 'leaderboard' ? 'leaderboard' : rawTab === 'games' ? 'games' : 'challenges';

  const { user, profile } = useAuth();
  const { xp, levelInfo, streak } = useXP();
  const myStyle = useProfileStyle(user?.id, {
    ring_style: profile?.ring_style,
    custom_title: profile?.custom_title,
  });
  const {
    challenges,
    dailyChallenge,
    hasDatingCategory,
    loading: challengesLoading,
    error: challengesError,
    refresh: refreshChallenges,
  } = useChallenges();

  const {
    forMeAssignments,
    toReviewAssignments,
    otherSentAssignments,
    pendingForMeCount,
    redoForMeCount,
    toReviewCount,
    loading: assignmentsLoading,
    error: assignmentsError,
    refresh: refreshAssignments,
    respondAssignment,
    submitAssignment,
    approveAssignment,
    assignChallenge,
    requestVerification,
  } = useAssignments();

  const rawSub = searchParams.get('sub');
  const rawFilter = searchParams.get('filter');

  const resolveInitialSubTab = (): ChallengesSubTab => {
    if (rawSub === 'sent') return 'sent';
    if (rawSub === 'explore') return 'explore';
    if (rawSub === 'for_me' || rawFilter === 'for_me') return 'for_me';
    return 'for_me';
  };

  const [subTab, setSubTab] = useState<ChallengesSubTab>(resolveInitialSubTab);

  useEffect(() => {
    if (rawSub === 'sent') {
      setSubTab('sent');
    } else if (rawSub === 'explore') {
      setSubTab('explore');
    } else if (rawSub === 'for_me' || rawFilter === 'for_me') {
      setSubTab('for_me');
    }
  }, [rawFilter, rawSub]);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchText, setSearchText] = useState('');
  const [friendSheetState, setFriendSheetState] = useState<{
    mode: 'dare' | 'verify';
    challenge: ChallengeStatus;
  } | null>(null);

  const categories = useMemo(() => {
    const list: Array<{ key: string; label: string }> = BASE_CATEGORIES.map((c) => ({
      key: c,
      label: c,
    }));
    if (hasDatingCategory) {
      list.push({ key: 'Dating', label: 'Dating 💘' });
    }
    return list;
  }, [hasDatingCategory]);

  const filteredChallenges = useMemo(() => {
    const q = searchText.trim().toLowerCase();

    const filtered = challenges.filter((c) => {
      if (selectedCategory !== 'All') {
        if (c.category.trim().toLowerCase() !== selectedCategory.trim().toLowerCase()) {
          return false;
        }
      }

      if (q) {
        const matchesTitle = c.title.toLowerCase().includes(q);
        const matchesDesc = c.description.toLowerCase().includes(q);
        const matchesCat = c.category.toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc && !matchesCat) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => Number(a.completed) - Number(b.completed));
  }, [challenges, searchText, selectedCategory]);

  const displayName = profile?.display_name || user?.user_metadata?.display_name || 'You';
  const forMeBadge = pendingForMeCount + redoForMeCount;

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        {/* Top Segmented Control + GemsChip */}
        <header className="sticky top-0 z-30 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-4 pt-3 pb-3 backdrop-blur-md space-y-2">
          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Challenges, Leaderboard, and Games"
              className="grid flex-1 grid-cols-3 gap-1 rounded-2xl border border-black/5 dark:border-white/8 bg-black/6 dark:bg-[#15151F] p-1"
            >
              {(
                [
                  { id: 'challenges', label: 'Challenges' },
                  { id: 'leaderboard', label: 'Leaderboard' },
                  { id: 'games', label: 'Games' },
                ] as const
              ).map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() =>
                      setSearchParams(tab.id === 'challenges' ? {} : { tab: tab.id })
                    }
                    className={`min-h-[40px] rounded-xl px-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-brand-gradient text-white shadow-brand-glow'
                        : 'text-[#525266] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <GemsChip />
          </div>

          {activeTab === 'challenges' && (
            <p className="text-center text-[11px] font-medium text-[#76768C] dark:text-[#9898B0]">
              XP is earned when a friend approves your proof 💜
            </p>
          )}
        </header>

        {activeTab === 'leaderboard' ? (
          <Leaderboard />
        ) : activeTab === 'games' ? (
          <Games />
        ) : (
          <main className="flex flex-1 flex-col px-4 pt-4 pb-6 space-y-4">
            {/* XP & Streak Header Card */}
            <section className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarRing
                    src={profile?.avatar_url}
                    name={displayName}
                    size="md"
                    ringStyle={myStyle.ring_style}
                    fallbackBrandRing
                  />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold truncate">
                      Lv {levelInfo.level} · {levelInfo.name} {levelInfo.emoji}
                    </p>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                      {xp} XP total
                    </p>
                  </div>
                </div>

                <div className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/12 px-3 py-1.5 text-xs font-bold text-[#F59E0B] shrink-0 tabular-nums">
                  <Flame size={14} className="fill-[#F59E0B]" />
                  <span>{streak} day streak</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-[#76768C] dark:text-[#9898B0] tabular-nums">
                  <span>Next level</span>
                  <span>{levelInfo.xpInLevel} / 100 XP</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-brand-gradient transition-all duration-500"
                    style={{ width: `${levelInfo.progressPercent}%` }}
                  />
                </div>
              </div>
            </section>

            {/* Challenges Sub-Navigation: For me | Sent | Explore */}
            <div
              role="tablist"
              aria-label="Challenges sections"
              className="grid grid-cols-3 gap-1.5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'for_me'}
                onClick={() => setSubTab('for_me')}
                className={`relative flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  subTab === 'for_me'
                    ? 'bg-brand-gradient text-white shadow-sm'
                    : 'text-[#525266] dark:text-[#9898B0]'
                }`}
              >
                <span>For me</span>
                {forMeBadge > 0 && (
                  <span
                    className={`flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold tabular-nums ${
                      subTab === 'for_me' ? 'bg-white text-[#EC4899]' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {forMeBadge > 99 ? '99+' : forMeBadge}
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'sent'}
                onClick={() => setSubTab('sent')}
                className={`relative flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  subTab === 'sent'
                    ? 'bg-brand-gradient text-white shadow-sm'
                    : 'text-[#525266] dark:text-[#9898B0]'
                }`}
              >
                <span>Sent</span>
                {toReviewCount > 0 && (
                  <span
                    className={`flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold tabular-nums ${
                      subTab === 'sent' ? 'bg-white text-[#EC4899]' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {toReviewCount > 99 ? '99+' : toReviewCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'explore'}
                onClick={() => setSubTab('explore')}
                className={`flex min-h-[42px] items-center justify-center rounded-xl px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  subTab === 'explore'
                    ? 'bg-brand-gradient text-white shadow-sm'
                    : 'text-[#525266] dark:text-[#9898B0]'
                }`}
              >
                Explore
              </button>
            </div>

            {subTab === 'for_me' ? (
              <ForMe
                assignments={forMeAssignments}
                loading={assignmentsLoading}
                error={assignmentsError}
                onRefresh={() => void refreshAssignments()}
                onRespond={respondAssignment}
                onSubmitProof={submitAssignment}
                onBrowseExplore={() => setSubTab('explore')}
              />
            ) : subTab === 'sent' ? (
              <Sent
                toReview={toReviewAssignments}
                otherSent={otherSentAssignments}
                loading={assignmentsLoading}
                error={assignmentsError}
                onRefresh={() => void refreshAssignments()}
                onApprove={approveAssignment}
                onBrowseExplore={() => setSubTab('explore')}
              />
            ) : (
              /* EXPLORE TAB */
              <div className="space-y-4">
                {/* Daily Challenge Hero Card */}
                {challengesLoading ? (
                  <div className="h-40 animate-pulse rounded-3xl bg-black/10 dark:bg-white/10" />
                ) : dailyChallenge ? (
                  <section className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-brand-glow space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/90">
                        <Sparkles size={14} />
                        <span>Challenge of the Day</span>
                      </span>
                      <span className="rounded-full bg-black/25 px-2.5 py-1 text-xs font-extrabold tabular-nums">
                        +{dailyChallenge.xp}+5 XP
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h2 className="font-display text-lg font-extrabold leading-snug">
                        {dailyChallenge.title}
                      </h2>
                      {dailyChallenge.description && (
                        <p className="text-sm text-white/90 leading-relaxed">
                          {dailyChallenge.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-1">
                      {dailyChallenge.completed ? (
                        <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-black/25 px-4 text-xs font-bold text-white">
                          <CheckCircle2 size={16} />
                          <span>Approved ✅</span>
                        </span>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setFriendSheetState({ mode: 'dare', challenge: dailyChallenge })
                            }
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-[#111118] shadow-md transition-transform active:scale-95 cursor-pointer"
                          >
                            <Target size={14} />
                            <span className="truncate">Challenge a friend 🎯</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFriendSheetState({ mode: 'verify', challenge: dailyChallenge })
                            }
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-black/25 px-3 text-xs font-bold text-white transition-transform active:scale-95 cursor-pointer"
                          >
                            <ShieldCheck size={14} />
                            <span className="truncate">Verify me ✅</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </section>
                ) : null}

                {/* Category Chips */}
                <div
                  className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5"
                  aria-label="Challenge categories"
                >
                  {categories.map((cat) => {
                    const active = selectedCategory === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setSelectedCategory(cat.key)}
                        className={`min-h-[40px] shrink-0 rounded-full px-4 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-brand-gradient text-white shadow-brand-glow'
                            : 'border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7] hover:border-[#EC4899]/50'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {/* Search Input */}
                <div className="flex items-center rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]">
                  <Search size={15} className="shrink-0 text-[#76768C]" />
                  <input
                    type="search"
                    placeholder="Search challenges..."
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
                  />
                </div>

                {/* Challenges List */}
                {challengesLoading ? (
                  <div className="space-y-3 animate-pulse">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-36 rounded-2xl bg-black/8 dark:bg-white/10" />
                    ))}
                  </div>
                ) : challengesError ? (
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
                    <p className="text-sm text-rose-500 dark:text-rose-200">{challengesError}</p>
                    <GradientButton
                      variant="secondary"
                      fullWidth={false}
                      onClick={refreshChallenges}
                    >
                      Try again
                    </GradientButton>
                  </div>
                ) : filteredChallenges.length === 0 ? (
                  <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-2">
                    <p className="font-display text-base font-bold">No challenges found 🔍</p>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                      Try another category or clear your search filter.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredChallenges.map((c) => (
                      <ChallengeCard
                        key={c.id}
                        challenge={c}
                        onDareFriend={(item) =>
                          setFriendSheetState({ mode: 'dare', challenge: item })
                        }
                        onAskVerify={(item) =>
                          setFriendSheetState({ mode: 'verify', challenge: item })
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </main>
        )}
      </div>

      <BottomNav />

      {/* Friend Dare / Verification Picker Sheet */}
      <AnimatePresence>
        {friendSheetState && (
          <ChallengeFriendSheet
            mode={friendSheetState.mode}
            challenge={friendSheetState.challenge}
            onClose={() => setFriendSheetState(null)}
            onAssignChallenge={assignChallenge}
            onRequestVerification={requestVerification}
          />
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
