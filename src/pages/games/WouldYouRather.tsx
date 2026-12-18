import { ArrowLeft, ArrowRight, Check, Send, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GameLeaderboardModal } from '../../components/GameLeaderboardModal';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { WYR_200_LIST, type WyrItem } from '../../lib/wyr200';

const REACTIONS = [
  'Bold choice! 🔥',
  'Umeweza! 💯',
  'Respect the honesty 😂',
  'Nairobi approves ✨',
  'No cap, solid pick 👀',
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function WouldYouRather() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paramGameId = searchParams.get('gameId') ?? '';

  const [gameId, setGameId] = useState(paramGameId);
  const [gameName, setGameName] = useState('Would You Rather');
  const [prompts, setPrompts] = useState<WyrItem[]>(WYR_200_LIST);
  const [index, setIndex] = useState(0);
  const [selectedSide, setSelectedSide] = useState<0 | 1 | null>(null);
  const [reactionText, setReactionText] = useState<string>('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const [topPlayersOpen, setTopPlayersOpen] = useState(false);

  const loadPrompts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let resolvedId = paramGameId;
      let resolvedName = 'Would You Rather';

      if (isSupabaseConfigured) {
        const { data: gamesData } = await supabase.from('games').select('id, name');
        const matched = ((gamesData ?? []) as Array<{ id: string; name: string }>).find(
          (g) =>
            (resolvedId && String(g.id) === resolvedId) ||
            g.name.toLowerCase().includes('rather') ||
            g.name.toLowerCase().includes('wyr')
        );
        if (matched) {
          resolvedId = String(matched.id);
          resolvedName = matched.name;
        }

        const { data: dbData } = await supabase
          .from('game_prompts')
          .select('id, prompt, options')
          .eq('kind', 'wyr');

        const dbList = ((dbData ?? []) as any[])
          .filter((r) => Array.isArray(r.options) && r.options.length >= 2)
          .map((r) => ({
            id: String(r.id),
            prompt: String(r.prompt || 'Would you rather...'),
            options: [String(r.options[0]), String(r.options[1])] as [string, string],
          }));

        if (dbList.length > 0) {
          setPrompts(shuffleArray([...WYR_200_LIST, ...dbList]));
        } else {
          setPrompts(shuffleArray(WYR_200_LIST));
        }
      } else {
        setPrompts(shuffleArray(WYR_200_LIST));
      }

      setGameId(resolvedId);
      setGameName(resolvedName);
      setIndex(0);
      setSelectedSide(null);
    } catch {
      setError('Could not load Would You Rather cards right now.');
      setPrompts(shuffleArray(WYR_200_LIST));
    } finally {
      setLoading(false);
    }
  }, [paramGameId]);

  useEffect(() => {
    loadPrompts();
  }, [loadPrompts]);

  const current = prompts[index] ?? null;
  const optionA = current?.options?.[0] || 'Option A';
  const optionB = current?.options?.[1] || 'Option B';

  const handlePick = (side: 0 | 1) => {
    setSelectedSide(side);
    setReactionText(REACTIONS[Math.floor(Math.random() * REACTIONS.length)]);
  };

  const handleNext = () => {
    if (prompts.length === 0) return;
    setSelectedSide(null);
    setReactionText('');
    setIndex((prev) => (prev + 1 >= prompts.length ? 0 : prev + 1));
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
            aria-label="Top players"
            className="flex h-11 items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#F59E0B] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <Trophy size={15} />
            <span>Top players</span>
          </button>
        </header>

        <main className="flex flex-1 flex-col justify-between px-5 py-6 space-y-5">
          {loading ? (
            <div className="space-y-4 animate-pulse pt-4">
              <div className="h-36 rounded-3xl bg-black/8 dark:bg-white/10" />
              <div className="h-36 rounded-3xl bg-black/8 dark:bg-white/10" />
            </div>
          ) : error ? (
            <div className="my-auto rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={loadPrompts}>
                Try again
              </GradientButton>
            </div>
          ) : !current ? (
            <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center">
              <p className="font-display text-base font-bold">No questions loaded yet</p>
            </div>
          ) : (
            <>
              <div className="space-y-2 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-[#EC4899]">
                  {current.prompt || 'Would you rather...'}
                </p>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                  Card {index + 1} of {prompts.length} (200+ Unique Dilemmas)
                </p>
              </div>

              <div className="space-y-3 my-auto">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handlePick(0)}
                  className={`relative flex min-h-[126px] w-full flex-col items-center justify-center rounded-3xl p-5 text-center text-white shadow-lg transition-all cursor-pointer ${
                    selectedSide === 1 ? 'opacity-45 scale-[0.98]' : 'opacity-100'
                  } bg-gradient-to-br from-[#7C3AED] to-[#EC4899] ${
                    selectedSide === 0 ? 'ring-4 ring-white/70' : ''
                  }`}
                >
                  {selectedSide === 0 && (
                    <span className="absolute right-3.5 top-3.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#7C3AED]">
                      <Check size={16} />
                    </span>
                  )}
                  <span className="font-display text-lg font-bold leading-snug">{optionA}</span>
                </motion.button>

                <div className="flex items-center justify-center">
                  <span className="rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#F59E0B]">
                    OR
                  </span>
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handlePick(1)}
                  className={`relative flex min-h-[126px] w-full flex-col items-center justify-center rounded-3xl p-5 text-center text-white shadow-lg transition-all cursor-pointer ${
                    selectedSide === 0 ? 'opacity-45 scale-[0.98]' : 'opacity-100'
                  } bg-gradient-to-br from-[#EC4899] to-[#F59E0B] ${
                    selectedSide === 1 ? 'ring-4 ring-white/70' : ''
                  }`}
                >
                  {selectedSide === 1 && (
                    <span className="absolute right-3.5 top-3.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#EC4899]">
                      <Check size={16} />
                    </span>
                  )}
                  <span className="font-display text-lg font-bold leading-snug">{optionB}</span>
                </motion.button>
              </div>

              {selectedSide !== null && (
                <motion.p
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-center font-display text-sm font-bold text-[#F59E0B]"
                >
                  {reactionText}
                </motion.p>
              )}

              <div className="flex gap-2.5">
                <GradientButton variant="secondary" onClick={() => setSendOpen(true)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Send size={15} />
                    <span>Send to a friend</span>
                  </span>
                </GradientButton>
                <GradientButton onClick={handleNext}>
                  <span className="inline-flex items-center gap-1.5">
                    <span>Next</span>
                    <ArrowRight size={15} />
                  </span>
                </GradientButton>
              </div>
            </>
          )}
        </main>
      </div>

      <AnimatePresence>
        {sendOpen && current && (
          <SendToFriendSheet
            title="Ask a friend"
            messageText={`Would you rather: ${optionA} OR ${optionB}? 👀`}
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
