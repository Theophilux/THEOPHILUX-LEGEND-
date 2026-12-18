import confetti from 'canvas-confetti';
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, Send, Trophy, XCircle } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GameLeaderboardModal } from '../../components/GameLeaderboardModal';
import { GradientButton } from '../../components/GradientButton';
import { MobileShell } from '../../components/MobileShell';
import { SendToFriendSheet } from '../../components/SendToFriendSheet';
import { TRIVIA_LIST, type TriviaDifficulty, type TriviaQuestion } from '../../lib/triviaList';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function TriviaMaster() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paramGameId = searchParams.get('gameId') ?? '';

  const [selectedDifficulty, setSelectedDifficulty] = useState<TriviaDifficulty | null>(null);
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [topPlayersOpen, setTopPlayersOpen] = useState(false);

  const handleStartLevel = (diff: TriviaDifficulty) => {
    setSelectedDifficulty(diff);
    const filtered = TRIVIA_LIST.filter((q) => q.difficulty === diff);
    setQuestions(shuffle(filtered));
    setIndex(0);
    setSelectedOption(null);
    setScore(0);
    setFinished(false);
  };

  const current = questions[index] ?? null;

  const handleSelectOption = (opt: string) => {
    if (selectedOption !== null || !current) return;
    setSelectedOption(opt);
    const isCorrect = opt === current.answer;
    if (isCorrect) {
      const points = selectedDifficulty === 'hard' ? 30 : selectedDifficulty === 'medium' ? 20 : 10;
      setScore((s) => s + points);
    }
  };

  const handleNext = () => {
    if (index + 1 >= questions.length) {
      setFinished(true);
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
    } else {
      setSelectedOption(null);
      setIndex((i) => i + 1);
    }
  };

  const handleResetLevel = () => {
    setSelectedDifficulty(null);
    setQuestions([]);
    setIndex(0);
    setSelectedOption(null);
    setScore(0);
    setFinished(false);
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
          <h1 className="font-display text-base font-bold truncate">Trivia Master 🧠</h1>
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
          {selectedDifficulty === null ? (
            <div className="my-auto space-y-5">
              <div className="text-center space-y-2">
                <h2 className="font-display text-xl font-extrabold">Select Difficulty Level</h2>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                  Choose your challenge level from Easy to Hard and capture the top rank!
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => handleStartLevel('easy')}
                  className="flex min-h-[64px] w-full items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 text-left transition-transform active:scale-[0.99] cursor-pointer"
                >
                  <div>
                    <p className="font-display text-base font-bold text-emerald-600 dark:text-emerald-400">
                      Easy Level 🟢
                    </p>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                      General facts &amp; foundational Kenyan trivia (10 pts/correct)
                    </p>
                  </div>
                  <ArrowRight size={18} className="text-emerald-500 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => handleStartLevel('medium')}
                  className="flex min-h-[64px] w-full items-center justify-between rounded-2xl border border-amber-500/30 bg-amber-500/10 px-5 text-left transition-transform active:scale-[0.99] cursor-pointer"
                >
                  <div>
                    <p className="font-display text-base font-bold text-amber-600 dark:text-amber-400">
                      Medium Level 🟡
                    </p>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                      History, culture, and milestones (20 pts/correct)
                    </p>
                  </div>
                  <ArrowRight size={18} className="text-amber-500 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => handleStartLevel('hard')}
                  className="flex min-h-[64px] w-full items-center justify-between rounded-2xl border border-rose-500/30 bg-rose-500/10 px-5 text-left transition-transform active:scale-[0.99] cursor-pointer"
                >
                  <div>
                    <p className="font-display text-base font-bold text-rose-600 dark:text-rose-400">
                      Hard Level 🔥
                    </p>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                      Expert archeology, treaties &amp; deep history (30 pts/correct)
                    </p>
                  </div>
                  <ArrowRight size={18} className="text-rose-500 shrink-0" />
                </button>
              </div>
            </div>
          ) : finished ? (
            <div className="my-auto rounded-3xl border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-8 text-center shadow-xl space-y-4">
              <p className="text-xs font-bold uppercase tracking-widest text-[#EC4899]">
                {selectedDifficulty.toUpperCase()} Level Complete 🎉
              </p>
              <p className="font-display text-5xl font-extrabold tabular-nums">{score} pts</p>
              <p className="text-sm text-[#76768C] dark:text-[#9898B0]">
                You completed all questions in the {selectedDifficulty} tier!
              </p>

              <div className="grid grid-cols-2 gap-2.5 pt-3">
                <GradientButton variant="secondary" onClick={handleResetLevel}>
                  <span className="inline-flex items-center gap-1.5">
                    <RotateCcw size={15} />
                    <span>Change level</span>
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
          ) : current ? (
            <>
              <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-brand-gradient px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    {selectedDifficulty}
                  </span>
                  <span className="text-[#76768C] dark:text-[#9898B0]">
                    {index + 1} / {questions.length}
                  </span>
                </div>
                <span className="text-[#F59E0B] font-bold">Score: {score} pts</span>
              </div>

              <div className="my-auto rounded-3xl border border-black/8 dark:border-white/12 bg-white dark:bg-[#15151F] p-6 text-center shadow-lg space-y-5">
                <h2 className="font-display text-lg font-bold leading-relaxed">{current.question}</h2>

                <div className="space-y-2.5">
                  {current.options.map((opt) => {
                    const isSelected = selectedOption === opt;
                    const isCorrect = opt === current.answer;
                    let btnStyle = 'border-black/10 dark:border-white/12 bg-white dark:bg-[#0B0B12]';

                    if (selectedOption !== null) {
                      if (isCorrect) {
                        btnStyle = 'border-emerald-500 bg-emerald-500/15 text-emerald-500 font-bold';
                      } else if (isSelected) {
                        btnStyle = 'border-rose-500 bg-rose-500/15 text-rose-500 font-bold';
                      }
                    }

                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={selectedOption !== null}
                        onClick={() => handleSelectOption(opt)}
                        className={`flex min-h-[50px] w-full items-center justify-between rounded-2xl border px-4 text-sm font-semibold transition-all cursor-pointer ${btnStyle}`}
                      >
                        <span className="truncate">{opt}</span>
                        {selectedOption !== null && isCorrect && (
                          <CheckCircle2 size={18} className="text-emerald-500 shrink-0 ml-2" />
                        )}
                        {selectedOption !== null && isSelected && !isCorrect && (
                          <XCircle size={18} className="text-rose-500 shrink-0 ml-2" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedOption !== null && (
                <GradientButton onClick={handleNext}>
                  <span className="inline-flex items-center gap-1.5">
                    <span>{index + 1 >= questions.length ? 'See results' : 'Next question'}</span>
                    <ArrowRight size={15} />
                  </span>
                </GradientButton>
              )}
            </>
          ) : null}
        </main>
      </div>

      <AnimatePresence>
        {sendOpen && (
          <SendToFriendSheet
            title="Share your score"
            messageText={`I scored ${score} pts on Trivia Master (${selectedDifficulty} level)! Can you beat my score? 🧠🔥`}
            onClose={() => setSendOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {topPlayersOpen && paramGameId && (
          <GameLeaderboardModal
            gameId={paramGameId}
            gameName="Trivia Master"
            onClose={() => setTopPlayersOpen(false)}
          />
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
