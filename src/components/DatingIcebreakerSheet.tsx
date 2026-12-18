import { Shuffle, Sparkles, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';

type IcebreakerCategory = 'would_you_rather' | 'vibe_check' | 'two_truths';

interface IcebreakerPrompt {
  id: string;
  category: IcebreakerCategory;
  title: string;
  messageText: string;
}

const ICEBREAKER_PROMPTS: IcebreakerPrompt[] = [
  {
    id: 'wyr-coast',
    category: 'would_you_rather',
    title: 'Mombasa SGR window seat or Diani quick flight?',
    messageText: '🎲 Would You Rather: Mombasa SGR coastal train ride or a quick Diani flight — and why?',
  },
  {
    id: 'wyr-food',
    category: 'would_you_rather',
    title: 'Friday Nyama Choma spot or rooftop brunch on Sunday?',
    messageText: '🎲 Would You Rather: Friday evening Nyama Choma chill or a Sunday rooftop brunch date?',
  },
  {
    id: 'wyr-music',
    category: 'would_you_rather',
    title: 'Live concert front row or quiet late-night coastal drive?',
    messageText: '🎲 Would You Rather: Front row at a live concert or a quiet late-night coastal drive with your playlist?',
  },
  {
    id: 'wyr-travel',
    category: 'would_you_rather',
    title: 'Surprise weekend escape or planning every stop together?',
    messageText: '🎲 Would You Rather: Surprise weekend getaway with zero notice or planning the whole trip together?',
  },
  {
    id: 'vibe-first-date',
    category: 'vibe_check',
    title: 'Your ideal low-pressure first hangout',
    messageText: '✨ Vibe Check: Coffee & walk in Karura, bowling/arcade, or grabbing street food and talking for hours?',
  },
  {
    id: 'vibe-green-flag',
    category: 'vibe_check',
    title: 'Instant green flag on a first link-up',
    messageText: '💚 Vibe Check: What is one small thing someone does that instantly makes you comfortable on a first date?',
  },
  {
    id: 'vibe-song',
    category: 'vibe_check',
    title: 'Current repeat track in your headphones',
    messageText: '🎧 Vibe Check: Drop one song that has been on heavy repeat for you this week!',
  },
  {
    id: 'vibe-hot-take',
    category: 'vibe_check',
    title: 'Unpopular food or city opinion',
    messageText: '🔥 Vibe Check: Hit me with your boldest food opinion — I promise not to judge yet 👀',
  },
  {
    id: 'tt-travel',
    category: 'two_truths',
    title: '2 Truths & 1 Cap — Adventure Edition',
    messageText: '🕵️ Let’s play 2 Truths & 1 Cap! Drop 3 wild or funny facts about yourself and let me guess which one is cap.',
  },
  {
    id: 'tt-music',
    category: 'two_truths',
    title: '20-second voice note intro challenge',
    messageText: '🎙️ Icebreaker Dare: Tell me your weekend plan in a 15-second voice note or 3 emojis only!',
  },
];

const CATEGORY_TABS: Array<{ id: 'all' | IcebreakerCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'would_you_rather', label: 'Would You Rather' },
  { id: 'vibe_check', label: 'Vibe Check' },
  { id: 'two_truths', label: '2 Truths & Cap' },
];

interface DatingIcebreakerSheetProps {
  matchName: string;
  onSendChatText: (text: string) => Promise<void>;
  onClose: () => void;
}

export function DatingIcebreakerSheet({
  matchName,
  onSendChatText,
  onClose,
}: DatingIcebreakerSheetProps) {
  const [filter, setFilter] = useState<'all' | IcebreakerCategory>('all');
  const [sendingId, setSendingId] = useState<string | null>(null);

  const visiblePrompts =
    filter === 'all'
      ? ICEBREAKER_PROMPTS
      : ICEBREAKER_PROMPTS.filter((p) => p.category === filter);

  const handleSend = async (prompt: IcebreakerPrompt) => {
    if (sendingId) return;
    setSendingId(prompt.id);
    try {
      await onSendChatText(prompt.messageText);
      onClose();
    } finally {
      setSendingId(null);
    }
  };

  const handleShuffleSend = () => {
    const pool = visiblePrompts.length > 0 ? visiblePrompts : ICEBREAKER_PROMPTS;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (picked) void handleSend(picked);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Dating chat icebreakers"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[74dvh] w-full max-w-[460px] flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="border-b border-black/6 dark:border-white/8 px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={18} className="text-[#EC4899]" />
              <h2 className="font-display text-base font-bold">Icebreaker Games</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={Boolean(sendingId)}
                onClick={handleShuffleSend}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-brand-gradient px-3 text-xs font-bold text-white shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                <Shuffle size={13} />
                <span>Send Random</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close icebreakers"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
            Tap any card to drop a fun game prompt into your chat with {matchName}.
          </p>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {CATEGORY_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`min-h-[34px] shrink-0 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === t.id
                    ? 'bg-[#111118] text-white dark:bg-white dark:text-[#111118]'
                    : 'bg-black/5 dark:bg-white/8 text-[#525266] dark:text-[#B4B4C7]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {visiblePrompts.map((prompt) => (
            <button
              key={prompt.id}
              type="button"
              disabled={Boolean(sendingId)}
              onClick={() => void handleSend(prompt)}
              className="flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3.5 text-left hover:border-[#EC4899]/55 transition-colors cursor-pointer"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-display text-sm font-bold text-[#111118] dark:text-white">
                  {prompt.title}
                </p>
                <p className="text-xs text-[#525266] dark:text-[#B4B4C7] line-clamp-2">
                  {prompt.messageText}
                </p>
              </div>
              <span className="shrink-0 rounded-xl bg-[#EC4899]/12 px-3 py-1.5 text-xs font-bold text-[#EC4899] whitespace-nowrap">
                {sendingId === prompt.id ? 'Sending…' : 'Play'}
              </span>
            </button>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
