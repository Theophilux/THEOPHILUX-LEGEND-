import confetti from 'canvas-confetti';
import { ArrowLeft, ArrowRight, CheckCircle2, Lightbulb, RotateCcw, Send, Trophy, XCircle } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GameLeaderboardModal } from '../../components/GameLeaderboardModal';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { useAuth } from '../../hooks/useAuth';
import { EMOJI_200_LIST, type EmojiPrompt } from '../../lib/emoji200';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { GameLeaderboardEntry } from '../../lib/types';

const ROUND_COUNT = 10;

function pickRandomRounds(all: EmojiPrompt[], count: number): EmojiPrompt[] {
  const copy = [...all];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

export function EmojiGuess() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paramGameId = searchParams.get('gameId') ?? '';
  const { user } = useAuth();

  const [gameId, setGameId] = useState(paramGameId);
  const [gameName, setGameName] = useState('Emoji Guess');
  const [allPrompts, setAllPrompts] = useState<EmojiPrompt[]>(EMOJI_200_LIST);
  const [rounds, setRounds] = useState<EmojiPrompt[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);

  const [guess, setGuess] = useState('');
  const [hintUsed, setHintUsed] = useState(false);
  const [roundResult, setRoundResult] = useState<'correct' | 'wrong' | null>(null);
  const [rawScore, setRawScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const [personalBest, setPersonalBest] = useState<number>(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [topPlayers, setTopPlayers] = useState<GameLeaderboardEntry[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const [topPlayersOpen, setTopPlayersOpen] = useState(false);

  const loadGame = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      let resolvedId = paramGameId;
      let resolvedName = 'Emoji Guess';

      if (isSupabaseConfigured) {
        const { data: gamesData } = await supabase.from('games').select('id, name');
        const matched = ((gamesData ?? []) as Array<{ id: string; name: string }>).find(
          (g) =>
            (resolvedId && String(g.id) === resolvedId) ||
            g.name.toLowerCase().includes('emoji')
        );
        if (matched) {
          resolvedId = String(matched.id);
          resolvedName = matched.name;
        }

        const { data: promptRows } = await supabase
          .from('game_prompts')
          .select('id, prompt, answer')
          .eq('kind', 'emoji');

        const dbList = (promptRows ?? []).map((r: any) => ({
          id: String(r.id),
          prompt: String(r.prompt),
          answer: String(r.answer),
        })) as EmojiPrompt[];

        if (dbList.length >= 10) {
          // Combine or use EMOJI_200_LIST + dbList without duplicates
          const combined = [...EMOJI_200_LIST, ...dbList];
          setAllPrompts(combined);
        }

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
      }

      setGameId(resolvedId);
      setGameName(resolvedName);
      setRounds(pickRandomRounds(allPrompts.length > 0 ? allPrompts : EMOJI_200_LIST, ROUND_COUNT));
      setRoundIdx(0);
      setRawScore(0);
      setGuess('');
      setHintUsed(false);
      setRoundResult(null);
      setFinished(false);
    } catch {
      setError('Could not load Emoji Guess right now.');
    } finally {
      setLoading(false);
    }
  }, [paramGameId, user, allPrompts]);

  useEffect(() => {
    loadGame();
  }, [loadGame]);

  const current = rounds[roundIdx] ?? null;
  const displayScore = Math.max(0, rawScore);

  const handleUseHint = () => {
    if (hintUsed || roundResult !== null || !current?.answer) return;
    setHintUsed(true);
    setRawScore((prev) => prev - 10);
  };

  const handleSubmitGuess = (e: FormEvent) => {
    e.preventDefault();
    if (!current || roundResult !== null) return;

    const cleanGuess = guess.trim().toLowerCase();
    const cleanAnswer = String(current.answer ?? '').trim().toLowerCase();
    const isRight = cleanGuess.length > 0 && cleanGuess === cleanAnswer;

    if (isRight) {
      setRawScore((prev) => prev + 20);
      setRoundResult('correct');
    } else {
      setRoundResult('wrong');
    }
  };

  const finishGame = async (finalScore: number) => {
    setFinished(true);
    const beatBest = finalScore > personalBest && finalScore > 0;
    const nextBest = Math.max(personalBest, finalScore);
    setPersonalBest(nextBest);
    setIsNewBest(beatBest);

    if (beatBest) {
      confetti({
        particleCount: 90,
        spread: 70,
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
  };

  const handleNextRound = () => {
    if (roundIdx + 1 >= rounds.length) {
      void finishGame(displayScore);
    } else {
      setRoundIdx((prev) => prev + 1);
      setGuess('');
      setHintUsed(false);
      setRoundResult(null);
    }
  };

  const handlePlayAgain = () => {
    setRounds(pickRandomRounds(allPrompts, ROUND_COUNT));
    setRoundIdx(0);
    setRawScore(0);
    setGuess('');
    setHintUsed(false);
    setRoundResult(null);
    setFinished(false);
    setIsNewBest(false);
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

        <main className="flex flex-1 flex-col px-5 py-6 space-y-5">
          {loading ? (
            <div className="space-y-4 animate-pulse pt-6">
              <div className="h-44 rounded-3xl bg-black/8 dark:bg-white/10" />
              <div className="h-12 rounded-2xl bg-black/8 dark:bg-white/10" />
            </div>
          ) : error ? (
            <div className="my-auto rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={loadGame}>
                Try again
              </GradientButton>
            </div>
          ) : rounds.length === 0 ? (
            <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center">
              <p className="font-display text-base font-bold">No emoji prompts yet</p>
            </div>
          ) : finished ? (
            <div className="space-y-5">
              <div className="rounded-3xl border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-6 text-center space-y-3">
                <p className="text-xs font-bold uppercase tracking-widest text-[#EC4899]">
                  {isNewBest ? 'New Personal Best 🎉' : 'Round Complete'}
                </p>
                <p className="font-display text-5xl font-extrabold tabular-nums">{displayScore}</p>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                  Personal best: {personalBest} pts
                </p>

                <div className="grid grid-cols-2 gap-2.5 pt-3">
                  <GradientButton variant="secondary" onClick={handlePlayAgain}>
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
          ) : current ? (
            <div className="flex flex-1 flex-col justify-between space-y-5">
              <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                <span className="text-[#76768C] dark:text-[#9898B0]">
                  Round {roundIdx + 1} / {rounds.length} (200+ Unique Puzzles)
                </span>
                <span className="text-[#F59E0B] font-bold">Score: {displayScore}</span>
              </div>

              <div className="rounded-3xl border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-8 text-center space-y-4">
                <p className="text-6xl leading-tight select-none" aria-label="Emoji clue">
                  {current.prompt}
                </p>

                {hintUsed && current.answer && (
                  <p className="text-xs font-semibold text-[#F59E0B]">
                    Hint: Starts with &ldquo;{current.answer.trim().charAt(0).toUpperCase()}&rdquo;
                  </p>
                )}
              </div>

              {roundResult === null ? (
                <form onSubmit={handleSubmitGuess} className="space-y-3">
                  <input
                    type="text"
                    value={guess}
                    onChange={(e) => setGuess(e.target.value)}
                    placeholder="Type your guess..."
                    autoFocus
                    className="w-full min-h-[48px] rounded-2xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#15151F] px-4 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none"
                  />

                  <div className="flex gap-2.5">
                    <GradientButton
                      variant="secondary"
                      disabled={hintUsed}
                      onClick={handleUseHint}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Lightbulb size={15} className="text-[#F59E0B]" />
                        <span>{hintUsed ? 'Hint used' : 'Hint (-10)'}</span>
                      </span>
                    </GradientButton>
                    <GradientButton type="submit" disabled={!guess.trim()}>
                      Submit
                    </GradientButton>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <div
                    className={`rounded-2xl border p-4 flex items-center gap-3 ${
                      roundResult === 'correct'
                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-500'
                        : 'border-rose-500/40 bg-rose-500/12 text-rose-500'
                    }`}
                  >
                    {roundResult === 'correct' ? (
                      <CheckCircle2 size={22} className="shrink-0" />
                    ) : (
                      <XCircle size={22} className="shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold">
                        {roundResult === 'correct' ? 'Umeweza! +20 pts 🔥' : 'Close! Not quite'}
                      </p>
                      <p className="text-xs text-[#111118] dark:text-[#F5F5FA]">
                        Answer: <strong>{current.answer}</strong>
                      </p>
                    </div>
                  </div>

                  <GradientButton onClick={handleNextRound}>
                    <span className="inline-flex items-center gap-1.5">
                      <span>{roundIdx + 1 >= rounds.length ? 'See results' : 'Next'}</span>
                      <ArrowRight size={16} />
                    </span>
                  </GradientButton>
                </div>
              )}
            </div>
          ) : null}
        </main>
      </div>

      <AnimatePresence>
        {sendOpen && (
          <SendToFriendSheet
            title="Share your score"
            messageText={`I just scored ${displayScore} pts on ${gameName}! Try beat my score 👀🔥`}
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
