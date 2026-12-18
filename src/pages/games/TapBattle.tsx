import confetti from 'canvas-confetti';
import { ArrowLeft, Hand, RotateCcw, Send, Timer, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GameLeaderboardModal } from '../../components/GameLeaderboardModal';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { useAuth } from '../../hooks/useAuth';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { GameLeaderboardEntry } from '../../lib/types';

type BattlePhase = 'ready' | 'countdown' | 'playing' | 'finished';
const BATTLE_SECONDS = 10;
const MAX_TAPS = 10000;

export function TapBattle() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paramGameId = searchParams.get('gameId') ?? '';
  const { user } = useAuth();

  const [gameId, setGameId] = useState(paramGameId);
  const [gameName, setGameName] = useState('Tap Battle');
  const [phase, setPhase] = useState<BattlePhase>('ready');
  const [countdown, setCountdown] = useState(3);
  const [timeLeft, setTimeLeft] = useState(BATTLE_SECONDS);
  const [taps, setTaps] = useState(0);

  const tapsRef = useRef(0);
  const [personalBest, setPersonalBest] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [topPlayers, setTopPlayers] = useState<GameLeaderboardEntry[]>([]);

  const [sendOpen, setSendOpen] = useState(false);
  const [topPlayersOpen, setTopPlayersOpen] = useState(false);

  const loadMetadata = useCallback(async () => {
    if (!user || !isSupabaseConfigured) return;

    let resolvedId = paramGameId;
    let resolvedName = 'Tap Battle';
    const { data: gamesData } = await supabase.from('games').select('id, name');
    const matched = ((gamesData ?? []) as Array<{ id: string; name: string }>).find(
      (g) =>
        (resolvedId && String(g.id) === resolvedId) ||
        g.name.toLowerCase().includes('tap')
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
  }, [paramGameId, user]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  const finishBattle = useCallback(
    async (finalTaps: number) => {
      const finalScore = Math.min(MAX_TAPS, Math.max(0, finalTaps));
      setPhase('finished');

      const beatBest = finalScore > personalBest && finalScore > 0;
      setPersonalBest(Math.max(personalBest, finalScore));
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
          score: finalScore,
        });

        const { data: lbData } = await supabase.rpc('game_leaderboard', { gid: gameId });
        setTopPlayers((lbData ?? []) as GameLeaderboardEntry[]);
      }
    },
    [gameId, personalBest, user]
  );

  // 3-2-1 countdown effect
  useEffect(() => {
    if (phase !== 'countdown') return;

    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setTimeLeft(BATTLE_SECONDS);
          setPhase('playing');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase]);

  // 10-second battle timer effect
  useEffect(() => {
    if (phase !== 'playing') return;

    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void finishBattle(tapsRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [finishBattle, phase]);

  const handleStart = () => {
    tapsRef.current = 0;
    setTaps(0);
    setCountdown(3);
    setTimeLeft(BATTLE_SECONDS);
    setIsNewBest(false);
    setPhase('countdown');
  };

  const handleTap = () => {
    if (phase !== 'playing') return;
    const next = Math.min(MAX_TAPS, tapsRef.current + 1);
    tapsRef.current = next;
    setTaps(next);
  };

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col">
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

        <main className="flex flex-1 flex-col justify-between px-5 py-6">
          {phase === 'ready' && (
            <div className="my-auto rounded-3xl border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-7 text-center space-y-5">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow">
                <Hand size={34} />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-bold">10-Second Tap Sprint ⚡</h2>
                <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
                  Get ready! After a 3-2-1 countdown, tap as fast as you can for 10 seconds.
                </p>
                {personalBest > 0 && (
                  <p className="pt-1 text-xs font-bold text-[#F59E0B] tabular-nums">
                    Your personal best: {personalBest} taps
                  </p>
                )}
              </div>
              <GradientButton onClick={handleStart}>Start Battle</GradientButton>
            </div>
          )}

          {phase === 'countdown' && (
            <div className="my-auto text-center space-y-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#EC4899]">
                Get ready...
              </p>
              <motion.p
                key={countdown}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="font-display text-8xl font-extrabold text-brand-gradient tabular-nums"
              >
                {countdown}
              </motion.p>
            </div>
          )}

          {phase === 'playing' && (
            <div className="flex flex-1 flex-col items-center justify-between py-4">
              <div className="flex w-full items-center justify-between rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-5 py-3">
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#EC4899] tabular-nums">
                  <Timer size={18} />
                  <span>{timeLeft}s</span>
                </div>
                <div className="text-right">
                  <p className="font-display text-2xl font-extrabold tabular-nums">{taps}</p>
                  <p className="text-[11px] text-[#76768C]">taps</p>
                </div>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={handleTap}
                className="my-auto flex h-56 w-56 flex-col items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow select-none touch-manipulation cursor-pointer ring-8 ring-[#EC4899]/20"
              >
                <Hand size={44} />
                <span className="mt-2 font-display text-2xl font-extrabold tracking-wide">
                  TAP!
                </span>
              </motion.button>

              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                Go faster! Every tap counts 🔥
              </p>
            </div>
          )}

          {phase === 'finished' && (
            <div className="space-y-5">
              <div className="rounded-3xl border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-6 text-center space-y-3">
                <p className="text-xs font-bold uppercase tracking-widest text-[#EC4899]">
                  {isNewBest ? 'New Personal Best 🎉' : 'Time Up!'}
                </p>
                <p className="font-display text-5xl font-extrabold tabular-nums">{taps}</p>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                  Personal best: {personalBest} taps
                </p>

                <div className="grid grid-cols-2 gap-2.5 pt-3">
                  <GradientButton variant="secondary" onClick={handleStart}>
                    <span className="inline-flex items-center gap-1.5">
                      <RotateCcw size={15} />
                      <span>Play again</span>
                    </span>
                  </GradientButton>
                  <GradientButton onClick={() => setSendOpen(true)}>
                    <span className="inline-flex items-center gap-1.5">
                      <Send size={15} />
                      <span>Share score</span>
                    </span>
                  </GradientButton>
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
          )}
        </main>
      </div>

      <AnimatePresence>
        {sendOpen && (
          <SendToFriendSheet
            title="Share your Tap Battle score"
            messageText={`I hit ${taps} taps in 10 seconds on ${gameName}! Think your thumbs are faster? ⚡🔥`}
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
