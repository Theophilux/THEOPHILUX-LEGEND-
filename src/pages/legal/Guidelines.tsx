import { ArrowLeft, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MobileShell } from '../../components/MobileShell';

const RULES = [
  {
    title: 'Respect everyone across all 47 counties 🤝',
    body: 'No bullying, body-shaming, tribalism, hate speech, or harassment in posts, comments, polls, or DMs.',
  },
  {
    title: 'Real friends, honest challenges 🎯',
    body: 'Only submit genuine challenge proofs and approve dares honestly. Gaming XP or spam-reporting will be reversed by moderators.',
  },
  {
    title: 'Protect privacy & consent 📸',
    body: 'Never post someone else’s private photos, phone number, WhatsApp, or school/home details without their clear permission.',
  },
  {
    title: 'Zero scams or impersonation 🚫',
    body: 'Do not pretend to be another creator, brand, or friend. Never ask people for M-Pesa money, PINs, or verification codes.',
  },
  {
    title: 'Keep it age-appropriate 🛡️',
    body: 'Explicit adult content, violence, self-harm promotion, or dangerous dares are strictly banned.',
  },
];

export function GuidelinesPage() {
  const navigate = useNavigate();

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col px-5 pt-4 pb-10">
        <header className="flex items-center gap-3 pb-4 border-b border-black/6 dark:border-white/8">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-[#F59E0B]" />
            <h1 className="font-display text-lg font-bold">Community Guidelines</h1>
          </div>
        </header>

        <main className="mt-5 space-y-3">
          <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
            Theophilux Connect is built to stay positive, real, and safe. Here are the rules
            everyone agrees to follow:
          </p>

          {RULES.map((rule) => (
            <div
              key={rule.title}
              className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-1"
            >
              <h2 className="font-display text-sm font-bold text-[#111118] dark:text-white">
                {rule.title}
              </h2>
              <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                {rule.body}
              </p>
            </div>
          ))}
        </main>
      </div>
    </MobileShell>
  );
}
