import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  EyeOff,
  Flame,
  Loader2,
  Plus,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { LogoMaskOverlay } from '../../components/games/LogoMaskOverlay';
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
  moderator_id: string | null;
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

interface SearchableMember {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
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

function getSupabaseErrorMessage(err: unknown): string {
  if (!err) return '';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  if (typeof err === 'object') {
    const obj = err as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const parts = [obj.message, obj.details, obj.hint].filter(
      (v): v is string => typeof v === 'string' && v.trim().length > 0
    );
    if (parts.length > 0) return parts.join(' — ');
    if (typeof obj.code === 'string' && obj.code.trim()) return obj.code;
  }
  return '';
}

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
  const [forfeitConfirmOpen, setForfeitConfirmOpen] = useState(false);
  const [forfeiting, setForfeiting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [addPlayersOpen, setAddPlayersOpen] = useState(false);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberResults, setMemberResults] = useState<SearchableMember[]>([]);
  const [memberLoading, setMemberLoading] = useState(false);
  const [modBusyId, setModBusyId] = useState<string | null>(null);
  const roundStartedAtRef = useRef<number>(0);
  const celebratedRef = useRef<string | null>(null);
  const autoLaunchedKeyRef = useRef<string>('');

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
    moderator_id: r.moderator_id ? String(r.moderator_id) : null,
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

      if (!tData) {
        setRoom(null);
        setActiveId(null);
        setSearchParams({});
        showToast('This tournament was deleted.', 'info');
        void loadTournamentList();
        return;
      }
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

    // Lightweight polling fallback so devices never stall on missed Realtime packets
    const pollId = window.setInterval(() => {
      void loadActiveRoom(activeId);
    }, 5000);

    return () => {
      window.clearInterval(pollId);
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
  const isModerator = Boolean(room && user && room.moderator_id && room.moderator_id === user.id);
  const canManageRoom = isCreator || isModerator || isFounder;
  const canAssignMod = isCreator || isFounder;
  const moderatorPlayer = useMemo(
    () =>
      room?.moderator_id ? players.find((p) => p.user_id === room.moderator_id) ?? null : null,
    [players, room?.moderator_id]
  );
  const lobbyReadyCount = useMemo(
    () => players.filter((p) => p.status === 'joined' || p.status === 'playing').length,
    [players]
  );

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
      autoLaunchedKeyRef.current = '';
      setPlayingRoundNum(null);
    } finally {
      setRoundLoading(false);
    }
  }, [myPlayer, room, showToast]);

  // Keep players smoothly inside the match: automatically launch each active round
  useEffect(() => {
    if (!room || room.status !== 'active' || !myPlayer) return;
    if (myPlayer.status !== 'playing' || myPlayer.current_round_submitted_at) return;
    if (playingRoundNum !== null) return;

    const launchKey = `${room.id}:r${room.current_round}`;
    if (autoLaunchedKeyRef.current === launchKey) return;
    autoLaunchedKeyRef.current = launchKey;
    void beginKnockoutRound();
  }, [beginKnockoutRound, myPlayer, playingRoundNum, room]);

  // Reset playing state automatically if player gets eliminated server-side
  useEffect(() => {
    if (myPlayer?.status === 'eliminated' && playingRoundNum !== null) {
      setPlayingRoundNum(null);
      showToast(
        `Eliminated in Round ${myPlayer.eliminated_round ?? room?.current_round ?? '?'} — staying live to watch the Finals!`,
        'info'
      );
    }
  }, [myPlayer?.eliminated_round, myPlayer?.status, playingRoundNum, room?.current_round, showToast]);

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
    if (!currentQ || !room) return [];
    const pool = roundPool.length >= 4 ? roundPool : roundDeck;
    return buildEasyChoices(currentQ, pool, {
      seed: `${room.round_seed}-r${room.current_round}-q${qIdx}-${currentQ.id}`,
    });
  }, [currentQ, qIdx, room, roundDeck, roundPool]);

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
      const msg = getSupabaseErrorMessage(e);
      const lower = msg.toLowerCase();
      showToast(
        lower.includes('full')
          ? 'This tournament is full.'
          : lower.includes('started')
            ? 'This tournament has already started.'
            : msg || 'Could not join right now.',
        'error'
      );
    } finally {
      setRoomBusy(false);
    }
  };

  const handleStartCountdown = async () => {
    if (!room || !canManageRoom) return;
    if (lobbyReadyCount < 2) {
      showToast(`Need at least 2 players in the lobby to start (${lobbyReadyCount}/2 ready).`, 'info');
      return;
    }
    setRoomBusy(true);
    try {
      const { error } = await supabase.rpc('start_super_tournament', {
        p_tournament_id: room.id,
        p_countdown_sec: 12,
      });
      if (error) throw error;
      showToast('Live countdown started — get ready! ⏱️', 'success');
      await loadActiveRoom(room.id);
    } catch (e) {
      const msg = getSupabaseErrorMessage(e);
      const lower = msg.toLowerCase();
      if (lower.includes('need_at_least_2_players')) {
        showToast('Need at least 2 players in the lobby to start.', 'info');
      } else if (lower.includes('not_authorized') || lower.includes('not_creator')) {
        showToast('Only the tournament owner or appointed Co-Host can start.', 'error');
      } else if (lower.includes('invalid_status')) {
        showToast('This tournament is no longer in the lobby.', 'info');
      } else if (lower.includes('gen_random_bytes')) {
        showToast('Database update needed: run the latest start_super_tournament SQL patch.', 'error');
      } else if (lower.includes('could not find the function') || lower.includes('does not exist')) {
        showToast('Database update needed: run the latest Super Tournament SQL patch.', 'error');
      } else {
        showToast(msg || 'Could not start the countdown right now.', 'error');
      }
    } finally {
      setRoomBusy(false);
    }
  };

  const handleToggleModerator = async (targetUserId: string) => {
    if (!room || !canAssignMod) return;
    const removing = room.moderator_id === targetUserId;
    setModBusyId(targetUserId);
    try {
      const { error } = await supabase.rpc('set_super_tournament_moderator', {
        p_tournament_id: room.id,
        p_moderator_id: removing ? null : targetUserId,
      });
      if (error) throw error;
      showToast(
        removing
          ? 'Co-Host removed.'
          : 'Co-Host assigned! You + 1 Co-Host can now start & manage.',
        'success'
      );
      await loadActiveRoom(room.id);
    } catch (e) {
      const msg = getSupabaseErrorMessage(e);
      showToast(
        msg.toLowerCase().includes('only_owner')
          ? 'Only the tournament owner can change the Co-Host.'
          : msg || 'Run the latest Super Tournament SQL migration first.',
        'error'
      );
    } finally {
      setModBusyId(null);
    }
  };

  const handleRemovePlayer = async (targetUserId: string, name: string) => {
    if (!room || !canManageRoom) return;
    setModBusyId(targetUserId);
    try {
      const { error } = await supabase.rpc('remove_player_from_super_tournament', {
        p_tournament_id: room.id,
        p_target_user_id: targetUserId,
      });
      if (error) throw error;
      showToast(
        room.status === 'lobby' ? `${name} removed from lobby.` : `${name} eliminated.`,
        'info'
      );
      await loadActiveRoom(room.id);
    } catch (e) {
      const msg = getSupabaseErrorMessage(e);
      showToast(msg || 'Could not remove player right now.', 'error');
    } finally {
      setModBusyId(null);
    }
  };

  const handleConfirmDeleteTournament = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase.rpc('delete_super_tournament', {
        p_tournament_id: deleteTarget.id,
      });
      if (error) throw error;
      const wasActive = activeId === deleteTarget.id;
      showToast(`Deleted "${deleteTarget.title}".`, 'success');
      setDeleteTarget(null);
      if (wasActive) {
        setActiveId(null);
        setRoom(null);
        setPlayingRoundNum(null);
        autoLaunchedKeyRef.current = '';
        setSearchParams({});
      }
      await loadTournamentList();
    } catch (e) {
      const msg = getSupabaseErrorMessage(e);
      showToast(msg || 'Could not delete tournament right now.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const loadMemberDirectory = useCallback(async (q: string) => {
    if (!isSupabaseConfigured) return;
    setMemberLoading(true);
    try {
      let query = supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .order('display_name', { ascending: true })
        .limit(25);

      const clean = q.trim().replace(/[%_,]/g, '');
      if (clean) {
        query = query.or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`);
      }

      const { data } = await query;
      setMemberResults(
        ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
          id: String(row.id),
          username: String(row.username ?? 'player'),
          display_name: String(row.display_name ?? row.username ?? 'Player'),
          avatar_url: row.avatar_url ? String(row.avatar_url) : null,
        }))
      );
    } finally {
      setMemberLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!addPlayersOpen) return;
    const t = window.setTimeout(() => void loadMemberDirectory(memberQuery), 180);
    return () => window.clearTimeout(t);
  }, [addPlayersOpen, loadMemberDirectory, memberQuery]);

  const handleAddMemberToLobby = async (member: SearchableMember) => {
    if (!room || !canManageRoom) return;
    setModBusyId(member.id);
    try {
      const { error } = await supabase.rpc('add_player_to_super_tournament', {
        p_tournament_id: room.id,
        p_target_user_id: member.id,
      });
      if (error) throw error;
      showToast(`Added ${member.display_name} to the tournament!`, 'success');
      await loadActiveRoom(room.id);
    } catch (e) {
      const msg = getSupabaseErrorMessage(e);
      const lower = msg.toLowerCase();
      showToast(
        lower.includes('full')
          ? 'Tournament is full.'
          : lower.includes('started')
            ? 'Tournament already started.'
            : msg || 'Could not add player right now.',
        'error'
      );
    } finally {
      setModBusyId(null);
    }
  };

  const handleConfirmForfeit = async () => {
    if (!room) return;
    setForfeiting(true);
    try {
      const { error } = await supabase.rpc('forfeit_super_tournament_player', {
        p_tournament_id: room.id,
      });
      if (error) throw error;
      setForfeitConfirmOpen(false);
      setPlayingRoundNum(null);
      showToast('You left the match and were automatically eliminated.', 'info');
      await loadActiveRoom(room.id);
    } catch (e) {
      const msg = getSupabaseErrorMessage(e);
      showToast(msg || 'Could not leave the round right now.', 'error');
    } finally {
      setForfeiting(false);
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
              if (playingRoundNum !== null && room && room.status === 'active') {
                setForfeitConfirmOpen(true);
              } else if (activeId) {
                setActiveId(null);
                setRoom(null);
                autoLaunchedKeyRef.current = '';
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

                {(() => {
                  const activeMaskMode =
                    !qFeedback && currentQ
                      ? currentQ.maskMode ?? activeCategoryMeta.defaultMask ?? 'none'
                      : 'none';
                  return (
                    <div className="relative mx-auto w-full max-w-[320px] overflow-hidden rounded-[28px] bg-white shadow-xl border border-black/6 dark:border-white/10">
                      <div className="relative aspect-[4/5] w-full flex items-center justify-center bg-white overflow-hidden">
                        {!qImageLoaded && (
                          <Loader2 size={24} className="animate-spin text-[#7C3AED]" />
                        )}
                        <img
                          key={currentQ.id}
                          src={currentQ.imageUrl}
                          alt="Tournament photo"
                          referrerPolicy="no-referrer"
                          onLoad={() => setQImageLoaded(true)}
                          className={`h-full w-full transition-all duration-300 ${
                            activeCategoryMeta.imageKind === 'face'
                              ? 'object-cover object-top'
                              : activeCategoryMeta.imageKind === 'landmark' ||
                                  activeCategoryMeta.imageKind === 'animal'
                                ? 'object-cover object-center'
                                : 'object-contain p-8'
                          } ${activeMaskMode === 'zoom-center' ? 'scale-[1.45]' : ''} ${
                            qImageLoaded ? 'opacity-100' : 'opacity-0'
                          }`}
                        />

                        {/* Opaque logo/crest text masker so club & brand names never leak */}
                        {qImageLoaded && activeMaskMode !== 'none' && (
                          <LogoMaskOverlay mode={activeMaskMode} revealed={Boolean(qFeedback)} />
                        )}

                        {!qFeedback && activeMaskMode !== 'none' && (
                          <span className="absolute left-3 top-3 z-20 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md">
                            <EyeOff size={11} />
                            <span>Name hidden</span>
                          </span>
                        )}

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
                  );
                })()}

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

              {/* Host & Co-Host (Mini-Admin) Controls */}
              {(room.status === 'lobby' || canManageRoom) && (
                <div className="space-y-2.5">
                  {room.status === 'lobby' && (
                    <div className="grid grid-cols-2 gap-2">
                      <GradientButton variant="secondary" onClick={() => setShareOpen(true)}>
                        <span className="inline-flex items-center gap-1.5">
                          <Send size={14} />
                          <span>Invite Friends</span>
                        </span>
                      </GradientButton>
                      {canManageRoom && (
                        <GradientButton
                          variant="secondary"
                          onClick={() => {
                            setMemberQuery('');
                            setAddPlayersOpen(true);
                          }}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <UserPlus size={14} />
                            <span>Add Players</span>
                          </span>
                        </GradientButton>
                      )}
                    </div>
                  )}

                  {room.status === 'lobby' && canManageRoom && (
                    <GradientButton
                      onClick={handleStartCountdown}
                      loading={roomBusy}
                      disabled={lobbyReadyCount < 2}
                    >
                      {lobbyReadyCount >= 2
                        ? `Start Countdown (${lobbyReadyCount} Ready)`
                        : `Need 2+ Players (${lobbyReadyCount}/2 in lobby)`}
                    </GradientButton>
                  )}

                  {canManageRoom && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 py-2.5">
                      <div className="min-w-0 text-[11px] text-[#76768C] dark:text-[#9898B0]">
                        <p className="font-bold text-[#111118] dark:text-white flex items-center gap-1">
                          <Shield size={12} className="text-[#EC4899]" />
                          <span>
                            {moderatorPlayer
                              ? `Co-Host: ${moderatorPlayer.display_name}`
                              : 'Owner + 1 Co-Host can start & manage'}
                          </span>
                        </p>
                        <p className="truncate">
                          {canAssignMod
                            ? 'Tap Co-Host on any player below to share control (max 2).'
                            : 'You are the appointed Co-Host (Mini-Admin).'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: room.id, title: room.title })}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-500 cursor-pointer hover:bg-rose-500/20"
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>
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
                  {players.map((p) => {
                    const isRowOwner = p.user_id === room.creator_id;
                    const isRowMod = Boolean(room.moderator_id && p.user_id === room.moderator_id);
                    const rowBusy = modBusyId === p.user_id;
                    return (
                      <div
                        key={p.user_id}
                        className={`flex items-center gap-2.5 rounded-2xl border p-3 ${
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
                            {isRowOwner && (
                              <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-600 dark:text-amber-300">
                                Owner
                              </span>
                            )}
                            {isRowMod && (
                              <span className="shrink-0 rounded-full bg-[#EC4899]/15 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#EC4899]">
                                Co-Host
                              </span>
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

                        <div className="flex items-center gap-1.5 shrink-0">
                          {canAssignMod && !isRowOwner && (p.status === 'joined' || p.status === 'playing') && (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => void handleToggleModerator(p.user_id)}
                              title={isRowMod ? 'Remove Co-Host' : 'Make Co-Host (Mini-Admin)'}
                              className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2 text-[10px] font-bold cursor-pointer disabled:opacity-50 ${
                                isRowMod
                                  ? 'border-[#EC4899] bg-[#EC4899]/15 text-[#EC4899]'
                                  : 'border-black/10 dark:border-white/12 text-[#76768C] dark:text-[#9898B0] hover:border-[#EC4899]/50'
                              }`}
                            >
                              <Shield size={11} />
                              <span>{isRowMod ? 'Remove' : 'Co-Host'}</span>
                            </button>
                          )}

                          {canManageRoom && !isRowOwner && room.status === 'lobby' && (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() =>
                                void handleRemovePlayer(p.user_id, p.display_name || 'Player')
                              }
                              aria-label={`Remove ${p.display_name}`}
                              title="Remove from lobby"
                              className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-500 cursor-pointer disabled:opacity-50"
                            >
                              <UserMinus size={13} />
                            </button>
                          )}

                          <div className="min-w-[36px] text-right tabular-nums">
                            <p className="font-display text-sm font-extrabold text-[#F59E0B]">
                              {room.status === 'active' ? p.current_round_score : p.total_points}
                            </p>
                            <p className="text-[10px] text-[#76768C]">
                              {room.status === 'active' ? 'round' : 'pts'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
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
                      {tournaments.map((t) => {
                        const canDeleteCard = Boolean(
                          user &&
                            (user.id === t.creator_id ||
                              (t.moderator_id && user.id === t.moderator_id) ||
                              isFounder)
                        );
                        return (
                          <div
                            key={t.id}
                            className="w-full rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-2.5 hover:border-[#EC4899]/50 transition-all"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveId(t.id);
                                  setSearchParams({ id: t.id });
                                }}
                                className="min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <p className="font-display text-base font-bold truncate">
                                  {t.title}
                                </p>
                                <p className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                                  Code: <span className="font-mono font-bold">{t.code}</span> ·{' '}
                                  {playerCounts[t.id] ?? 0}/{t.max_players} players
                                </p>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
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
                                {canDeleteCard && (
                                  <button
                                    type="button"
                                    aria-label={`Delete ${t.title}`}
                                    onClick={() => setDeleteTarget({ id: t.id, title: t.title })}
                                    className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveId(t.id);
                                setSearchParams({ id: t.id });
                              }}
                              className="flex flex-wrap gap-1 w-full text-left cursor-pointer"
                            >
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
                            </button>
                          </div>
                        );
                      })}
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
                      <label className="text-xs font-bold">Max Players (2–48)</label>
                      <select
                        value={hostMaxPlayers}
                        onChange={(e) => setHostMaxPlayers(Number(e.target.value))}
                        className="min-h-[44px] w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 text-sm font-bold"
                      >
                        {[2, 4, 8, 12, 16, 24, 32, 48].map((n) => (
                          <option key={n} value={n}>
                            {n === 2 ? '2 Players (Duel)' : `${n} Players`}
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

      {/* In-app forfeit confirmation keeps players inside the match unless they truly quit */}
      <AnimatePresence>
        {forfeitConfirmOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-sm rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
            >
              <div className="space-y-1.5 text-center">
                <p className="font-display text-lg font-extrabold">Stay in the Tournament?</p>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0] leading-relaxed">
                  Leaving mid-round will automatically eliminate you from this knockout cup. You can
                  still watch the remaining rounds live!
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <GradientButton
                  variant="secondary"
                  disabled={forfeiting}
                  onClick={() => setForfeitConfirmOpen(false)}
                >
                  Keep Playing
                </GradientButton>
                <button
                  type="button"
                  disabled={forfeiting}
                  onClick={() => void handleConfirmForfeit()}
                  className="min-h-[44px] rounded-2xl bg-rose-600 px-3 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {forfeiting ? 'Eliminating…' : 'Forfeit & Watch'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Delete tournament confirmation modal */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-sm rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
            >
              <div className="space-y-1.5 text-center">
                <Trash2 size={28} className="mx-auto text-rose-500" />
                <p className="font-display text-lg font-extrabold">Delete Tournament?</p>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0] leading-relaxed">
                  “{deleteTarget.title}” and its lobby/bracket will be permanently deleted for all
                  players.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <GradientButton
                  variant="secondary"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </GradientButton>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDeleteTournament()}
                  className="min-h-[44px] rounded-2xl bg-rose-600 px-3 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {deleting ? 'Deleting…' : 'Delete Forever'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Players modal (Owner & Co-Host can add registered players directly into the lobby) */}
      <AnimatePresence>
        {addPlayersOpen && room && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              className="flex max-h-[82vh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-5 py-3.5">
                <div>
                  <p className="font-display text-base font-extrabold">Add Players</p>
                  <p className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    {players.length} / {room.max_players} in lobby
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddPlayersOpen(false)}
                  aria-label="Close"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="px-4 py-3">
                <div className="flex items-center gap-2 rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3">
                  <Search size={15} className="text-[#76768C]" />
                  <input
                    type="text"
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    placeholder="Search name or @username…"
                    className="min-h-[42px] flex-1 bg-transparent text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-4 pb-5 space-y-2">
                {memberLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 size={22} className="animate-spin text-[#EC4899]" />
                  </div>
                ) : memberResults.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#76768C]">No players found.</p>
                ) : (
                  memberResults.map((m) => {
                    const alreadyIn = players.some((p) => p.user_id === m.id);
                    const full = players.length >= room.max_players;
                    return (
                      <div
                        key={m.id}
                        className="flex items-center gap-3 rounded-2xl border border-black/8 dark:border-white/10 px-3 py-2.5"
                      >
                        <Avatar src={m.avatar_url} name={m.display_name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{m.display_name}</p>
                          <p className="truncate text-[11px] text-[#76768C]">@{m.username}</p>
                        </div>
                        {alreadyIn ? (
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-300">
                            Added
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={full || modBusyId === m.id}
                            onClick={() => void handleAddMemberToLobby(m)}
                            className="min-h-[34px] rounded-xl bg-brand-gradient px-3 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                          >
                            {modBusyId === m.id ? 'Adding…' : 'Add'}
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
