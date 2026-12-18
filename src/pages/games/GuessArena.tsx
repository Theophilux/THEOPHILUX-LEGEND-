import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  CheckCircle2,
  EyeOff,
  Flame,
  Info,
  Lightbulb,
  Loader2,
  RotateCcw,
  Send,
  SkipForward,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { useAuth } from '../../hooks/useAuth';
import {
  getCategoryMeta,
  GUESS_CATEGORIES,
  GUESS_GROUPS,
  loadCategoryItems,
  type GuessCategoryId,
  type GuessGroupId,
  type GuessItem,
  type LogoMaskMode,
} from '../../lib/guessData';
import {
  buildEasyChoices,
  buildVerifiedRoundDeck,
  calculateRoundPoints,
  formatLetterHint,
  getPersonalBests,
  isGuessMatch,
  savePersonalBest,
  type DeckBuildProgress,
  type ResolvedGuessItem,
} from '../../lib/guessEngine';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { GameLeaderboardEntry } from '../../lib/types';

type GameMode = 'easy' | 'hard';
type GameStage = 'home' | 'loading' | 'error' | 'playing' | 'finished';

interface RoundFeedback {
  status: 'correct' | 'wrong' | 'skipped' | 'timeout';
  answer: string;
  points: number;
  selectedOption?: string;
}

const ROUND_SIZE = 15;
const EASY_SECONDS = 20;
const HARD_SECONDS = 25;
const AUTO_ADVANCE_MS = 1600;
const MAX_SCORE = 9999;

function CircularTimerRing({
  timeLeft,
  totalTime,
}: {
  timeLeft: number;
  totalTime: number;
}) {
  const size = 50;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(1, totalTime > 0 ? timeLeft / totalTime : 0));
  const dashOffset = circumference * (1 - pct);
  const urgent = timeLeft <= 5;

  return (
    <div
      aria-label={`${Math.ceil(timeLeft)} seconds left`}
      className={`relative flex h-[50px] w-[50px] items-center justify-center rounded-full bg-black/65 backdrop-blur-md shadow-lg transition-transform ${
        urgent ? 'scale-105' : ''
      }`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={urgent ? '#EF4444' : '#EC4899'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset,stroke] duration-100 linear"
        />
      </svg>
      <span
        className={`absolute font-display text-xs font-extrabold tabular-nums ${
          urgent ? 'text-rose-400' : 'text-white'
        }`}
      >
        {Math.ceil(timeLeft)}
      </span>
    </div>
  );
}

/**
 * Cleanly hides printed club/brand names inside crests and logos while guessing,
 * leaving the emblem shape, colors, and icon sharp and recognizable.
 */
function LogoTextMask({ mode }: { mode: LogoMaskMode }) {
  if (mode === 'none' || mode === 'zoom-center') return null;

  if (mode === 'crest-ring') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4"
      >
        <div className="aspect-square w-[86%] rounded-full border-[34px] border-white/94 backdrop-blur-xl" />
      </div>
    );
  }
  if (mode === 'top-band') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-5 z-10 h-[27%] rounded-2xl bg-white/92 backdrop-blur-xl shadow-sm"
      />
    );
  }
  if (mode === 'bottom-band') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 bottom-5 z-10 h-[27%] rounded-2xl bg-white/92 backdrop-blur-xl shadow-sm"
      />
    );
  }
  if (mode === 'top-bottom') {
    return (
      <>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-4 z-10 h-[25%] rounded-2xl bg-white/92 backdrop-blur-xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 bottom-4 z-10 h-[25%] rounded-2xl bg-white/92 backdrop-blur-xl"
        />
      </>
    );
  }
  // center-band
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-5 top-1/2 z-10 h-[22%] -translate-y-1/2 rounded-xl bg-white/94 backdrop-blur-xl shadow-sm"
    />
  );
}

export function GuessArena() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paramGameId = searchParams.get('gameId') ?? '';
  const { user } = useAuth();

  const [gamesRowId, setGamesRowId] = useState<string>(
    paramGameId && !paramGameId.startsWith('guess-arena') ? paramGameId : ''
  );

  // Home selection state
  const [activeGroup, setActiveGroup] = useState<GuessGroupId>('all');
  const [mode, setMode] = useState<GameMode>('easy');
  const [hideLogoText, setHideLogoText] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<GuessCategoryId>('football-legends');
  const [personalBests, setPersonalBests] = useState<Partial<Record<GuessCategoryId, number>>>(
    () => getPersonalBests()
  );

  // Loading & round state
  const [stage, setStage] = useState<GameStage>('home');
  const [loadProgress, setLoadProgress] = useState<DeckBuildProgress>({
    resolved: 0,
    target: ROUND_SIZE,
    checked: 0,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [categoryPool, setCategoryPool] = useState<GuessItem[]>([]);
  const [deck, setDeck] = useState<ResolvedGuessItem[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [imageLoaded, setImageLoaded] = useState(false);

  const totalSeconds = mode === 'hard' ? HARD_SECONDS : EASY_SECONDS;
  const [timeLeft, setTimeLeft] = useState(totalSeconds);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [typedGuess, setTypedGuess] = useState('');
  const [feedback, setFeedback] = useState<RoundFeedback | null>(null);

  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);

  // Modals
  const [infoOpen, setInfoOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [topOpen, setTopOpen] = useState(false);
  const [lbTab, setLbTab] = useState<'overall' | GuessCategoryId>('overall');
  const [lbEntries, setLbEntries] = useState<GameLeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);

  const advanceTimerRef = useRef<number | null>(null);
  const scoreSavedRef = useRef(false);

  // Resolve real games table UUID so scores appear on Games hub "Best"
  useEffect(() => {
    if (!isSupabaseConfigured || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from('games')
          .select('id, name')
          .or('name.ilike.%face%logo%,name.ilike.%guess arena%')
          .limit(1);
        const row = data?.[0];
        if (!cancelled && row?.id) {
          setGamesRowId(String(row.id));
        }
      } catch {
        // ignore if row doesn't exist yet
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  const currentMeta = useMemo(() => getCategoryMeta(selectedCategory), [selectedCategory]);
  const visibleCategories = useMemo(
    () =>
      activeGroup === 'all'
        ? GUESS_CATEGORIES
        : GUESS_CATEGORIES.filter((c) => c.group === activeGroup),
    [activeGroup]
  );

  const currentItem = deck[roundIdx] ?? null;
  const easyChoices = useMemo(() => {
    if (!currentItem || mode !== 'easy') return [];
    const pool = categoryPool.length >= 4 ? categoryPool : deck;
    return buildEasyChoices(currentItem, pool);
  }, [categoryPool, currentItem, deck, mode]);

  const startCategoryRound = useCallback(
    async (categoryId: GuessCategoryId, nextMode: GameMode = mode) => {
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }

      setSelectedCategory(categoryId);
      setMode(nextMode);
      setStage('loading');
      setErrorMsg(null);
      setLoadProgress({ resolved: 0, target: ROUND_SIZE, checked: 0 });
      scoreSavedRef.current = false;

      try {
        const pool = await loadCategoryItems(categoryId);
        if (pool.length < 4) {
          throw new Error('Not enough items in this category yet.');
        }
        setCategoryPool(pool);

        const meta = getCategoryMeta(categoryId);
        const verified = await buildVerifiedRoundDeck(
          categoryId,
          pool,
          ROUND_SIZE,
          (prog) => {
            setLoadProgress(prog);
          },
          user?.id ?? 'anon',
          { preferLogo: meta.imageKind === 'crest' || meta.imageKind === 'logo' }
        );

        if (verified.length < 4) {
          throw new Error('Could not load enough clear photos right now. Check your connection and retry.');
        }

        setDeck(verified);
        setRoundIdx(0);
        setScore(0);
        setCorrectCount(0);
        setStreak(0);
        setBestStreak(0);
        setIsNewBest(false);
        setHintLevel(0);
        setTypedGuess('');
        setFeedback(null);
        setImageLoaded(false);
        setTimeLeft(nextMode === 'hard' ? HARD_SECONDS : EASY_SECONDS);
        setStage('playing');
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not prepare the photo round right now.';
        setErrorMsg(msg);
        setStage('error');
      }
    },
    [mode, user?.id]
  );

  const persistRoundResult = useCallback(
    async (finalScore: number, finalCorrect: number, total: number, categoryId: GuessCategoryId) => {
      if (scoreSavedRef.current) return;
      scoreSavedRef.current = true;

      const isRecord = savePersonalBest(categoryId, finalScore);
      setPersonalBests(getPersonalBests());
      if (isRecord && finalScore > 0) {
        setIsNewBest(true);
        confetti({
          particleCount: 95,
          spread: 75,
          origin: { y: 0.55 },
          colors: ['#EC4899', '#7C3AED', '#F59E0B', '#10B981'],
        });
      }

      if (!isSupabaseConfigured || !user || finalScore <= 0) return;

      const clampedScore = Math.min(MAX_SCORE, Math.max(0, Math.round(finalScore)));
      try {
        await supabase.from('guess_scores').insert({
          user_id: user.id,
          category: categoryId,
          score: clampedScore,
          correct: finalCorrect,
          total,
        });
      } catch {
        // silent if migration hasn't been run yet
      }

      if (gamesRowId) {
        try {
          await supabase.from('game_scores').insert({
            game_id: gamesRowId,
            user_id: user.id,
            score: clampedScore,
          });
        } catch {
          // silent fallback
        }
      }
    },
    [gamesRowId, user]
  );

  const advanceToNext = useCallback(
    (nextScore: number, nextCorrect: number) => {
      const nextIdx = roundIdx + 1;
      if (nextIdx >= deck.length) {
        setStage('finished');
        void persistRoundResult(nextScore, nextCorrect, deck.length, selectedCategory);
      } else {
        setRoundIdx(nextIdx);
        setFeedback(null);
        setHintLevel(0);
        setTypedGuess('');
        setImageLoaded(false);
        setTimeLeft(totalSeconds);
      }
    },
    [deck.length, persistRoundResult, roundIdx, selectedCategory, totalSeconds]
  );

  const resolveAnswer = useCallback(
    (status: 'correct' | 'wrong' | 'skipped' | 'timeout', selectedOption?: string) => {
      if (!currentItem || feedback) return;

      let points = 0;
      let nextScore = score;
      let nextCorrect = correctCount;

      if (status === 'correct') {
        const nextStreak = streak + 1;
        points = calculateRoundPoints({
          mode,
          timeLeft,
          totalTime: totalSeconds,
          nextStreak,
          hintsUsed: hintLevel,
        });
        nextScore = score + points;
        nextCorrect = correctCount + 1;
        setScore(nextScore);
        setCorrectCount(nextCorrect);
        setStreak(nextStreak);
        setBestStreak((prev) => Math.max(prev, nextStreak));
      } else {
        setStreak(0);
      }

      setFeedback({
        status,
        answer: currentItem.answer,
        points,
        selectedOption,
      });

      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
      }
      advanceTimerRef.current = window.setTimeout(() => {
        advanceToNext(nextScore, nextCorrect);
      }, AUTO_ADVANCE_MS);
    },
    [advanceToNext, correctCount, currentItem, feedback, hintLevel, mode, score, streak, timeLeft, totalSeconds]
  );

  // Countdown starts ONLY after the image has loaded
  useEffect(() => {
    if (stage !== 'playing' || !currentItem || !imageLoaded || feedback) return;

    const startedAt = Date.now();
    const initialRemaining = timeLeft;

    const interval = window.setInterval(() => {
      const elapsedSec = (Date.now() - startedAt) / 1000;
      const next = Math.max(0, initialRemaining - elapsedSec);
      setTimeLeft(next);
      if (next <= 0) {
        window.clearInterval(interval);
        resolveAnswer('timeout');
      }
    }, 100);

    return () => window.clearInterval(interval);
    // Intentionally depend on imageLoaded / roundIdx / feedback so timer runs smoothly without resetting
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, currentItem?.id, imageLoaded, Boolean(feedback)]);

  // Load leaderboard whenever modal opens or tab changes
  useEffect(() => {
    if (!topOpen) return;
    if (!isSupabaseConfigured) {
      setLbEntries([]);
      setLbError('Leaderboard requires Supabase.');
      return;
    }

    let cancelled = false;
    setLbLoading(true);
    setLbError(null);

    (async () => {
      try {
        const res =
          lbTab === 'overall'
            ? await supabase.rpc('guess_overall_leaderboard')
            : await supabase.rpc('guess_leaderboard', { cat: lbTab });

        if (res.error) throw res.error;
        if (!cancelled) {
          const rows = Array.isArray(res.data) ? res.data : [];
          setLbEntries(
            rows.map((r: Record<string, unknown>, idx: number) => ({
              pos: Number(r.pos ?? idx + 1),
              user_id: String(r.user_id ?? ''),
              username: String(r.username ?? 'player'),
              display_name: String(r.display_name ?? r.username ?? 'Player'),
              avatar_url: r.avatar_url ? String(r.avatar_url) : null,
              best_score: Number(r.best_score ?? 0),
            }))
          );
        }
      } catch {
        if (!cancelled) {
          setLbEntries([]);
          setLbError('Run the Guess Arena SQL migration in Supabase to enable Top Guessers.');
        }
      } finally {
        if (!cancelled) setLbLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [lbTab, topOpen]);

  const handleHardSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!currentItem || feedback || !typedGuess.trim()) return;
    resolveAnswer(isGuessMatch(typedGuess, currentItem) ? 'correct' : 'wrong');
  };

  const handleHintClick = () => {
    if (feedback || hintLevel >= 2) return;
    setHintLevel((prev) => (prev === 0 ? 1 : 2));
  };

  const handleExitToHome = () => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setStage('home');
    setFeedback(null);
    setPersonalBests(getPersonalBests());
  };

  const handleImageBrokenMidRound = () => {
    if (!currentItem || feedback) return;
    // Never leave a broken image visible — silently remove it and move on
    const nextDeck = deck.filter((item) => item.id !== currentItem.id);
    if (nextDeck.length === 0) {
      setStage('finished');
      void persistRoundResult(score, correctCount, 0, selectedCategory);
      return;
    }
    setDeck(nextDeck);
    if (roundIdx >= nextDeck.length) {
      setStage('finished');
      void persistRoundResult(score, correctCount, nextDeck.length, selectedCategory);
    } else {
      setImageLoaded(false);
      setHintLevel(0);
      setTypedGuess('');
      setTimeLeft(totalSeconds);
    }
  };

  const loadPercent = Math.min(
    100,
    Math.round((loadProgress.resolved / Math.max(1, loadProgress.target)) * 100)
  );

  const imageFitClass =
    currentMeta.imageKind === 'face'
      ? 'object-cover object-top'
      : currentMeta.imageKind === 'landmark' || currentMeta.imageKind === 'animal'
        ? 'object-cover object-center'
        : 'object-contain p-8';

  const activeMaskMode: LogoMaskMode =
    hideLogoText && !feedback && currentItem
      ? currentItem.maskMode ?? currentMeta.defaultMask ?? 'none'
      : 'none';

  const shareText = `🎯 I scored ${score} pts (${correctCount}/${deck.length}) on "${currentMeta.title}" in Face & Logo Guess! Can you beat my score?`;

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-3 backdrop-blur-md">
          <button
            type="button"
            onClick={() => (stage === 'home' ? navigate('/challenges?tab=games') : handleExitToHome())}
            aria-label={stage === 'home' ? 'Back to games' : 'Back to categories'}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>

          <h1 className="font-display text-sm sm:text-base font-bold truncate px-1">
            {stage === 'playing' ? currentMeta.title : 'Face & Logo Guess 🎯'}
          </h1>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              aria-label="Image credits and info"
              className="flex h-11 w-10 items-center justify-center rounded-full text-[#76768C] dark:text-[#9898B0] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Info size={17} />
            </button>
            <button
              type="button"
              onClick={() => {
                setLbTab(stage === 'home' ? 'overall' : selectedCategory);
                setTopOpen(true);
              }}
              className="flex h-11 items-center gap-1 rounded-full px-2.5 text-xs font-bold text-[#F59E0B] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Trophy size={15} />
              <span>Top</span>
            </button>
          </div>
        </header>

        <main className="flex flex-1 flex-col px-4 py-4 space-y-4">
          {stage === 'home' && (
            <div className="flex flex-1 flex-col space-y-4">
              {/* Hero */}
              <div className="rounded-3xl bg-brand-gradient p-5 text-white shadow-brand-glow space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-3xl" aria-hidden="true">
                    🎯
                  </span>
                  <span className="rounded-full bg-black/25 px-3 py-1 text-[11px] font-bold">
                    {GUESS_CATEGORIES.length} Categories · 15 Photos
                  </span>
                </div>
                <h2 className="font-display text-2xl font-extrabold">Face &amp; Logo Guess</h2>
                <p className="text-xs text-white/90 leading-relaxed">
                  Clean Pinterest-style photo rounds across Footballers, Stadiums, Celebrities,
                  Flags, Landmarks, Nature, Gaming &amp; No-Name Logos. Crypto-shuffled every round!
                </p>
              </div>

              {/* Difficulty Toggle */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('easy')}
                  className={`min-h-[54px] rounded-2xl border px-3 py-2 text-left transition-all cursor-pointer ${
                    mode === 'easy'
                      ? 'border-[#EC4899] bg-[#EC4899]/10 shadow-sm'
                      : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
                  }`}
                >
                  <p className="font-display text-xs font-bold">Easy Mode</p>
                  <p className="text-[10.5px] text-[#525266] dark:text-[#9898B0]">
                    4 choices · 20s · 100 pts
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('hard')}
                  className={`min-h-[54px] rounded-2xl border px-3 py-2 text-left transition-all cursor-pointer ${
                    mode === 'hard'
                      ? 'border-[#EC4899] bg-[#EC4899]/10 shadow-sm'
                      : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
                  }`}
                >
                  <p className="font-display text-xs font-bold">Hard Mode</p>
                  <p className="text-[10.5px] text-[#525266] dark:text-[#9898B0]">
                    Type answer · 25s · 200 pts
                  </p>
                </button>
              </div>

              {/* Hide Text on Logos Toggle */}
              <button
                type="button"
                onClick={() => setHideLogoText((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 text-xs font-semibold cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-[#111118] dark:text-[#F5F5FA]">
                  <EyeOff size={15} className={hideLogoText ? 'text-[#EC4899]' : 'text-[#76768C]'} />
                  <span>Hide club &amp; brand names inside logos</span>
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                    hideLogoText
                      ? 'bg-[#EC4899]/15 text-[#EC4899]'
                      : 'bg-black/8 dark:bg-white/10 text-[#76768C]'
                  }`}
                >
                  {hideLogoText ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* Scrollable Group Tabs (All + 6 Groups) */}
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-1">
                {GUESS_GROUPS.map((g) => {
                  const active = activeGroup === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setActiveGroup(g.id)}
                      className={`shrink-0 min-h-[44px] min-w-[64px] rounded-xl px-2.5 text-[10.5px] font-bold transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                        active
                          ? 'bg-brand-gradient text-white shadow-sm'
                          : 'text-[#525266] dark:text-[#9898B0] hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <span aria-hidden="true" className="text-sm leading-none">
                        {g.emoji}
                      </span>
                      <span className="whitespace-nowrap">{g.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 2-Column Pinterest-Style Masonry Grid (explicit columns avoid mobile Chromium clipping) */}
              <div className="grid grid-cols-2 gap-3 items-start pb-4">
                {[0, 1].map((colIdx) => (
                  <div key={colIdx} className="flex flex-col gap-3 min-w-0">
                    {visibleCategories
                      .filter((_, idx) => idx % 2 === colIdx)
                      .map((cat) => {
                        const best = personalBests[cat.id];
                        return (
                          <motion.button
                            key={cat.id}
                            type="button"
                            whileTap={{ scale: 0.98 }}
                            onClick={() => void startCategoryRound(cat.id)}
                            className="block w-full overflow-hidden rounded-[24px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] text-left shadow-md hover:border-[#EC4899]/50 transition-all cursor-pointer"
                          >
                            <div
                              className={`relative flex w-full flex-col justify-between p-3.5 text-white ${
                                cat.tall ? 'h-36' : 'h-24'
                              }`}
                              style={{
                                background: `linear-gradient(135deg, ${cat.accentFrom}, ${cat.accentTo})`,
                              }}
                            >
                              <div className="flex items-start justify-between gap-1">
                                <span className="text-3xl drop-shadow-sm" aria-hidden="true">
                                  {cat.emoji}
                                </span>
                                {best && best > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 backdrop-blur-sm tabular-nums">
                                    🏆 {best}
                                  </span>
                                )}
                              </div>
                              <span className="self-start rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold backdrop-blur-xs">
                                {cat.countLabel}
                              </span>
                            </div>

                            <div className="p-3 space-y-0.5">
                              <h3 className="font-display text-sm font-bold leading-tight text-[#111118] dark:text-[#F5F5FA]">
                                {cat.title}
                              </h3>
                              <p className="text-[11px] leading-snug text-[#76768C] dark:text-[#9898B0]">
                                {cat.subtitle}
                              </p>
                            </div>
                          </motion.button>
                        );
                      })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {stage === 'loading' && (
            <div className="my-auto rounded-[28px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-7 text-center space-y-4 shadow-lg">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
                <Loader2 size={26} className="animate-spin" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-base font-bold">Finding clear photos…</p>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                  {currentMeta.title} · {loadProgress.resolved} / {loadProgress.target} ready
                </p>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-brand-gradient transition-all duration-200"
                  style={{ width: `${Math.max(8, loadPercent)}%` }}
                />
              </div>
              <button
                type="button"
                onClick={handleExitToHome}
                className="min-h-[44px] px-4 text-xs font-semibold text-[#76768C] hover:underline cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {stage === 'error' && (
            <div className="my-auto rounded-3xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-4">
              <p className="font-display text-base font-bold text-rose-500 dark:text-rose-200">
                {errorMsg || 'Could not load photos right now.'}
              </p>
              <div className="flex items-center justify-center gap-2.5">
                <GradientButton
                  variant="secondary"
                  fullWidth={false}
                  onClick={handleExitToHome}
                >
                  Back
                </GradientButton>
                <GradientButton
                  fullWidth={false}
                  onClick={() => void startCategoryRound(selectedCategory, mode)}
                >
                  Retry
                </GradientButton>
              </div>
            </div>
          )}

          {stage === 'playing' && currentItem && (
            <div className="flex flex-1 flex-col space-y-3.5 pb-4">
              {/* Top Stats Strip */}
              <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                <span className="rounded-full border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-3 py-1">
                  {roundIdx + 1} / {deck.length}
                </span>

                <motion.span
                  key={streak}
                  initial={{ scale: streak > 0 ? 1.15 : 1 }}
                  animate={{ scale: 1 }}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${
                    streak >= 3
                      ? 'bg-[#F59E0B]/18 text-[#F59E0B]'
                      : 'bg-black/5 dark:bg-white/8 text-[#525266] dark:text-[#B4B4C7]'
                  }`}
                >
                  <Flame size={13} className={streak >= 3 ? 'fill-[#F59E0B]' : ''} />
                  <span>{streak} streak</span>
                </motion.span>

                <span className="text-[#F59E0B] font-extrabold">{score} pts</span>
              </div>

              {/* Pinterest-style Photo Card */}
              <div className="relative mx-auto w-full max-w-[340px] overflow-hidden rounded-[28px] bg-white shadow-xl border border-black/6 dark:border-white/10">
                <div className="relative aspect-[4/5] w-full bg-white flex items-center justify-center overflow-hidden">
                  {!imageLoaded && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#F2F2F8]">
                      <Loader2 size={24} className="animate-spin text-[#7C3AED]" />
                    </div>
                  )}
                  <img
                    key={currentItem.id}
                    src={currentItem.imageUrl}
                    alt={currentMeta.imageKind === 'landmark' ? 'Famous landmark' : 'Mystery photo'}
                    referrerPolicy="no-referrer"
                    onLoad={() => setImageLoaded(true)}
                    onError={handleImageBrokenMidRound}
                    className={`h-full w-full transition-all duration-300 ${imageFitClass} ${
                      activeMaskMode === 'zoom-center' ? 'scale-[1.45]' : ''
                    } ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
                  />

                  {/* No-Name text mask for crests/logos while guessing */}
                  {imageLoaded && activeMaskMode !== 'none' && (
                    <LogoTextMask mode={activeMaskMode} />
                  )}

                  {/* Circular Ring Timer */}
                  <div className="absolute right-3 top-3 z-20">
                    <CircularTimerRing timeLeft={timeLeft} totalTime={totalSeconds} />
                  </div>

                  {/* Subtle prompt chip when guessing landmark country or masked crest */}
                  {!feedback && (currentMeta.id === 'landmarks' || activeMaskMode !== 'none') && (
                    <span className="absolute left-3 top-3 z-20 inline-flex items-center gap-1 rounded-full bg-black/60 px-3 py-1 text-[10.5px] font-bold text-white backdrop-blur-md">
                      {activeMaskMode !== 'none' ? (
                        <>
                          <EyeOff size={11} />
                          <span>Name hidden</span>
                        </>
                      ) : (
                        <span>Guess the country</span>
                      )}
                    </span>
                  )}

                  {/* Green / Red Feedback Overlay */}
                  <AnimatePresence>
                    {feedback && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className={`absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 p-5 text-center text-white backdrop-blur-[2px] ${
                          feedback.status === 'correct'
                            ? 'bg-emerald-600/88'
                            : 'bg-rose-600/88'
                        }`}
                      >
                        {feedback.status === 'correct' ? (
                          <CheckCircle2 size={46} />
                        ) : (
                          <XCircle size={46} />
                        )}
                        <p className="text-xs font-bold uppercase tracking-widest opacity-90">
                          {feedback.status === 'correct'
                            ? 'Correct!'
                            : feedback.status === 'timeout'
                              ? "Time's up!"
                              : feedback.status === 'skipped'
                                ? 'Skipped'
                                : 'Not quite!'}
                        </p>
                        <p className="font-display text-2xl font-extrabold leading-tight">
                          {feedback.answer}
                        </p>
                        <span className="mt-1 rounded-full bg-black/25 px-3.5 py-1 text-xs font-extrabold tabular-nums">
                          {feedback.points > 0 ? `+${feedback.points} pts` : '0 pts'}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Active Hints Display */}
              {hintLevel > 0 && (
                <div className="rounded-2xl border border-[#7C3AED]/25 bg-[#7C3AED]/8 px-3.5 py-2.5 text-xs space-y-1">
                  <p className="text-[#111118] dark:text-[#F5F5FA]">
                    <span className="font-bold text-[#7C3AED] dark:text-[#C4B5FD]">Hint 1: </span>
                    {currentItem.clue}
                  </p>
                  {hintLevel >= 2 && (
                    <p className="font-mono text-[11.5px] font-bold text-[#EC4899]">
                      Hint 2: {formatLetterHint(currentItem.answer)}
                    </p>
                  )}
                </div>
              )}

              {/* Answer Controls */}
              {mode === 'easy' ? (
                <div className="grid grid-cols-1 gap-2">
                  {easyChoices.map((choice) => {
                    const isCorrectChoice = feedback && choice === currentItem.answer;
                    const isWrongSelected =
                      feedback &&
                      feedback.selectedOption === choice &&
                      feedback.status === 'wrong';

                    return (
                      <button
                        key={choice}
                        type="button"
                        disabled={Boolean(feedback)}
                        onClick={() =>
                          resolveAnswer(choice === currentItem.answer ? 'correct' : 'wrong', choice)
                        }
                        className={`min-h-[48px] w-full rounded-2xl border px-4 text-left text-sm font-bold transition-all cursor-pointer disabled:cursor-default ${
                          isCorrectChoice
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : isWrongSelected
                              ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                              : 'border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-[#111118] dark:text-[#F5F5FA] hover:border-[#EC4899]/60 active:scale-[0.99]'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <form onSubmit={handleHardSubmit} className="space-y-2">
                  <input
                    type="text"
                    value={typedGuess}
                    disabled={Boolean(feedback)}
                    onChange={(e) => setTypedGuess(e.target.value)}
                    placeholder={
                      currentMeta.id === 'landmarks'
                        ? 'Type the country name…'
                        : 'Type your answer…'
                    }
                    autoComplete="off"
                    className="min-h-[48px] w-full rounded-2xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#15151F] px-4 text-sm font-semibold text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none disabled:opacity-60"
                  />
                  <GradientButton type="submit" disabled={Boolean(feedback) || !typedGuess.trim()}>
                    Submit answer
                  </GradientButton>
                </form>
              )}

              {/* Hints + Skip Row */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={Boolean(feedback) || hintLevel >= 2}
                  onClick={handleHintClick}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 text-xs font-bold text-[#7C3AED] dark:text-[#C4B5FD] hover:border-[#7C3AED]/50 cursor-pointer disabled:opacity-45"
                >
                  <Lightbulb size={15} />
                  <span>
                    {hintLevel === 0
                      ? 'Hint 1 (-25)'
                      : hintLevel === 1
                        ? 'Hint 2 (-25)'
                        : 'No hints left'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => resolveAnswer('skipped')}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 text-xs font-bold text-[#525266] dark:text-[#B4B4C7] hover:border-rose-500/40 cursor-pointer disabled:opacity-45"
                >
                  <SkipForward size={15} />
                  <span>Skip</span>
                </button>
              </div>
            </div>
          )}

          {stage === 'finished' && (
            <div className="flex flex-1 flex-col justify-center space-y-4">
              <div className="rounded-[28px] border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-6 text-center space-y-3 shadow-xl">
                <p className="text-xs font-bold uppercase tracking-widest text-[#EC4899]">
                  {isNewBest ? 'New Personal Best 🎉' : `${currentMeta.title} Complete 🎯`}
                </p>
                <p className="font-display text-5xl font-extrabold tabular-nums">{score}</p>
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-semibold text-[#525266] dark:text-[#B4B4C7] tabular-nums">
                  <span>
                    {correctCount} / {deck.length} correct
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>🔥 Best streak: {bestStreak}</span>
                  <span aria-hidden="true">·</span>
                  <span>🏆 Best: {personalBests[selectedCategory] ?? score}</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-3">
                  <GradientButton
                    variant="secondary"
                    onClick={() => void startCategoryRound(selectedCategory, mode)}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <RotateCcw size={15} />
                      <span>Play Again</span>
                    </span>
                  </GradientButton>
                  <GradientButton onClick={() => setSendOpen(true)}>
                    <span className="inline-flex items-center gap-1.5">
                      <Send size={15} />
                      <span>Challenge</span>
                    </span>
                  </GradientButton>
                </div>

                <div className="flex items-center justify-center gap-5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLbTab(selectedCategory);
                      setTopOpen(true);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-[#F59E0B] hover:underline cursor-pointer"
                  >
                    <Trophy size={14} />
                    <span>Top Guessers</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExitToHome}
                    className="min-h-[44px] text-xs font-semibold text-[#76768C] hover:underline cursor-pointer"
                  >
                    Categories
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Info / Attribution Modal */}
      <AnimatePresence>
        {infoOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInfoOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-3 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold">About Face &amp; Logo Guess</h2>
                <button
                  type="button"
                  onClick={() => setInfoOpen(false)}
                  aria-label="Close info"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                Portraits, landmark photos, and football club crests are provided via the{' '}
                <strong>Wikipedia REST API / Wikimedia Commons</strong>. Country flags come from{' '}
                <strong>Flagcdn</strong>, and brand emblems come from <strong>Simple Icons</strong>.
                All trademarks and images belong to their respective owners and contributors.
              </p>
              <GradientButton onClick={() => setInfoOpen(false)}>Got it</GradientButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Guessers Modal */}
      <AnimatePresence>
        {topOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setTopOpen(false)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
                <h2 className="font-display text-base font-bold flex items-center gap-1.5">
                  <Trophy size={17} className="text-[#F59E0B]" />
                  <span>Top Guessers</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setTopOpen(false)}
                  aria-label="Close leaderboard"
                  className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Tabs: Overall + all 15 categories */}
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar border-b border-black/6 dark:border-white/8 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setLbTab('overall')}
                  className={`shrink-0 min-h-[34px] rounded-full px-3 text-xs font-bold cursor-pointer ${
                    lbTab === 'overall'
                      ? 'bg-brand-gradient text-white'
                      : 'bg-black/5 dark:bg-white/8 text-[#525266] dark:text-[#B4B4C7]'
                  }`}
                >
                  Overall
                </button>
                {GUESS_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setLbTab(cat.id)}
                    className={`shrink-0 min-h-[34px] rounded-full px-3 text-xs font-bold cursor-pointer ${
                      lbTab === cat.id
                        ? 'bg-brand-gradient text-white'
                        : 'bg-black/5 dark:bg-white/8 text-[#525266] dark:text-[#B4B4C7]'
                    }`}
                  >
                    {cat.emoji} {cat.shortTitle}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {lbLoading ? (
                  <div className="space-y-2 animate-pulse">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-12 rounded-2xl bg-black/6 dark:bg-white/8" />
                    ))}
                  </div>
                ) : lbError ? (
                  <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-center text-xs text-amber-800 dark:text-amber-200">
                    {lbError}
                  </div>
                ) : lbEntries.length === 0 ? (
                  <div className="py-10 text-center space-y-1">
                    <Trophy size={26} className="mx-auto text-[#F59E0B] opacity-70" />
                    <p className="font-display text-sm font-bold">No scores yet</p>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                      Be the first to top this board!
                    </p>
                  </div>
                ) : (
                  lbEntries.map((entry) => (
                    <div
                      key={`${entry.user_id}-${entry.pos}`}
                      className="flex items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3 py-2.5 text-sm"
                    >
                      <span className="w-7 font-display font-extrabold text-[#F59E0B] tabular-nums">
                        #{entry.pos}
                      </span>
                      <Avatar
                        src={entry.avatar_url}
                        name={entry.display_name || entry.username}
                        size="sm"
                      />
                      <span className="min-w-0 flex-1 truncate font-semibold">
                        {entry.display_name || entry.username}
                      </span>
                      <span className="font-extrabold tabular-nums">{entry.best_score}</span>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Challenge a Friend Sheet */}
      {sendOpen && (
        <SendToFriendSheet
          title="Challenge a friend"
          messageText={shareText}
          onClose={() => setSendOpen(false)}
        />
      )}
    </MobileShell>
  );
}
