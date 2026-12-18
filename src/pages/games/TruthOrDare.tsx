import { ArrowLeft, RefreshCw, Send, SkipForward, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GameLeaderboardModal } from '../../components/GameLeaderboardModal';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { GamePromptItem } from '../../lib/types';

export function TruthOrDare() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paramGameId = searchParams.get('gameId') ?? '';

  const [gameId, setGameId] = useState(paramGameId);
  const [gameName, setGameName] = useState('Truth or Dare');
  const [truths, setTruths] = useState<GamePromptItem[]>([]);
  const [dares, setDares] = useState<GamePromptItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const usedTruthIdsRef = useRef<Set<string>>(new Set());
  const usedDareIdsRef = useRef<Set<string>>(new Set());

  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [currentKind, setCurrentKind] = useState<'truth' | 'dare' | null>(null);
  const [currentPrompt, setCurrentPrompt] = useState<GamePromptItem | null>(null);

  const [sendOpen, setSendOpen] = useState(false);
  const [topPlayersOpen, setTopPlayersOpen] = useState(false);

  const loadPrompts = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      let resolvedId = paramGameId;
      let resolvedName = 'Truth or Dare';

      const { data: gamesData } = await supabase.from('games').select('id, name');
      const matchedGame = ((gamesData ?? []) as Array<{ id: string; name: string }>).find(
        (g) =>
          (resolvedId && String(g.id) === resolvedId) ||
          g.name.toLowerCase().includes('truth')
      );
      if (matchedGame) {
        resolvedId = String(matchedGame.id);
        resolvedName = matchedGame.name;
      }
      setGameId(resolvedId);
      setGameName(resolvedName);

      let query = supabase
        .from('game_prompts')
        .select('id, game_id, kind, prompt, options, answer')
        .in('kind', ['truth', 'dare']);

      if (resolvedId) {
        query = query.eq('game_id', resolvedId);
      }

      const { data, error: pErr } = await query;
      if (pErr) throw pErr;

      const rows = (data ?? []) as GamePromptItem[];
      setTruths(rows.filter((r) => r.kind === 'truth'));
      setDares(rows.filter((r) => r.kind === 'dare'));
    } catch {
      setError('Could not load Truth or Dare prompts right now.');
    } finally {
      setLoading(false);
    }
  }, [paramGameId]);

  useEffect(() => {
    loadPrompts();
  }, [loadPrompts]);

  const pickPrompt = (kind: 'truth' | 'dare') => {
    const pool = kind === 'truth' ? truths : dares;
    if (pool.length === 0) return;

    const usedSet = kind === 'truth' ? usedTruthIdsRef.current : usedDareIdsRef.current;
    let available = pool.filter((p) => !usedSet.has(p.id));
    if (available.length === 0) {
      usedSet.clear();
      available = pool;
    }

    const chosen = available[Math.floor(Math.random() * available.length)];
    usedSet.add(chosen.id);

    setSpinning(true);
    setRotation((prev) => prev + 720 + Math.floor(Math.random() * 360));
    setCurrentKind(kind);

    window.setTimeout(() => {
      setCurrentPrompt(chosen);
      setSpinning(false);
    }, 420);
  };

  const handleBottleSpin = () => {
    if (spinning) return;
    const hasTruth = truths.length > 0;
    const hasDare = dares.length > 0;
    if (!hasTruth && !hasDare) return;
    const nextKind: 'truth' | 'dare' =
      hasTruth && hasDare ? (Math.random() < 0.5 ? 'truth' : 'dare') : hasTruth ? 'truth' : 'dare';
    pickPrompt(nextKind);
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

        <main className="flex flex-1 flex-col justify-between px-5 py-6 space-y-6">
          {loading ? (
            <div className="space-y-4 animate-pulse pt-4">
              <div className="mx-auto h-40 w-40 rounded-full bg-black/8 dark:bg-white/10" />
              <div className="h-44 rounded-3xl bg-black/8 dark:bg-white/10" />
            </div>
          ) : error ? (
            <div className="my-auto rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={loadPrompts}>
                Try again
              </GradientButton>
            </div>
          ) : truths.length === 0 && dares.length === 0 ? (
            <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-2">
              <p className="font-display text-base font-bold">No prompts found yet</p>
              <p className="text-xs text-[#76768C]">Check back soon for fresh Truth or Dare cards!</p>
            </div>
          ) : (
            <>
              {/* Animated Spinning Bottle Arena */}
              <div className="flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={handleBottleSpin}
                  aria-label="Spin bottle"
                  className="relative flex h-36 w-36 items-center justify-center rounded-full border-2 border-[#EC4899]/35 bg-gradient-to-br from-[#7C3AED]/15 via-[#EC4899]/10 to-[#F59E0B]/15 shadow-brand-glow cursor-pointer active:scale-95 transition-transform"
                >
                  <motion.div
                    animate={{ rotate: rotation }}
                    transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                    className="flex h-24 w-24 items-center justify-center"
                  >
                    <svg viewBox="0 0 64 64" className="h-20 w-20 drop-shadow-md" aria-hidden="true">
                      <defs>
                        <linearGradient id="bottleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#7C3AED" />
                          <stop offset="55%" stopColor="#EC4899" />
                          <stop offset="100%" stopColor="#F59E0B" />
                        </linearGradient>
                      </defs>
                      <rect x="27" y="4" width="10" height="8" rx="3" fill="#F59E0B" />
                      <path
                        d="M27 12h10l2 10c4 3 7 8 7 15v17a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6V37c0-7 3-12 7-15l2-10Z"
                        fill="url(#bottleGrad)"
                      />
                      <rect x="24" y="34" width="16" height="12" rx="3" fill="rgba(255,255,255,0.22)" />
                    </svg>
                  </motion.div>
                </button>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                  Tap the bottle or pick Truth / Dare below
                </p>
              </div>

              {/* Flipping Prompt Card */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentPrompt?.id ?? 'empty'}
                  initial={{ rotateY: 90, opacity: 0 }}
                  animate={{ rotateY: 0, opacity: 1 }}
                  exit={{ rotateY: -90, opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="rounded-3xl border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-6 text-center shadow-lg space-y-3 min-h-[180px] flex flex-col items-center justify-center"
                >
                  {currentPrompt ? (
                    <>
                      <span
                        className={`text-xs font-extrabold uppercase tracking-widest ${
                          currentKind === 'truth' ? 'text-[#7C3AED]' : 'text-[#EC4899]'
                        }`}
                      >
                        {currentKind === 'truth' ? 'Truth 🤫' : 'Dare 🔥'}
                      </span>
                      <p className="font-display text-lg font-bold leading-relaxed text-[#111118] dark:text-[#F5F5FA]">
                        {currentPrompt.prompt}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-[#76768C] dark:text-[#9898B0]">
                      Ready when you are! Choose <strong className="text-[#7C3AED]">Truth</strong> or{' '}
                      <strong className="text-[#EC4899]">Dare</strong>.
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Controls */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={spinning || truths.length === 0}
                    onClick={() => pickPrompt('truth')}
                    className="min-h-[52px] rounded-full bg-[#7C3AED] px-5 text-sm font-bold text-white shadow-lg shadow-[#7C3AED]/30 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                  >
                    Truth 🤫
                  </button>
                  <button
                    type="button"
                    disabled={spinning || dares.length === 0}
                    onClick={() => pickPrompt('dare')}
                    className="min-h-[52px] rounded-full bg-[#EC4899] px-5 text-sm font-bold text-white shadow-lg shadow-[#EC4899]/30 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                  >
                    Dare 🔥
                  </button>
                </div>

                {currentPrompt && (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => pickPrompt(currentKind ?? 'truth')}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw size={14} />
                      <span>Next</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => pickPrompt(currentKind === 'truth' ? 'dare' : 'truth')}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-xs font-semibold cursor-pointer"
                    >
                      <SkipForward size={14} />
                      <span>Skip</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSendOpen(true)}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-brand-gradient text-xs font-semibold text-white shadow-brand-glow cursor-pointer"
                    >
                      <Send size={14} />
                      <span>Send</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      <AnimatePresence>
        {sendOpen && currentPrompt && (
          <SendToFriendSheet
            title="Send prompt to a friend"
            messageText={`${currentKind === 'dare' ? 'Dare 🔥' : 'Truth 🤫'}: ${currentPrompt.prompt}`}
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
