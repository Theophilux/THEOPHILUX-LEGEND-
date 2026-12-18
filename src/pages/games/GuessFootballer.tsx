import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Flame,
  Lightbulb,
  RotateCcw,
  Send,
  Shield,
  SkipForward,
  Sparkles,
  Trophy,
  UserRound,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GameLeaderboardModal } from '../../components/GameLeaderboardModal';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { useAuth } from '../../hooks/useAuth';
import {
  ALL_POSITION_CODES,
  loadCsvFootballers,
  POSITION_GROUPS,
  POSITION_LABELS,
  shuffleArray,
  type CsvFootballer,
} from '../../lib/csvPlayers';
import {
  getPlayerLetterCount,
  isClubNameMatch,
  isFootballerNameMatch,
  isPositionMatch,
} from '../../lib/matchName';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { GameLeaderboardEntry } from '../../lib/types';

type GuessType = 'name' | 'club' | 'position';
type GameMode = 'easy' | 'hard';
type GameStage = 'start' | 'playing' | 'finished';
type PoolFilter =
  | 'all'
  | 'stars_legends'
  | 'legends'
  | 'Premier League'
  | 'La Liga'
  | 'Serie A'
  | 'Bundesliga'
  | 'Ligue 1';

interface RoundFeedback {
  status: 'correct' | 'wrong' | 'skipped' | 'timeout';
  message: string;
  answerLabel: string;
  pointsEarned: number;
  selectedOption?: string;
}

const PLAYERS_PER_ROUND = 20;
const SECONDS_PER_PLAYER = 20;
const MAX_SCORE = 9999;

const POOL_FILTERS: Array<{ id: PoolFilter; label: string }> = [
  { id: 'all', label: 'All Players' },
  { id: 'stars_legends', label: 'Stars & Legends' },
  { id: 'legends', label: 'Legends Only' },
  { id: 'Premier League', label: 'Premier League' },
  { id: 'La Liga', label: 'La Liga' },
  { id: 'Serie A', label: 'Serie A' },
  { id: 'Bundesliga', label: 'Bundesliga' },
  { id: 'Ligue 1', label: 'Ligue 1' },
];

// Session-scoped non-repeat tracking keyed by guessType + poolFilter
const sessionUsedByKey = new Map<string, Set<number>>();

function getUsedSet(key: string): Set<number> {
  let set = sessionUsedByKey.get(key);
  if (!set) {
    set = new Set<number>();
    sessionUsedByKey.set(key, set);
  }
  return set;
}

function drawSessionDeck(
  pool: CsvFootballer[],
  usedSet: Set<number>,
  count: number
): CsvFootballer[] {
  const unused = shuffleArray(pool.filter((p) => !usedSet.has(p.id)));
  const picked: CsvFootballer[] = [];
  const pickedIds = new Set<number>();

  for (const player of unused) {
    if (picked.length >= count) break;
    picked.push(player);
    pickedIds.add(player.id);
    usedSet.add(player.id);
  }

  if (picked.length < count) {
    usedSet.clear();
    const rest = shuffleArray(pool.filter((p) => !pickedIds.has(p.id)));
    for (const player of rest) {
      if (picked.length >= count) break;
      picked.push(player);
      pickedIds.add(player.id);
      usedSet.add(player.id);
    }
  }

  return picked;
}

function buildNameChoices(
  target: CsvFootballer,
  activePool: CsvFootballer[],
  fullPool: CsvFootballer[]
): string[] {
  const source = activePool.length >= 4 ? activePool : fullPool;
  const others = source.filter((p) => p.id !== target.id && p.name !== target.name);

  const sameLeagueOrPos = shuffleArray(
    others.filter(
      (p) =>
        p.club === target.club ||
        p.league === target.league ||
        p.position === target.position
    )
  );
  const rest = shuffleArray(
    others.filter(
      (p) =>
        p.club !== target.club &&
        p.league !== target.league &&
        p.position !== target.position
    )
  );

  const distractors: string[] = [];
  const used = new Set<string>([target.name.toLowerCase()]);
  for (const p of [...sameLeagueOrPos, ...rest]) {
    if (distractors.length >= 3) break;
    const key = p.name.toLowerCase();
    if (!used.has(key)) {
      used.add(key);
      distractors.push(p.name);
    }
  }

  return shuffleArray([target.name, ...distractors]);
}

function buildClubChoices(
  target: CsvFootballer,
  activePool: CsvFootballer[],
  fullPool: CsvFootballer[]
): string[] {
  const activeClubsPool = (activePool.length >= 4 ? activePool : fullPool).filter(
    (p) => p.club !== 'Icon/Legend' && p.club !== target.club
  );
  const fallbackClubsPool = fullPool.filter(
    (p) => p.club !== 'Icon/Legend' && p.club !== target.club
  );

  const sameLeagueClubs = shuffleArray(
    Array.from(
      new Set(
        activeClubsPool
          .filter((p) => p.league === target.league)
          .map((p) => p.club)
      )
    )
  );
  const otherClubs = shuffleArray(
    Array.from(new Set(fallbackClubsPool.map((p) => p.club)))
  );

  const distractors: string[] = [];
  const used = new Set<string>([target.club.toLowerCase()]);
  for (const club of [...sameLeagueClubs, ...otherClubs]) {
    if (distractors.length >= 3) break;
    const key = club.toLowerCase();
    if (!used.has(key)) {
      used.add(key);
      distractors.push(club);
    }
  }

  return shuffleArray([target.club, ...distractors]);
}

function buildPositionChoices(target: CsvFootballer): string[] {
  const targetGroup = POSITION_GROUPS[target.position];
  const sameGroup = shuffleArray(
    ALL_POSITION_CODES.filter(
      (code) => code !== target.position && POSITION_GROUPS[code] === targetGroup
    )
  );
  const otherCodes = shuffleArray(
    ALL_POSITION_CODES.filter(
      (code) => code !== target.position && POSITION_GROUPS[code] !== targetGroup
    )
  );

  const distractors = [...sameGroup, ...otherCodes].slice(0, 3);
  return shuffleArray([target.position, ...distractors]);
}

export function GuessFootballer() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paramGameId = searchParams.get('gameId') ?? '';
  const { user } = useAuth();

  const [gameId, setGameId] = useState(paramGameId);
  const [gameName, setGameName] = useState('Guess the Footballer');
  const [personalBest, setPersonalBest] = useState(0);

  const [allPlayers, setAllPlayers] = useState<CsvFootballer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Start screen preferences
  const [guessType, setGuessType] = useState<GuessType>('name');
  const [mode, setMode] = useState<GameMode>('easy');
  const [poolFilter, setPoolFilter] = useState<PoolFilter>('all');

  // Active round state
  const [stage, setStage] = useState<GameStage>('start');
  const [deck, setDeck] = useState<CsvFootballer[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);

  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  const [timeLeft, setTimeLeft] = useState(SECONDS_PER_PLAYER);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [typedGuess, setTypedGuess] = useState('');
  const [feedback, setFeedback] = useState<RoundFeedback | null>(null);

  // Finish / leaderboard / share state
  const [isNewBest, setIsNewBest] = useState(false);
  const [topPlayers, setTopPlayers] = useState<GameLeaderboardEntry[]>([]);
  const [topPlayersOpen, setTopPlayersOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);

  const autoNextTimerRef = useRef<number | null>(null);
  const scoreRef = useRef(0);
  scoreRef.current = score;

  const clearAutoNextTimer = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAutoNextTimer();
  }, [clearAutoNextTimer]);

  const loadData = useCallback(
    async (forceReload = false) => {
      setLoading(true);
      setError(null);

      try {
        const playersPromise = loadCsvFootballers(forceReload);

        const supabasePromise = (async () => {
          if (!user || !isSupabaseConfigured) return;

          let resolvedId = paramGameId;
          let resolvedName = 'Guess the Footballer';

          const { data: gamesData } = await supabase.from('games').select('id, name');
          const matched = ((gamesData ?? []) as Array<{ id: string; name: string }>).find(
            (g) =>
              (resolvedId && String(g.id) === resolvedId) ||
              g.name.toLowerCase().includes('footballer')
          );

          if (matched) {
            resolvedId = String(matched.id);
            resolvedName = matched.name;
          }

          setGameId(resolvedId);
          setGameName(resolvedName);

          if (resolvedId) {
            const { data: scoreRows } = await supabase
              .from('game_scores')
              .select('score')
              .eq('game_id', resolvedId)
              .eq('user_id', user.id);

            const maxPrev = ((scoreRows ?? []) as Array<{ score: number }>).reduce(
              (max, r) => Math.max(max, Number(r.score ?? 0)),
              0
            );
            setPersonalBest(maxPrev);
          }
        })();

        const [loadedPlayers] = await Promise.all([playersPromise, supabasePromise]);
        setAllPlayers(loadedPlayers);
      } catch {
        setError("Couldn't load the CSV player list right now.");
      } finally {
        setLoading(false);
      }
    },
    [paramGameId, user]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // If user switches to "Guess Club", ensure "Legends Only" isn't selected (since Legends have Club="Icon/Legend")
  const handleSelectGuessType = (nextType: GuessType) => {
    setGuessType(nextType);
    if (nextType === 'club' && poolFilter === 'legends') {
      setPoolFilter('all');
    }
  };

  const activePool = useMemo(() => {
    let base = allPlayers;

    // For Guess Club, only include players who belong to a specific club (exclude Icon/Legend)
    if (guessType === 'club') {
      base = base.filter((p) => p.club !== 'Icon/Legend');
    }

    if (poolFilter === 'stars_legends') {
      return base.filter((p) => !p.category.toLowerCase().includes('lesser-known'));
    }
    if (poolFilter === 'legends') {
      return base.filter((p) => p.status === 'Legend');
    }
    if (poolFilter !== 'all') {
      return base.filter((p) => p.league === poolFilter);
    }

    return base;
  }, [allPlayers, guessType, poolFilter]);

  const currentPlayer = deck[roundIdx] ?? null;

  const easyOptions = useMemo(() => {
    if (!currentPlayer || mode !== 'easy') return [];
    if (guessType === 'club') {
      return buildClubChoices(currentPlayer, activePool, allPlayers);
    }
    if (guessType === 'position') {
      return buildPositionChoices(currentPlayer);
    }
    return buildNameChoices(currentPlayer, activePool, allPlayers);
  }, [activePool, allPlayers, currentPlayer, guessType, mode]);

  const finishRound = useCallback(
    async (finalRawScore: number) => {
      clearAutoNextTimer();
      const clampedScore = Math.min(MAX_SCORE, Math.max(0, Math.round(finalRawScore)));
      setScore(clampedScore);
      setStage('finished');

      const beatBest = clampedScore > personalBest && clampedScore > 0;
      setPersonalBest((prev) => Math.max(prev, clampedScore));
      setIsNewBest(beatBest);

      if (beatBest) {
        confetti({
          particleCount: 100,
          spread: 75,
          origin: { y: 0.6 },
          colors: ['#7C3AED', '#EC4899', '#F59E0B', '#10B981'],
        });
      }

      if (user && gameId && isSupabaseConfigured) {
        await supabase.from('game_scores').insert({
          game_id: gameId,
          user_id: user.id,
          score: clampedScore,
        });

        const { data: lbData } = await supabase.rpc('game_leaderboard', { gid: gameId });
        setTopPlayers((lbData ?? []) as GameLeaderboardEntry[]);
      }
    },
    [clearAutoNextTimer, gameId, personalBest, user]
  );

  const advanceToNextPlayer = useCallback(
    (latestScore: number) => {
      clearAutoNextTimer();
      if (roundIdx + 1 >= deck.length) {
        void finishRound(latestScore);
      } else {
        setRoundIdx((prev) => prev + 1);
        setTimeLeft(SECONDS_PER_PLAYER);
        setHintLevel(0);
        setTypedGuess('');
        setFeedback(null);
      }
    },
    [clearAutoNextTimer, deck.length, finishRound, roundIdx]
  );

  const startRound = () => {
    clearAutoNextTimer();
    const usedSet = getUsedSet(`${guessType}:${poolFilter}`);
    const roundSize = Math.min(PLAYERS_PER_ROUND, activePool.length);
    const nextDeck = drawSessionDeck(activePool, usedSet, roundSize);

    setDeck(nextDeck);
    setRoundIdx(0);
    setScore(0);
    scoreRef.current = 0;
    setCorrectCount(0);
    setStreak(0);
    setBestStreak(0);
    setTimeLeft(SECONDS_PER_PLAYER);
    setHintLevel(0);
    setTypedGuess('');
    setFeedback(null);
    setIsNewBest(false);
    setStage('playing');
  };

  const getCorrectAnswerLabel = useCallback(
    (player: CsvFootballer): string => {
      if (guessType === 'club') return player.club;
      if (guessType === 'position') {
        const full = POSITION_LABELS[player.position];
        return full ? `${player.position} (${full})` : player.position;
      }
      return player.name;
    },
    [guessType]
  );

  const resolveAnswer = useCallback(
    (
      outcome: 'correct' | 'wrong' | 'skipped' | 'timeout',
      selectedOption?: string
    ) => {
      if (!currentPlayer || feedback !== null) return;

      let nextScore = scoreRef.current;
      const answerLabel = getCorrectAnswerLabel(currentPlayer);

      if (outcome === 'correct') {
        const basePoints = mode === 'hard' ? 20 : 10;
        const maxBonus = mode === 'hard' ? 10 : 5;
        const timeBonus = Math.round((Math.max(0, timeLeft) / SECONDS_PER_PLAYER) * maxBonus);

        const nextStreak = streak + 1;
        const streakBonus = nextStreak > 3 ? 5 : 0;
        const earned = basePoints + timeBonus + streakBonus;

        nextScore = Math.min(MAX_SCORE, scoreRef.current + earned);
        scoreRef.current = nextScore;
        setScore(nextScore);
        setCorrectCount((prev) => prev + 1);
        setStreak(nextStreak);
        setBestStreak((prev) => Math.max(prev, nextStreak));

        const praise =
          nextStreak >= 4
            ? `Fire! 🔥 ${nextStreak} in a row!`
            : timeBonus >= maxBonus - 1
              ? 'Poa! Quick reflexes ⚡'
              : 'Fire! 🔥';

        setFeedback({
          status: 'correct',
          message: praise,
          answerLabel,
          pointsEarned: earned,
          selectedOption,
        });
      } else {
        setStreak(0);
        const msg =
          outcome === 'timeout'
            ? "Time's up! Pole, next one!"
            : outcome === 'skipped'
              ? 'Skipped — pole, next one!'
              : 'Pole, next one!';

        setFeedback({
          status: outcome,
          message: msg,
          answerLabel,
          pointsEarned: 0,
          selectedOption,
        });
      }

      clearAutoNextTimer();
      autoNextTimerRef.current = window.setTimeout(() => {
        advanceToNextPlayer(nextScore);
      }, 1500);
    },
    [
      advanceToNextPlayer,
      clearAutoNextTimer,
      currentPlayer,
      feedback,
      getCorrectAnswerLabel,
      mode,
      streak,
      timeLeft,
    ]
  );

  // 20-second per-player countdown
  useEffect(() => {
    if (stage !== 'playing' || !currentPlayer || feedback !== null) {
      return;
    }

    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 0.1) {
          window.clearInterval(timer);
          return 0;
        }
        return Math.max(0, Number((prev - 0.1).toFixed(1)));
      });
    }, 100);

    return () => window.clearInterval(timer);
  }, [currentPlayer, feedback, stage]);

  useEffect(() => {
    if (stage === 'playing' && feedback === null && timeLeft <= 0) {
      resolveAnswer('timeout');
    }
  }, [feedback, resolveAnswer, stage, timeLeft]);

  const handleUseHint = () => {
    if (!currentPlayer || feedback !== null || hintLevel >= 2) return;
    setHintLevel((prev) => (prev === 0 ? 1 : 2));
    setScore((prev) => {
      const updated = Math.max(0, prev - 5);
      scoreRef.current = updated;
      return updated;
    });
  };

  const handleEasyChoice = (choice: string) => {
    if (!currentPlayer || feedback !== null) return;
    const isRight =
      guessType === 'club'
        ? choice === currentPlayer.club
        : guessType === 'position'
          ? choice === currentPlayer.position
          : choice === currentPlayer.name;
    resolveAnswer(isRight ? 'correct' : 'wrong', choice);
  };

  const handleHardSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!currentPlayer || feedback !== null || !typedGuess.trim()) return;
    const isRight =
      guessType === 'club'
        ? isClubNameMatch(typedGuess, currentPlayer.club)
        : guessType === 'position'
          ? isPositionMatch(typedGuess, currentPlayer.position)
          : isFootballerNameMatch(typedGuess, currentPlayer.name);
    resolveAnswer(isRight ? 'correct' : 'wrong');
  };

  const timerPercent = Math.max(0, Math.min(100, (timeLeft / SECONDS_PER_PLAYER) * 100));

  const guessTypeLabel =
    guessType === 'club' ? 'Club' : guessType === 'position' ? 'Position' : 'Player Name';

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => navigate('/challenges?tab=games')}
            aria-label="Back to games"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-base font-bold truncate">{gameName}</h1>
          <button
            type="button"
            onClick={() => setTopPlayersOpen(true)}
            disabled={!gameId}
            className="flex h-11 items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#F59E0B] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <Trophy size={15} />
            <span>Top players</span>
          </button>
        </header>

        <main className="flex flex-1 flex-col px-4 py-4 space-y-4">
          {loading ? (
            <div className="space-y-4 pt-4 animate-pulse">
              <div className="h-40 rounded-3xl bg-black/8 dark:bg-white/10" />
              <div className="h-24 rounded-2xl bg-black/8 dark:bg-white/10" />
              <div className="h-14 rounded-full bg-black/8 dark:bg-white/10" />
            </div>
          ) : error ? (
            <div className="my-auto rounded-3xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="font-display text-base font-bold text-rose-500 dark:text-rose-200">
                {error}
              </p>
              <GradientButton
                variant="secondary"
                fullWidth={false}
                onClick={() => loadData(true)}
              >
                Retry
              </GradientButton>
            </div>
          ) : stage === 'start' ? (
            <div className="flex flex-1 flex-col justify-between space-y-5 py-1">
              <div className="space-y-4">
                {/* Hero Card */}
                <div className="rounded-3xl bg-brand-gradient p-5 text-white shadow-brand-glow space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-3xl" aria-hidden="true">
                      ⚽
                    </span>
                    {personalBest > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-3 py-1 text-xs font-bold tabular-nums">
                        <Trophy size={13} />
                        Best: {personalBest}
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-2xl font-extrabold">
                    Guess the Footballer
                  </h2>
                  <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                    20 players per round from the 1,000-player Top 5 Leagues &amp; Legends
                    roster. Choose to guess their <strong>Name</strong>,{' '}
                    <strong>Club</strong>, or <strong>Position</strong>!
                  </p>
                </div>

                {/* Step 1: What to guess */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                    1. What do you want to guess?
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'name',
                          label: 'Name',
                          icon: UserRound,
                          sub: 'Who is it?',
                        },
                        {
                          id: 'club',
                          label: 'Club',
                          icon: Shield,
                          sub: 'Which team?',
                        },
                        {
                          id: 'position',
                          label: 'Position',
                          icon: Sparkles,
                          sub: 'CF, AMF, GK...',
                        },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      const selected = guessType === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectGuessType(item.id)}
                          className={`flex min-h-[82px] flex-col items-center justify-center rounded-2xl border p-2.5 text-center transition-all cursor-pointer ${
                            selected
                              ? 'border-[#EC4899] bg-[#EC4899]/12 shadow-sm'
                              : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
                          }`}
                        >
                          <Icon
                            size={18}
                            className={selected ? 'text-[#EC4899]' : 'text-[#76768C]'}
                          />
                          <p className="mt-1.5 font-display text-sm font-bold">
                            {item.label}
                          </p>
                          <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0]">
                            {item.sub}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Answer Mode */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                    2. Difficulty
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setMode('easy')}
                      className={`min-h-[76px] rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        mode === 'easy'
                          ? 'border-[#EC4899] bg-[#EC4899]/10 shadow-sm'
                          : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
                      }`}
                    >
                      <p className="font-display text-sm font-bold">Easy</p>
                      <p className="mt-0.5 text-[11px] text-[#525266] dark:text-[#B4B4C7]">
                        4 choices · 10 + 5 speed pts
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMode('hard')}
                      className={`min-h-[76px] rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        mode === 'hard'
                          ? 'border-[#EC4899] bg-[#EC4899]/10 shadow-sm'
                          : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
                      }`}
                    >
                      <p className="font-display text-sm font-bold">Hard</p>
                      <p className="mt-0.5 text-[11px] text-[#525266] dark:text-[#B4B4C7]">
                        Type answer · 20 + 10 speed pts
                      </p>
                    </button>
                  </div>
                </div>

                {/* Step 3: League / Roster Filter */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                    3. Roster Filter
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {POOL_FILTERS.map((f) => {
                      const disabled = guessType === 'club' && f.id === 'legends';
                      const active = poolFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => setPoolFilter(f.id)}
                          className={`min-h-[36px] rounded-full px-3 text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-brand-gradient text-white shadow-sm'
                              : 'border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7]'
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <GradientButton onClick={startRound} disabled={activePool.length === 0}>
                  Kick off round ({guessTypeLabel}) ⚽
                </GradientButton>
                <p className="text-center text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                  {activePool.length} players in pool · {Math.min(PLAYERS_PER_ROUND, activePool.length)} per session · No repeats
                </p>
              </div>
            </div>
          ) : stage === 'finished' ? (
            <div className="space-y-5">
              <div className="rounded-3xl border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-6 text-center space-y-3">
                <p className="text-xs font-bold uppercase tracking-widest text-[#EC4899]">
                  {isNewBest ? 'New Personal Best 🎉' : 'Full Time ⚽'}
                </p>
                <p className="font-display text-5xl font-extrabold tabular-nums">{score}</p>
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-semibold text-[#525266] dark:text-[#B4B4C7] tabular-nums">
                  <span>
                    {correctCount} / {deck.length} correct
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>🔥 Best streak: {bestStreak}</span>
                  <span aria-hidden="true">·</span>
                  <span>Best: {personalBest} pts</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-3">
                  <GradientButton variant="secondary" onClick={startRound}>
                    <span className="inline-flex items-center gap-1.5">
                      <RotateCcw size={15} />
                      <span>Play again</span>
                    </span>
                  </GradientButton>
                  <GradientButton onClick={() => setSendOpen(true)}>
                    <span className="inline-flex items-center gap-1.5">
                      <Send size={15} />
                      <span>Share to friend</span>
                    </span>
                  </GradientButton>
                </div>

                <div className="flex items-center justify-center gap-4 pt-1">
                  {gameId && (
                    <button
                      type="button"
                      onClick={() => setTopPlayersOpen(true)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-bold text-[#F59E0B] hover:underline cursor-pointer"
                    >
                      <Trophy size={14} />
                      <span>Top players</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStage('start')}
                    className="min-h-[40px] text-xs font-semibold text-[#76768C] dark:text-[#9898B0] hover:underline cursor-pointer"
                  >
                    Change mode
                  </button>
                </div>
              </div>

              {topPlayers.length > 0 && (
                <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3">
                  <h2 className="font-display text-sm font-bold flex items-center gap-1.5">
                    <Trophy size={15} className="text-[#F59E0B]" />
                    <span>Top players</span>
                  </h2>
                  <div className="space-y-2">
                    {topPlayers.slice(0, 10).map((entry) => (
                      <div
                        key={`${entry.user_id}-${entry.pos}`}
                        className="flex items-center gap-3 text-sm"
                      >
                        <span className="w-6 font-bold text-[#F59E0B] tabular-nums">
                          #{entry.pos}
                        </span>
                        <Avatar
                          src={entry.avatar_url}
                          name={entry.display_name || entry.username}
                          size="sm"
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {entry.display_name || entry.username}
                        </span>
                        <span className="font-bold tabular-nums">{entry.best_score}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : currentPlayer ? (
            <div className="flex flex-1 flex-col justify-between space-y-3.5">
              {/* Progress, Streak & Score Row */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                  <span className="rounded-full border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-3 py-1">
                    {roundIdx + 1}/{deck.length}
                  </span>

                  <motion.span
                    key={streak}
                    initial={{ scale: streak > 0 ? 1.18 : 1 }}
                    animate={{ scale: 1 }}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${
                      streak >= 3
                        ? 'bg-[#F59E0B]/18 text-[#F59E0B]'
                        : 'bg-black/5 dark:bg-white/8 text-[#525266] dark:text-[#B4B4C7]'
                    }`}
                  >
                    <Flame size={13} className={streak >= 3 ? 'fill-[#F59E0B]' : ''} />
                    <span>🔥 {streak} streak</span>
                  </motion.span>

                  <span className="text-[#F59E0B] font-extrabold">{score} pts</span>
                </div>

                {/* 20s Countdown Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} />
                      <span>Guess the {guessTypeLabel}</span>
                    </span>
                    <span className={timeLeft <= 5 ? 'text-rose-500 font-bold' : ''}>
                      {Math.ceil(timeLeft)}s
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-100 ${
                        timeLeft <= 5 ? 'bg-rose-500' : 'bg-brand-gradient'
                      }`}
                      style={{ width: `${timerPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Player Clue Card */}
              <motion.div
                key={currentPlayer.id}
                animate={
                  feedback?.status === 'correct'
                    ? { scale: [1, 1.02, 1] }
                    : feedback
                      ? { x: [0, -6, 6, -4, 4, 0] }
                      : { scale: 1, x: 0 }
                }
                transition={{ duration: 0.35 }}
                className={`relative overflow-hidden rounded-3xl border-2 bg-gradient-to-br from-[#171726] via-[#1E1B36] to-[#12121D] p-5 text-white shadow-xl transition-colors ${
                  feedback?.status === 'correct'
                    ? 'border-emerald-500'
                    : feedback
                      ? 'border-rose-500'
                      : 'border-white/12'
                }`}
              >
                {/* Top Card Header: Rating + Player Portrait / Silhouette */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-tr from-[#7C3AED] to-[#EC4899] p-0.5 shadow-md">
                      <div className="h-full w-full overflow-hidden rounded-[14px] bg-[#111118] flex items-center justify-center">
                        <img
                          src={`https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=300&h=300&fit=crop&q=80`}
                          alt={currentPlayer.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover opacity-90 contrast-125"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                        <span className="absolute bottom-1 right-1 rounded-md bg-black/60 px-1.5 py-0.5 font-display text-[9px] font-extrabold text-white tabular-nums backdrop-blur-xs">
                          {currentPlayer.overallRating} OVR
                        </span>
                      </div>
                    </div>

                    <div>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider ${
                          currentPlayer.status === 'Legend'
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-emerald-400/20 text-emerald-300'
                        }`}
                      >
                        {currentPlayer.status}
                      </span>
                      <p className="mt-1 font-display text-lg font-extrabold leading-tight">
                        {guessType === 'name' ? 'Mystery Player' : currentPlayer.name}
                      </p>
                    </div>
                  </div>

                  {guessType !== 'position' && (
                    <div className="rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-center shrink-0">
                      <p className="font-display text-sm font-black">
                        {currentPlayer.position}
                      </p>
                      <p className="text-[9px] text-white/70">POS</p>
                    </div>
                  )}
                </div>

                {/* Clue Rows based on guessType */}
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                      Nationality
                    </p>
                    <p className="mt-0.5 truncate text-sm font-bold">
                      {currentPlayer.nationality}
                    </p>
                  </div>

                  {guessType === 'club' ? (
                    <div className="rounded-2xl border border-dashed border-[#EC4899]/60 bg-[#EC4899]/10 px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#EC4899]">
                        Club
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-white">???</p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                        Club
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold">
                        {currentPlayer.club}
                      </p>
                    </div>
                  )}

                  {guessType !== 'club' && (
                    <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                        League
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold">
                        {currentPlayer.league}
                      </p>
                    </div>
                  )}

                  {guessType === 'position' ? (
                    <div className="rounded-2xl border border-dashed border-[#EC4899]/60 bg-[#EC4899]/10 px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#EC4899]">
                        Position
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-white">???</p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                        Playing Style
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold">
                        {currentPlayer.playingStyle}
                      </p>
                    </div>
                  )}

                  {guessType === 'club' && (
                    <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                        Position
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold">
                        {currentPlayer.position} ·{' '}
                        {POSITION_LABELS[currentPlayer.position] || currentPlayer.position}
                      </p>
                    </div>
                  )}
                </div>

                {/* Green / Red Flash Feedback Overlay */}
                <AnimatePresence>
                  {feedback && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className={`absolute inset-0 flex flex-col items-center justify-center p-5 text-center backdrop-blur-xs ${
                        feedback.status === 'correct'
                          ? 'bg-emerald-600/85'
                          : 'bg-rose-600/85'
                      }`}
                    >
                      <motion.div
                        initial={{ scale: 0.9, y: 8 }}
                        animate={{ scale: 1, y: 0 }}
                        className="space-y-1.5 text-white"
                      >
                        <div className="flex items-center justify-center gap-1.5 text-sm font-bold">
                          {feedback.status === 'correct' ? (
                            <CheckCircle2 size={20} />
                          ) : (
                            <XCircle size={20} />
                          )}
                          <span>{feedback.message}</span>
                        </div>
                        <p className="font-display text-2xl font-extrabold">
                          {feedback.answerLabel}
                        </p>
                        {feedback.pointsEarned > 0 && (
                          <p className="text-sm font-extrabold text-amber-200 tabular-nums">
                            +{feedback.pointsEarned} pts
                          </p>
                        )}
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>

              {/* Active Hints Display */}
              {hintLevel > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold">
                  {guessType === 'name' && (
                    <>
                      <span className="rounded-full bg-[#F59E0B]/15 px-3 py-1 text-[#F59E0B]">
                        ⭐ {currentPlayer.category} · Starts with &ldquo;
                        {currentPlayer.name.charAt(0).toUpperCase()}&rdquo;
                      </span>
                      {hintLevel >= 2 && (
                        <span className="rounded-full bg-[#7C3AED]/15 px-3 py-1 text-[#7C3AED] dark:text-[#C4B5FD] tabular-nums">
                          🔤 {getPlayerLetterCount(currentPlayer.name)} letters
                        </span>
                      )}
                    </>
                  )}
                  {guessType === 'club' && (
                    <>
                      <span className="rounded-full bg-[#F59E0B]/15 px-3 py-1 text-[#F59E0B]">
                        🏆 League: {currentPlayer.league}
                      </span>
                      {hintLevel >= 2 && (
                        <span className="rounded-full bg-[#7C3AED]/15 px-3 py-1 text-[#7C3AED] dark:text-[#C4B5FD] tabular-nums">
                          🔤 Starts with &ldquo;{currentPlayer.club.charAt(0).toUpperCase()}
                          &rdquo; · {getPlayerLetterCount(currentPlayer.club)} letters
                        </span>
                      )}
                    </>
                  )}
                  {guessType === 'position' && (
                    <>
                      <span className="rounded-full bg-[#F59E0B]/15 px-3 py-1 text-[#F59E0B]">
                        ⚡ Style: {currentPlayer.playingStyle}
                      </span>
                      {hintLevel >= 2 && (
                        <span className="rounded-full bg-[#7C3AED]/15 px-3 py-1 text-[#7C3AED] dark:text-[#C4B5FD]">
                          🧭 Zone: {POSITION_GROUPS[currentPlayer.position]}
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Answer Controls */}
              {mode === 'easy' ? (
                <div className="grid grid-cols-2 gap-2">
                  {easyOptions.map((optionValue) => {
                    const correctVal =
                      guessType === 'club'
                        ? currentPlayer.club
                        : guessType === 'position'
                          ? currentPlayer.position
                          : currentPlayer.name;
                    const isCorrectOption = optionValue === correctVal;
                    const isPicked = feedback?.selectedOption === optionValue;

                    let cardStyle =
                      'border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] hover:border-[#EC4899]/60';
                    if (feedback) {
                      if (isCorrectOption) {
                        cardStyle =
                          'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300';
                      } else if (isPicked) {
                        cardStyle =
                          'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300';
                      } else {
                        cardStyle =
                          'border-black/6 dark:border-white/6 bg-white/50 dark:bg-[#15151F]/50 opacity-60';
                      }
                    }

                    return (
                      <button
                        key={optionValue}
                        type="button"
                        disabled={feedback !== null}
                        onClick={() => handleEasyChoice(optionValue)}
                        className={`min-h-[54px] rounded-2xl border px-3 py-2 text-center font-display text-xs sm:text-sm font-bold leading-tight transition-all cursor-pointer disabled:cursor-default ${cardStyle}`}
                      >
                        <span>{optionValue}</span>
                        {guessType === 'position' && POSITION_LABELS[optionValue] && (
                          <span className="block mt-0.5 text-[10px] font-medium opacity-75">
                            {POSITION_LABELS[optionValue]}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <form onSubmit={handleHardSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={typedGuess}
                    disabled={feedback !== null}
                    onChange={(e) => setTypedGuess(e.target.value)}
                    placeholder={
                      guessType === 'club'
                        ? 'Type club (e.g. Arsenal, PSG)...'
                        : guessType === 'position'
                          ? 'Type position (e.g. CF, AMF, Striker)...'
                          : 'Type player name...'
                    }
                    autoFocus
                    className="min-h-[48px] flex-1 rounded-2xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#15151F] px-4 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none disabled:opacity-60"
                  />
                  <GradientButton
                    type="submit"
                    fullWidth={false}
                    disabled={feedback !== null || !typedGuess.trim()}
                  >
                    Guess
                  </GradientButton>
                </form>
              )}

              {/* Hint (-5 pts) + Skip (0 pts) Row */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={feedback !== null || hintLevel >= 2}
                  onClick={handleUseHint}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 text-xs font-semibold hover:border-[#F59E0B] disabled:opacity-45 cursor-pointer"
                >
                  <Lightbulb size={15} className="text-[#F59E0B]" />
                  <span>
                    {hintLevel === 0
                      ? 'Hint 1 (-5)'
                      : hintLevel === 1
                        ? 'Hint 2 (-5)'
                        : 'Hints used'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={feedback !== null}
                  onClick={() => resolveAnswer('skipped')}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 text-xs font-semibold text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-45 cursor-pointer"
                >
                  <SkipForward size={15} />
                  <span>Skip (0 pts)</span>
                </button>
              </div>
            </div>
          ) : null}
        </main>
      </div>

      <AnimatePresence>
        {sendOpen && (
          <SendToFriendSheet
            title="Share your score"
            messageText={`I just scored ${score} pts (${correctCount}/${deck.length} right, 🔥 ${bestStreak} streak) guessing ${guessTypeLabel} on ${gameName}! Try beat my score ⚽🔥`}
            onClose={() => setSendOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {topPlayersOpen && gameId && (
          <GameLeaderboardModal
            gameId={gameId}
            gameName={gameName}
            onClose={() => setTopPlayersOpen(false)}
          />
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
