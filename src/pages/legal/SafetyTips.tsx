import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MobileShell } from '../../components/MobileShell';

const TIPS = [
  {
    title: 'Go Private anytime 🔒',
    body: 'Turn on Private account in Settings → Privacy so only people you approve can view your posts, reels, and stories.',
  },
  {
    title: 'Use Close Friends 💚',
    body: 'Share personal stories with your inner circle only by picking Close Friends when posting a story.',
  },
  {
    title: 'Guard your M-Pesa & OTP codes 🔐',
    body: 'Theophilux Connect staff and friends will never ask for your password, M-Pesa PIN, or SMS verification codes.',
  },
  {
    title: 'Control your WhatsApp number 💬',
    body: 'Keep your WhatsApp visibility set to Private or Friends unless you intentionally want everyone to see it.',
  },
  {
    title: 'Block & Report instantly 🚨',
    body: 'Tap the three dots on any post, comment, or profile to report abuse or block someone immediately.',
  },
];

export function SafetyTipsPage() {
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
            <ShieldAlert size={18} className="text-emerald-500" />
            <h1 className="font-display text-lg font-bold">Safety Tips</h1>
          </div>
        </header>

        <main className="mt-5 space-y-3">
          {TIPS.map((tip) => (
            <div
              key={tip.title}
              className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-1"
            >
              <h2 className="font-display text-sm font-bold text-[#111118] dark:text-white">
                {tip.title}
              </h2>
              <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                {tip.body}
              </p>
            </div>
          ))}
        </main>
      </div>
    </MobileShell>
  );
}
