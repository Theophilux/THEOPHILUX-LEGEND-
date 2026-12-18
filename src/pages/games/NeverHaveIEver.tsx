import { ArrowLeft, ArrowRight, Flame, RotateCcw, Send, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GameLeaderboardModal } from '../../components/GameLeaderboardModal';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { NEVER_HAVE_I_EVER_LIST } from '../../lib/neverHaveIEverList';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function NeverHaveIEver() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paramGameId = searchParams.get('gameId') ?? '';

  const [cards, setCards] = useState<string[]>(() => shuffle(NEVER_HAVE_I_EVER_LIST));
  const [index, setIndex] = useState(0);
  const [didIt, setDidIt] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const [sendOpen, setSendOpen] = useState(false);
  const [topPlayersOpen, setTopPlayersOpen] = useState(false);

  const currentCard = cards[index] ?? 'Never have I ever...';

  const handleChoice = (yes: boolean) => {
    setDidIt(yes);
    if (yes) setScore((s) => s + 10);
  };

  const handleNext = () => {
    setDidIt(null);
    if (index + 1 >= cards.length) {
      setCards(shuffle(NEVER_HAVE_I_EVER_LIST));
      setIndex(0);
    } else {
      setIndex((i) => i + 1);
    }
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
          <h1 className="font-display text-base font-bold truncate">Never Have I Ever 🔥</h1>
          <button
            type="button"
            onClick={() => setTopPlayersOpen(true)}
            disabled={!paramGameId}
            aria-label="Top players"
            className="flex h-11 items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#F59E0B] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <Trophy size={15} />
            <span>Top players</span>
          </button>
        </header>

        <main className="flex flex-1 flex-col justify-between px-5 py-6 space-y-5">
          <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
            <span className="text-[#76768C] dark:text-[#9898B0]">
              Card {index + 1} of {cards.length}
            </span>
            <span className="text-[#F59E0B] font-bold">Guilty Score: {score} pts</span>
          </div>

          <motion.div
            key={index}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="my-auto rounded-3xl border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-8 text-center shadow-xl space-y-5"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
              <Flame size={26} />
            </div>

            <p className="font-display text-xl font-bold leading-relaxed">{currentCard}</p>

            {didIt !== null && (
              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="font-display text-sm font-extrabold text-[#EC4899]"
              >
                {didIt ? 'Guilty! Confessed 😂' : 'Clean record! Innocent 😇'}
              </motion.p>
            )}
          </motion.div>

          <div className="space-y-3">
            {didIt === null ? (
              <div className="grid grid-cols-2 gap-3">
                <GradientButton variant="secondary" onClick={() => handleChoice(true)}>
                  I have done this 🙋‍♂️
                </GradientButton>
                <GradientButton onClick={() => handleChoice(false)}>
                  Never have I ever 😇
                </GradientButton>
              </div>
            ) : (
              <div className="flex gap-2.5">
                <GradientButton variant="secondary" onClick={() => setSendOpen(true)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Send size={15} />
                    <span>Dare a friend</span>
                  </span>
                </GradientButton>
                <GradientButton onClick={handleNext}>
                  <span className="inline-flex items-center gap-1.5">
                    <span>Next card</span>
                    <ArrowRight size={15} />
                  </span>
                </GradientButton>
              </div>
            )}
          </div>
        </main>
      </div>

      <AnimatePresence>
        {sendOpen && (
          <SendToFriendSheet
            title="Challenge a friend"
            messageText={`Never have I ever: "${currentCard}" Have you? 👀🔥`}
            onClose={() => setSendOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {topPlayersOpen && paramGameId && (
          <GameLeaderboardModal
            gameId={paramGameId}
            gameName="Never Have I Ever"
            onClose={() => setTopPlayersOpen(false)}
          />
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
