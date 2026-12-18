import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Flame,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { KnockoutBracketView } from '../../components/super/KnockoutBracketView';
import { SuperVaultTab } from '../../components/super/SuperVaultTab';
import { useAuth } from '../../hooks/useAuth';
import {
  isFounderIdentity,
  refreshSuperProgressForUser,
  setSuperProgressCache,
  useSuperProgress,
} from '../../hooks/useSuperPerks';
import { useToast } from '../../hooks/useToast';
import { notifyWalletRefresh } from '../../hooks/useWallet';
import {
  getCategoryMeta,
  GUESS_CATEGORIES,
  loadCategoryItems,
  type GuessCategoryId,
  type GuessItem,
} from '../../lib/guessData';
import {
  buildEasyChoices,
  buildSeededRoundDeck,
  calculateRoundPoints,
  type ResolvedGuessItem,
} from '../../lib/guessEngine';
import {
  DEFAULT_SUPER_RULES,
  generateTournamentCode,
  type UserSuperProgress,
} from '../../lib/superPerks';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

type MainTab = 'arena' | 'host' | 'vault';

interface SuperTournamentRow {
  id: string;
  creator_id: string;
  code: string;
  title: string;
  description: string;
  rules: string[];
  categories: GuessCategoryId[];
  max_players: number;
  round_duration_sec: number;
  status: 'lobby' | 'countdown' | 'active' | 'finished' | 'cancelled';
  current_round: number;
  countdown_ends_at: string | null;
  round_ends_at: string | null;
  round_seed: string;
  winner_id: string | null;
  created_at: string;
}

interface TournamentPlayerRow {
  id: string;
  tournament_id: string;
  user_id: string;
  status: 'joined' | 'playing' | 'eliminated' | 'winner' | 'left';
  total_points: number;
  current_round_score: number;
  current_round_correct: number;
  current_round_time_ms: number;
  current_round_submitted_at: string | null;
  eliminated_round: number | null;
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
}

const QUESTIONS_PER_KNOCKOUT = 6;
const QUESTION_SECONDS = 15;

export function SuperTournament() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isOwner } = useAuth();
  const { showToast } = useToast();
  const isFounder = isFounderIdentity({ email: user?.email, isOwner });
  const myProgress = useSuperProgress(user?.id, { isFounder });

  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<MainTab>(
    initialTab === 'vault' ? 'vault' : initialTab === 'host' ? 'host' : 'arena'
  );
  const [localProgress, setLocalProgress] = useState<UserSuperProgress | null>(null);
  const activeProgress = localProgress ?? myProgress;

  // Arena list
  const [tournaments, setTournaments] = useState<SuperTournamentRow[]>([]);
  const [playerCounts, setPlayerCounts] = useState<Record<string, number>>({});
  const [loadingList, setLoadingList] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joiningByCode, setJoiningByCode] = useState(false);

  // Host form
  const [hostTitle, setHostTitle] = useState('');
  const [hostMaxPlayers, setHostMaxPlayers] = useState<number>(16);
  const [hostRoundSec, setHostRoundSec] = useState<number>(120);
  const [selectedCats, setSelectedCats] = useState<GuessCategoryId[]>([
    'football-legends',
    'landmarks',
    'club-logos',
    'world-flags',
    'actors',
    'wild-animals',
  ]);
  const [customRule, setCustomRule] = useState('');
  const [hostRules, setHostRules] = useState<string[]>(DEFAULT_SUPER_RULES);
  const [creating, setCreating] = useState(false);

  // Active room
  const [activeId, setActiveId] = useState<string | null>(() => searchParams.get('id'));
  const [room, setRoom] = useState<SuperTournamentRow | null>(null);
  const [players, setPlayers] = useState<TournamentPlayerRow[]>([]);
  const [rulesChecked, setRulesChecked] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  // Live synced timers
  const [nowMs, setNowMs] = useState(() => Date.now());
  const advanceCalledRef = useRef<string>('');

  // In-round knockout quiz play state
  const [playingRoundNum, setPlayingRoundNum] = useState<number | null>(null);
  const [roundLoading, setRoundLoading] = useState(false);
  const [roundPool, setRoundPool] = useState<GuessItem[]>([]);
  const [roundDeck, setRoundDeck] = useState<ResolvedGuessItem[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [qTimeLeft, setQTimeLeft] = useState(QUESTION_SECONDS);
  const [qImageLoaded, setQImageLoaded] = useState(false);
  const [qFeedback, setQFeedback] = useState<{
    correct: boolean;
    answer: string;
    choice?: string;
    pts: number;
  } | null>(null);
  const [roundScore, setRoundScore] = useState(0);
  const [roundCorrect, setRoundCorrect] = useState(0);
  const [roundStreak, setRoundStreak] = useState(0);
  const roundStartedAtRef = useRef<number>(0);
  const celebratedRef = useRef<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!user?.id || !isSupabaseConfigured) return;
    void refreshSuperProgressForUser(user.id, { isFounder }).then((p) => {
      setLocalProgress(p);
      setSuperProgressCache(p);
    });
  }, [user?.id, isFounder]);

  const mapTournament = (r: Record<string, unknown>): SuperTournamentRow => ({
    id: String(r.id),
    creator_id: String(r.creator_id),
    code: String(r.code ?? ''),
    title: String(r.title ?? 'Super Tournament'),
    description: String(r.description ?? ''),
    rules: Array.isArray(r.rules) ? r.rules.map(String) : DEFAULT_SUPER_RULES,
    categories: Array.isArray(r.categories)
      ? (r.categories.map(String) as GuessCategoryId[])
      : [],
    max_players: Number(r.max_players ?? 16),
    round_duration_sec: Number(r.round_duration_sec ?? 120),
    status: String(r.status ?? 'lobby') as SuperTournamentRow['status'],
    current_round: Number(r.current_round ?? 0),
    countdown_ends_at: r.countdown_ends_at ? String(r.countdown_ends_at) : null,
    round_ends_at: r.round_ends_at ? String(r.round_ends_at) : null,
    round_seed: String(r.round_seed ?? 'seed'),
    winner_id: r.winner_id ? String(r.winner_id) : null,
    created_at: String(r.created_at ?? ''),
  });

  const loadTournamentList = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoadingList(false);
      return;
    }
    setLoadingList(true);
    try {
      const { data, error } = await supabase
        .from('super_tournaments')
        .select('*')
        .in('status', ['lobby', 'countdown', 'active', 'finished'])
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) {
        if (error.code === '42P01' || error.message.includes('super_tournaments')) {
          setSchemaMissing(true);
        }
        return;
      }
      setSchemaMissing(false);
      const list = ((data ?? []) as Array<Record<string, unknown>>).map(mapTournament);
      setTournaments(list);

      if (list.length > 0) {
        const { data: pRows } = await supabase
          .from('super_tournament_players')
          .select('tournament_id, status')
          .in(
            'tournament_id',
            list.map((t) => t.id)
          )
          .neq('status', 'left');
        const counts: Record<string, number> = {};
        for (const row of (pRows ?? []) as Array<{ tournament_id: string }>) {
          counts[row.tournament_id] = (counts[row.tournament_id] ?? 0) + 1;
        }
        setPlayerCounts(counts);
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadActiveRoom = useCallback(
    async (tid: string) => {
      if (!isSupabaseConfigured) return;
      const [{ data: tData }, { data: pData }] = await Promise.all([
        supabase.from('super_tournaments').select('*').eq('id', tid).maybeSingle(),
        supabase
          .from('super_tournament_players')
          .select('*')
          .eq('tournament_id', tid)
          .neq('status', 'left')
          .order('total_points', { ascending: false }),
      ]);

      if (!tData) return;
      const mappedRoom = mapTournament(tData as Record<string, unknown>);
      setRoom(mappedRoom);

      const rawPlayers = (pData ?? []) as Array<Record<string, unknown>>;
      const uids = rawPlayers.map((p) => String(p.user_id));
      const profileMap = new Map<
        string,
        { username: string; display_name: string; avatar_url: string | null }
      >();
      if (uids.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url')
          .in('id', uids);
        for (const pr of (profs ?? []) as Array<Record<string, unknown>>) {
          profileMap.set(String(pr.id), {
            username: String(pr.username ?? 'player'),
            display_name: String(pr.display_name ?? pr.username ?? 'Player'),
            avatar_url: pr.avatar_url ? String(pr.avatar_url) : null,
          });
        }
      }

      setPlayers(
        rawPlayers.map((r) => {
          const uid = String(r.user_id);
          const pr = profileMap.get(uid);
          return {
            id: String(r.id),
            tournament_id: String(r.tournament_id),
            user_id: uid,
            status: String(r.status) as TournamentPlayerRow['status'],
            total_points: Number(r.total_points ?? 0),
            current_round_score: Number(r.current_round_score ?? 0),
            current_round_correct: Number(r.current_round_correct ?? 0),
            current_round_time_ms: Number(r.current_round_time_ms ?? 0),
            current_round_submitted_at: r.current_round_submitted_at
              ? String(r.current_round_submitted_at)
              : null,
            eliminated_round:
              r.eliminated_round !== null && r.eliminated_round !== undefined
                ? Number(r.eliminated_round)
                : null,
            username: pr?.username ?? 'player',
            display_name: pr?.display_name ?? 'Player',
            avatar_url: pr?.avatar_url ?? null,
          };
        })
      );

      if (mappedRoom.status === 'finished' && mappedRoom.winner_id && user?.id) {
        if (celebratedRef.current !== mappedRoom.id && mappedRoom.winner_id === user.id) {
          celebratedRef.current = mappedRoom.id;
          confetti({
            particleCount: 140,
            spread: 90,
            origin: { y: 0.5 },
            colors: ['#FACC15', '#EC4899', '#7C3AED', '#22D3EE'],
          });
        }
        void refreshSuperProgressForUser(user.id, { isFounder }).then((p) => {
          setLocalProgress(p);
          setSuperProgressCache(p);
        });
        notifyWalletRefresh();
      }
    },
    [user?.id, isFounder]
  );

  useEffect(() => {
    void loadTournamentList();
  }, [loadTournamentList]);

  useEffect(() => {
    if (!activeId) return;
    void loadActiveRoom(activeId);

    const ch = supabase
      .channel(`super-tournament-${activeId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'super_tournaments', filter: `id=eq.${activeId}` },
        () => void loadActiveRoom(activeId)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'super_tournament_players',
          filter: `tournament_id=eq.${activeId}`,
        },
        () => void loadActiveRoom(activeId)
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(ch);
    };
  }, [activeId, loadActiveRoom]);

  // Server-authoritative state advancement when countdown or round clock reaches 0
  useEffect(() => {
    if (!room || !isSupabaseConfigured) return;

    const countdownDue =
      room.status === 'countdown' &&
      room.countdown_ends_at &&
      nowMs >= new Date(room.countdown_ends_at).getTime();

    const roundDue =
      room.status === 'active' &&
      room.round_ends_at &&
      nowMs >= new Date(room.round_ends_at).getTime();

    if (countdownDue || roundDue) {
      const key = `${room.id}:${room.status}:${room.current_round}`;
      if (advanceCalledRef.current !== key) {
        advanceCalledRef.current = key;
        void supabase
          .rpc('advance_super_tournament_state', { p_tournament_id: room.id })
          .then(() => loadActiveRoom(room.id));
      }
    }
  }, [loadActiveRoom, nowMs, room]);

  const myPlayer = useMemo(
    () => players.find((p) => p.user_id === user?.id) ?? null,
    [players, user?.id]
  );
  const isCreator = Boolean(room && user && room.creator_id === user.id);

  // Start playing current knockout round
  const beginKnockoutRound = useCallback(async () => {
    if (!room || room.status !== 'active' || !myPlayer || myPlayer.status !== 'playing') return;
    if (myPlayer.current_round_submitted_at) return;

    const catIdx = Math.max(0, Math.min(5, room.current_round - 1));
    const catId = room.categories[catIdx];
    if (!catId) return;

    setPlayingRoundNum(room.current_round);
    setRoundLoading(true);
    try {
      const meta = getCategoryMeta(catId);
      const pool = await loadCategoryItems(catId);
      const deck = await buildSeededRoundDeck(
        pool,
        `${room.round_seed}-r${room.current_round}`,
        QUESTIONS_PER_KNOCKOUT,
        { preferLogo: meta.imageKind === 'crest' || meta.imageKind === 'logo' }
      );
      setRoundPool(pool);
      setRoundDeck(deck);
      setQIdx(0);
      setRoundScore(0);
      setRoundCorrect(0);
      setRoundStreak(0);
      setQFeedback(null);
      setQImageLoaded(false);
      setQTimeLeft(QUESTION_SECONDS);
      roundStartedAtRef.current = Date.now();
    } catch {
      showToast('Could not load round photos. Tap Play Round to retry.', 'error');
      setPlayingRoundNum(null);
    } finally {
      setRoundLoading(false);
    }
  }, [myPlayer, room, showToast]);

  // Question countdown inside active knockout round
  useEffect(() => {
    if (playingRoundNum === null || roundLoading || !qImageLoaded || qFeedback) return;
    const currentQ = roundDeck[qIdx];
    if (!currentQ) return;

    const startedAt = Date.now();
    const initial = qTimeLeft;
    const iv = window.setInterval(() => {
      const left = Math.max(0, initial - (Date.now() - startedAt) / 1000);
      setQTimeLeft(left);
      if (left <= 0) {
        window.clearInterval(iv);
        handleSelectChoice(null);
      }
    }, 100);

    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playingRoundNum, roundLoading, qImageLoaded, qIdx, Boolean(qFeedback)]);

  const submitRoundToServer = useCallback(
    async (finalScore: number, finalCorrect: number) => {
      if (!room || !user || playingRoundNum === null) return;
      const catId = room.categories[Math.max(0, Math.min(5, playingRoundNum - 1))];
      const elapsedMs = Math.max(500, Date.now() - roundStartedAtRef.current);
      setPlayingRoundNum(null);

      try {
        const { data, error } = await supabase.rpc('submit_super_round_score', {
          p_tournament_id: room.id,
          p_round: playingRoundNum,
          p_category: catId,
          p_score: finalScore,
          p_correct: finalCorrect,
          p_total: Math.max(1, roundDeck.length),
          p_time_ms: elapsedMs,
        });
        if (error) throw error;
        const ptsGain = Number((data as Record<string, unknown> | null)?.points_earned ?? 0);
        showToast(
          ptsGain > 0
            ? `Round locked in! +${ptsGain} Super Points earned 🔥`
            : 'Round score locked in!',
          'success'
        );
        void loadActiveRoom(room.id);
        void refreshSuperProgressForUser(user.id, { isFounder }).then((p) => {
          setLocalProgress(p);
          setSuperProgressCache(p);
        });
      } catch {
        showToast('Could not submit round score right now.', 'error');
      }
    },
    [isFounder, loadActiveRoom, playingRoundNum, room, roundDeck.length, showToast, user]
  );

  const handleSelectChoice = (choice: string | null) => {
    const currentQ = roundDeck[qIdx];
    if (!currentQ || qFeedback) return;

    const isCorrect = choice !== null && choice === currentQ.answer;
    const nextStreak = isCorrect ? roundStreak + 1 : 0;
    const pts = isCorrect
      ? calculateRoundPoints({
          mode: 'easy',
          timeLeft: qTimeLeft,
          totalTime: QUESTION_SECONDS,
          nextStreak,
          hintsUsed: 0,
        })
      : 0;

    const nextScore = roundScore + pts;
    const nextCorrect = roundCorrect + (isCorrect ? 1 : 0);
    setRoundScore(nextScore);
    setRoundCorrect(nextCorrect);
    setRoundStreak(nextStreak);
    setQFeedback({
      correct: isCorrect,
      answer: currentQ.answer,
      choice: choice ?? undefined,
      pts,
    });

    window.setTimeout(() => {
      if (qIdx + 1 >= roundDeck.length) {
        void submitRoundToServer(nextScore, nextCorrect);
      } else {
        setQIdx((i) => i + 1);
        setQFeedback(null);
        setQImageLoaded(false);
        setQTimeLeft(QUESTION_SECONDS);
      }
    }, 1100);
  };

  const currentQ = roundDeck[qIdx] ?? null;
  const currentQChoices = useMemo(() => {
    if (!currentQ) return [];
    return buildEasyChoices(currentQ, roundPool.length >= 4 ? roundPool : roundDeck);
  }, [currentQ, roundDeck, roundPool]);

  const toggleHostCategory = (catId: GuessCategoryId) => {
    setSelectedCats((prev) => {
      if (prev.includes(catId)) return prev.filter((c) => c !== catId);
      if (prev.length >= 6) {
        showToast('Exactly 6 categories allowed per Super Tournament.', 'info');
        return prev;
      }
      return [...prev, catId];
    });
  };

  const handleCreateTournament = async () => {
    if (!user || !isSupabaseConfigured) return;
    if (hostTitle.trim().length < 3) {
      showToast('Give your tournament a title (at least 3 letters).', 'info');
      return;
    }
    if (selectedCats.length !== 6) {
      showToast('Pick exactly 6 categories to host a Super Tournament.', 'info');
      return;
    }

    setCreating(true);
    try {
      const code = generateTournamentCode();
      const { data, error } = await supabase
        .from('super_tournaments')
        .insert({
          creator_id: user.id,
          code,
          title: hostTitle.trim(),
          rules: hostRules,
          categories: selectedCats,
          max_players: hostMaxPlayers,
          round_duration_sec: hostRoundSec,
          status: 'lobby',
        })
        .select('id')
        .single();

      if (error) throw error;
      const newId = String((data as { id: string }).id);
      await supabase.rpc('join_super_tournament', { p_tournament_id: newId });

      setActiveId(newId);
      setSearchParams({ id: newId });
      setHostTitle('');
      showToast(`Tournament created! Invite code: ${code}`, 'success');
      void loadTournamentList();
    } catch {
      showToast('Run the Super Tournament SQL migration in Supabase first.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinByCode = async () => {
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 4 || !isSupabaseConfigured) return;
    setJoiningByCode(true);
    try {
      const { data } = await supabase
        .from('super_tournaments')
        .select('id')
        .eq('code', clean)
        .maybeSingle();
      if (!data?.id) {
        showToast('No tournament found with that code.', 'error');
        return;
      }
      setActiveId(String(data.id));
      setSearchParams({ id: String(data.id) });
      setJoinCode('');
    } finally {
      setJoiningByCode(false);
    }
  };

  const handleJoinRoom = async () => {
    if (!room || !rulesChecked) {
      showToast('Tick the box to agree to the tournament rules first.', 'info');
      return;
    }
    setRoomBusy(true);
    try {
      const { error } = await supabase.rpc('join_super_tournament', { p_tournament_id: room.id });
      if (error) throw error;
      showToast('Joined the knockout bracket! 🔥', 'success');
      await loadActiveRoom(room.id);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      showToast(
        msg.includes('full')
          ? 'This tournament is full.'
          : msg.includes('started')
            ? 'This tournament has already started.'
            : 'Could not join right now.',
        'error'
      );
    } finally {
      setRoomBusy(false);
    }
  };

  const handleStartCountdown = async () => {
    if (!room || !isCreator) return;
    setRoomBusy(true);
    try {
      const { error } = await supabase.rpc('start_super_tournament', {
        p_tournament_id: room.id,
        p_countdown_sec: 15,
      });
      if (error) throw error;
      showToast('Live countdown started — get ready! ⏱️', 'success');
      await loadActiveRoom(room.id);
    } catch {
      showToast('Need at least 2 players in the lobby to start.', 'info');
    } finally {
      setRoomBusy(false);
    }
  };

  const countdownSecLeft =
    room?.status === 'countdown' && room.countdown_ends_at
      ? Math.max(0, Math.ceil((new Date(room.countdown_ends_at).getTime() - nowMs) / 1000))
      : 0;

  const roundSecLeft =
    room?.status === 'active' && room.round_ends_at
      ? Math.max(0, Math.ceil((new Date(room.round_ends_at).getTime() - nowMs) / 1000))
      : 0;

  const activeCategoryId =
    room && room.current_round >= 1 ? room.categories[room.current_round - 1] : null;
  const activeCategoryMeta = activeCategoryId ? getCategoryMeta(activeCategoryId) : null;

  const winnerPlayer =
    room?.winner_id ? players.find((p) => p.user_id === room.winner_id) ?? null : null;

  const shareText = room
    ? `🏆 Join my Super Tournament "${room.title}"! 6 categories, live countdown, knockout to the Finals. Code: ${room.code}`
    : '';

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col">
        {/* Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-3 backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              if (playingRoundNum !== null) {
                setPlayingRoundNum(null);
              } else if (activeId) {
                setActiveId(null);
                setRoom(null);
                setSearchParams({});
              } else {
                navigate('/challenges?tab=games');
              }
            }}
            aria-label="Go back"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>

          <h1 className="font-display text-sm sm:text-base font-bold truncate">
            {activeId && room ? room.title : 'Super Tournament 🏆'}
          </h1>

          <button
            type="button"
            onClick={() => {
              setActiveId(null);
              setRoom(null);
              setTab('vault');
              setSearchParams({ tab: 'vault' });
            }}
            className="inline-flex h-10 items-center gap-1 rounded-full bg-amber-500/15 px-3 text-xs font-extrabold text-[#F59E0B] cursor-pointer tabular-nums"
          >
            <Sparkles size={13} />
            <span>{(activeProgress?.tournament_points ?? 0).toLocaleString()}</span>
          </button>
        </header>

        <main className="flex flex-1 flex-col px-4 py-4 space-y-4">
          {/* ---------------- ACTIVE KNOCKOUT PLAY ---------------- */}
          {playingRoundNum !== null && room && activeCategoryMeta ? (
            roundLoading ? (
              <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
                <Loader2 size={28} className="mx-auto animate-spin text-[#EC4899]" />
                <p className="font-display text-base font-bold">
                  Loading Round {playingRoundNum}: {activeCategoryMeta.title}…
                </p>
                <p className="text-xs text-[#76768C]">
                  Everyone in this knockout round gets the exact same fair set.
                </p>
              </div>
            ) : currentQ ? (
              <div className="flex flex-1 flex-col space-y-3.5 pb-4">
                <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                  <span className="rounded-full bg-black/6 dark:bg-white/10 px-3 py-1">
                    R{playingRoundNum}/6 · Q{qIdx + 1}/{roundDeck.length}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-3 py-1 text-rose-500">
                    <Clock size={12} />
                    {Math.ceil(qTimeLeft)}s
                  </span>
                  <span className="text-[#F59E0B] font-extrabold">{roundScore} pts</span>
                </div>

                <div className="relative mx-auto w-full max-w-[320px] overflow-hidden rounded-[28px] bg-white shadow-xl border border-black/6 dark:border-white/10">
                  <div className="relative aspect-[4/5] w-full flex items-center justify-center bg-white">
                    {!qImageLoaded && (
                      <Loader2 size={24} className="animate-spin text-[#7C3AED]" />
                    )}
                    <img
                      key={currentQ.id}
                      src={currentQ.imageUrl}
                      alt="Tournament photo"
                      referrerPolicy="no-referrer"
                      onLoad={() => setQImageLoaded(true)}
                      className={`h-full w-full transition-opacity ${
                        activeCategoryMeta.imageKind === 'face'
                          ? 'object-cover object-top'
                          : activeCategoryMeta.imageKind === 'landmark' ||
                              activeCategoryMeta.imageKind === 'animal'
                            ? 'object-cover object-center'
                            : 'object-contain p-8'
                      } ${qImageLoaded ? 'opacity-100' : 'opacity-0'}`}
                    />

                    <AnimatePresence>
                      {qFeedback && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className={`absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 p-5 text-center text-white ${
                            qFeedback.correct ? 'bg-emerald-600/88' : 'bg-rose-600/88'
                          }`}
                        >
                          {qFeedback.correct ? <CheckCircle2 size={44} /> : <XCircle size={44} />}
                          <p className="font-display text-xl font-extrabold">{qFeedback.answer}</p>
                          <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-bold tabular-nums">
                            {qFeedback.pts > 0 ? `+${qFeedback.pts} pts` : '0 pts'}
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {currentQChoices.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      disabled={Boolean(qFeedback)}
                      onClick={() => handleSelectChoice(choice)}
                      className={`min-h-[48px] w-full rounded-2xl border px-4 text-left text-sm font-bold cursor-pointer transition-all ${
                        qFeedback && choice === currentQ.answer
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : qFeedback && qFeedback.choice === choice && !qFeedback.correct
                            ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                            : 'border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] hover:border-[#EC4899]/60'
                      }`}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </div>
            ) : null
          ) : activeId && room ? (
            /* ---------------- ACTIVE TOURNAMENT ROOM / BRACKET ---------------- */
            <div className="space-y-4 pb-6">
              {/* Status Hero */}
              <div
                className={`rounded-3xl p-5 text-white shadow-xl space-y-3 ${
                  room.status === 'finished'
                    ? 'super-profile-royal-gold'
                    : room.status === 'countdown'
                      ? 'super-profile-nebula-elite'
                      : 'bg-brand-gradient'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-black/25 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider">
                    {room.status === 'lobby'
                      ? 'Open Lobby'
                      : room.status === 'countdown'
                        ? 'Starting Together'
                        : room.status === 'active'
                          ? `Knockout Round ${room.current_round} / 6`
                          : 'Cup Finished 🏆'}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(room.code);
                      showToast(`Copied invite code: ${room.code}`, 'success');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 font-mono text-xs font-extrabold cursor-pointer"
                  >
                    <span>{room.code}</span>
                    <Copy size={12} />
                  </button>
                </div>

                {room.status === 'countdown' ? (
                  <div className="py-3 text-center space-y-1">
                    <p className="font-display text-6xl font-extrabold tabular-nums animate-pulse">
                      {countdownSecLeft}
                    </p>
                    <p className="text-xs font-semibold text-white/90">
                      Everyone starts Round 1 simultaneously!
                    </p>
                  </div>
                ) : room.status === 'finished' && winnerPlayer ? (
                  <div className="py-2 text-center space-y-2">
                    <Crown size={34} className="mx-auto text-amber-200" />
                    <p className="font-display text-2xl font-extrabold">
                      {winnerPlayer.display_name} Wins!
                    </p>
                    <p className="text-xs text-white/90 tabular-nums">
                      +500 pts &amp; 40 💎 Champion · +250 pts &amp; 20 💎 Finalist · +120 pts &amp; 10 💎 Semi-Final
                    </p>
                  </div>
                ) : room.status === 'active' && activeCategoryMeta ? (
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-white/80 font-semibold">Now Playing</p>
                      <p className="font-display text-xl font-extrabold">
                        {activeCategoryMeta.emoji} {activeCategoryMeta.title}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-black/25 px-3.5 py-2 text-center tabular-nums">
                      <p className="font-display text-2xl font-extrabold">{roundSecLeft}s</p>
                      <p className="text-[10px] uppercase tracking-wide text-white/80">left</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-display text-xl font-extrabold">{room.title}</p>
                      <p className="text-xs text-white/85">
                        {players.length} / {room.max_players} players joined
                      </p>
                    </div>
                    <Trophy size={30} className="text-amber-200" />
                  </div>
                )}

                {/* Action buttons inside hero */}
                {room.status === 'active' &&
                  myPlayer?.status === 'playing' &&
                  !myPlayer.current_round_submitted_at && (
                    <button
                      type="button"
                      onClick={() => void beginKnockoutRound()}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-white text-[#111118] font-display text-sm font-extrabold shadow-lg cursor-pointer active:scale-[0.98]"
                    >
                      <Swords size={17} />
                      <span>Play Round {room.current_round} Now</span>
                    </button>
                  )}

                {room.status === 'active' && myPlayer?.current_round_submitted_at && (
                  <div className="rounded-2xl bg-black/25 px-4 py-2.5 text-center text-xs font-bold">
                    ✅ Score submitted ({myPlayer.current_round_score} pts)! Waiting for opponents…
                  </div>
                )}

                {room.status === 'active' && myPlayer?.status === 'eliminated' && (
                  <div className="rounded-2xl bg-rose-950/60 px-4 py-2.5 text-center text-xs font-bold text-rose-100">
                    Knocked out in Round {myPlayer.eliminated_round}. Spectating live until Finals!
                  </div>
                )}
              </div>

              {/* 6 Chosen Categories Strip */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#76768C] dark:text-[#9898B0]">
                  6 Knockout Categories
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {room.categories.map((cid, idx) => {
                    const meta = getCategoryMeta(cid);
                    const roundNo = idx + 1;
                    const done = room.status === 'finished' || room.current_round > roundNo;
                    const active = room.status === 'active' && room.current_round === roundNo;
                    return (
                      <div
                        key={cid}
                        className={`rounded-2xl border p-2.5 text-center space-y-0.5 ${
                          active
                            ? 'border-[#EC4899] bg-[#EC4899]/12'
                            : done
                              ? 'border-emerald-500/40 bg-emerald-500/10'
                              : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
                        }`}
                      >
                        <p className="text-xl leading-none">{meta.emoji}</p>
                        <p className="text-[10.5px] font-bold truncate">{meta.shortTitle}</p>
                        <p className="text-[9.5px] text-[#76768C] font-semibold">R{roundNo}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Rules Gate if not yet joined */}
              {room.status === 'lobby' && !myPlayer && (
                <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <ShieldCheck size={17} className="text-[#EC4899]" />
                    <span>Tournament Rules</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#525266] dark:text-[#B4B4C7]">
                    {room.rules.map((rule, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-0.5 text-[#EC4899] font-bold">•</span>
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                  <label className="flex min-h-[44px] items-center gap-2.5 rounded-2xl bg-black/4 dark:bg-white/6 px-3 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rulesChecked}
                      onChange={(e) => setRulesChecked(e.target.checked)}
                      className="h-4 w-4 accent-[#EC4899]"
                    />
                    <span>I read &amp; agree to follow the rules</span>
                  </label>
                  <GradientButton onClick={handleJoinRoom} loading={roomBusy}>
                    Join Knockout Bracket
                  </GradientButton>
                </div>
              )}

              {/* Host Controls */}
              {room.status === 'lobby' && (
                <div className="grid grid-cols-2 gap-2">
                  <GradientButton variant="secondary" onClick={() => setShareOpen(true)}>
                    <span className="inline-flex items-center gap-1.5">
                      <Send size={14} />
                      <span>Invite Friends</span>
                    </span>
                  </GradientButton>
                  {isCreator && (
                    <GradientButton onClick={handleStartCountdown} loading={roomBusy}>
                      Start Countdown
                    </GradientButton>
                  )}
                </div>
              )}

              {/* Visual Knockout Bracket Tree */}
              {players.length > 0 && (
                <KnockoutBracketView
                  status={room.status}
                  currentRound={room.current_round}
                  players={players}
                />
              )}

              {/* Live Bracket / Players List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#76768C]">
                  <span className="inline-flex items-center gap-1">
                    <Users size={13} />
                    Live Standings ({players.length})
                  </span>
                  <span>
                    {players.filter((p) => p.status === 'playing' || p.status === 'joined').length}{' '}
                    alive
                  </span>
                </div>
                <div className="space-y-2">
                  {players.map((p) => (
                    <div
                      key={p.user_id}
                      className={`flex items-center gap-3 rounded-2xl border p-3 ${
                        p.status === 'winner'
                          ? 'border-amber-400 bg-amber-400/12'
                          : p.status === 'eliminated'
                            ? 'border-black/6 dark:border-white/6 bg-black/[0.02] dark:bg-white/[0.02] opacity-60'
                            : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
                      }`}
                    >
                      <Avatar src={p.avatar_url} name={p.display_name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1 truncate text-sm font-bold">
                          <span className="truncate">{p.display_name}</span>
                          {p.status === 'winner' && (
                            <Crown size={14} className="text-amber-400 shrink-0" />
                          )}
                        </p>
                        <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                          {p.status === 'winner'
                            ? '🏆 Champion'
                            : p.status === 'eliminated'
                              ? `Knocked out · R${p.eliminated_round ?? '?'}`
                              : p.current_round_submitted_at
                                ? `Submitted R${room.current_round}`
                                : room.status === 'active'
                                  ? 'Playing now…'
                                  : 'Ready in lobby'}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-display text-sm font-extrabold text-[#F59E0B]">
                          {room.status === 'active' ? p.current_round_score : p.total_points}
                        </p>
                        <p className="text-[10px] text-[#76768C]">
                          {room.status === 'active' ? 'round' : 'pts'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* ---------------- MAIN HUB TABS ---------------- */
            <div className="space-y-4">
              {/* Top Mode Tabs */}
              <div className="grid grid-cols-3 gap-1 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-1">
                {(
                  [
                    { id: 'arena', label: 'Live Cups', emoji: '⚔️' },
                    { id: 'host', label: 'Host Cup', emoji: '➕' },
                    { id: 'vault', label: 'Super Vault', emoji: '✨' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setSearchParams(item.id === 'arena' ? {} : { tab: item.id });
                    }}
                    className={`min-h-[42px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      tab === item.id
                        ? 'bg-brand-gradient text-white shadow-sm'
                        : 'text-[#525266] dark:text-[#9898B0]'
                    }`}
                  >
                    {item.emoji} {item.label}
                  </button>
                ))}
              </div>

              {tab === 'arena' && (
                <div className="space-y-4 pb-6">
                  {/* Hero */}
                  <div className="rounded-3xl super-profile-mythic p-5 space-y-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      <Flame size={11} /> Live Knockout Arena
                    </span>
                    <h2 className="font-display text-2xl font-extrabold">
                      Play 6 Categories. Knock Out Until Finals.
                    </h2>
                    <p className="text-xs text-white/85 leading-relaxed">
                      Everyone starts together on a live countdown. Survive each elimination round to
                      win up to 40 💎 Gems, permanent Super Points, and exclusive Super Profiles &amp; Chat Themes!
                    </p>
                  </div>

                  {/* Join by Code */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      maxLength={6}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="Enter 6-char invite code…"
                      className="min-h-[46px] flex-1 rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3.5 font-mono text-sm font-bold tracking-widest uppercase focus:border-[#EC4899] focus:outline-none"
                    />
                    <GradientButton
                      fullWidth={false}
                      loading={joiningByCode}
                      onClick={() => void handleJoinByCode()}
                    >
                      Join
                    </GradientButton>
                  </div>

                  {schemaMissing && (
                    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-200">
                      Run the new Super Tournament SQL migration in Supabase to activate live rooms,
                      knockouts, and permanent Super Perks.
                    </div>
                  )}

                  {loadingList ? (
                    <div className="flex justify-center py-8">
                      <Loader2 size={24} className="animate-spin text-[#EC4899]" />
                    </div>
                  ) : tournaments.length === 0 ? (
                    <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
                      <Trophy size={30} className="mx-auto text-[#F59E0B]" />
                      <p className="font-display text-base font-bold">No live cups yet</p>
                      <p className="text-xs text-[#76768C]">
                        Be the first to host a 6-category knockout tournament!
                      </p>
                      <GradientButton fullWidth={false} onClick={() => setTab('host')}>
                        Host Super Tournament
                      </GradientButton>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {tournaments.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setActiveId(t.id);
                            setSearchParams({ id: t.id });
                          }}
                          className="w-full rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 text-left space-y-2.5 hover:border-[#EC4899]/50 transition-all cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-display text-base font-bold truncate">{t.title}</p>
                              <p className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                                Code: <span className="font-mono font-bold">{t.code}</span> ·{' '}
                                {playerCounts[t.id] ?? 0}/{t.max_players} players
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                t.status === 'lobby'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                  : t.status === 'countdown'
                                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                                    : t.status === 'active'
                                      ? 'bg-rose-500/15 text-rose-500'
                                      : 'bg-black/8 dark:bg-white/10 text-[#76768C]'
                              }`}
                            >
                              {t.status}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {t.categories.slice(0, 6).map((cid) => {
                              const m = getCategoryMeta(cid);
                              return (
                                <span
                                  key={cid}
                                  className="rounded-full bg-black/5 dark:bg-white/8 px-2 py-0.5 text-[10px] font-semibold"
                                >
                                  {m.emoji} {m.shortTitle}
                                </span>
                              );
                            })}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'host' && (
                <div className="space-y-4 pb-6">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold">Tournament Name</label>
                    <input
                      type="text"
                      value={hostTitle}
                      onChange={(e) => setHostTitle(e.target.value)}
                      placeholder="e.g. Friday Night Legends Cup"
                      className="min-h-[46px] w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3.5 text-sm font-semibold focus:border-[#EC4899] focus:outline-none"
                    />
                  </div>

                  {/* Pick 6 Categories */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Choose 6 Categories</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                          selectedCats.length === 6
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : 'bg-[#EC4899]/15 text-[#EC4899]'
                        }`}
                      >
                        {selectedCats.length} / 6
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {GUESS_CATEGORIES.map((cat) => {
                        const picked = selectedCats.includes(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => toggleHostCategory(cat.id)}
                            className={`flex min-h-[46px] items-center gap-2 rounded-2xl border px-3 text-left text-xs font-bold transition-all cursor-pointer ${
                              picked
                                ? 'border-[#EC4899] bg-[#EC4899]/12 text-[#EC4899]'
                                : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
                            }`}
                          >
                            <span className="text-lg">{cat.emoji}</span>
                            <span className="min-w-0 flex-1 truncate">{cat.shortTitle}</span>
                            {picked && <Check size={14} className="shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bracket Size & Round Timer */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold">Max Players</label>
                      <select
                        value={hostMaxPlayers}
                        onChange={(e) => setHostMaxPlayers(Number(e.target.value))}
                        className="min-h-[44px] w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 text-sm font-bold"
                      >
                        {[4, 8, 16, 32, 64].map((n) => (
                          <option key={n} value={n}>
                            {n} Players
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold">Round Timer</label>
                      <select
                        value={hostRoundSec}
                        onChange={(e) => setHostRoundSec(Number(e.target.value))}
                        className="min-h-[44px] w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 text-sm font-bold"
                      >
                        <option value={90}>90 seconds</option>
                        <option value={120}>2 minutes</option>
                        <option value={180}>3 minutes</option>
                      </select>
                    </div>
                  </div>

                  {/* Editable Rules */}
                  <div className="space-y-2 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4">
                    <p className="text-xs font-bold">Tournament Rules</p>
                    <ul className="space-y-1.5 text-xs text-[#525266] dark:text-[#B4B4C7]">
                      {hostRules.map((r, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-[#EC4899] font-bold">•</span>
                          <span className="flex-1">{r}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={customRule}
                        onChange={(e) => setCustomRule(e.target.value)}
                        placeholder="Add custom rule…"
                        className="min-h-[40px] flex-1 rounded-xl border border-black/10 dark:border-white/12 bg-transparent px-3 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!customRule.trim()) return;
                          setHostRules((prev) => [...prev, customRule.trim()]);
                          setCustomRule('');
                        }}
                        className="flex h-[40px] w-[40px] items-center justify-center rounded-xl bg-[#EC4899]/15 text-[#EC4899] cursor-pointer"
                        aria-label="Add rule"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  </div>

                  <GradientButton loading={creating} onClick={() => void handleCreateTournament()}>
                    Launch Super Tournament 🏆
                  </GradientButton>
                </div>
              )}

              {tab === 'vault' && user && (
                <SuperVaultTab
                  userId={user.id}
                  progress={activeProgress}
                  onProgressUpdated={(next) => {
                    setLocalProgress(next);
                    setSuperProgressCache(next);
                  }}
                />
              )}
            </div>
          )}
        </main>
      </div>

      <AnimatePresence>
        {shareOpen && room && (
          <SendToFriendSheet
            title={`Invite to ${room.title}`}
            messageText={shareText}
            onClose={() => setShareOpen(false)}
          />
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
