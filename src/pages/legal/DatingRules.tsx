import { ArrowLeft, HeartHandshake } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { MobileShell } from '../../components/MobileShell';
import { useIsAdultUser } from '../../hooks/useDating';

const DATING_RULES = [
  {
    title: 'Strictly 18+ only 🔞',
    body: 'Dating is restricted exclusively to adults aged 18 and above. Misrepresenting your age leads to permanent account suspension.',
  },
  {
    title: 'Meet in public places ☕',
    body: 'If you decide to meet a match in person, always pick a busy public spot during daylight and arrange your own transport.',
  },
  {
    title: 'Tell a trusted friend 📍',
    body: 'Share your plans, who you are meeting, and your check-in time with a close friend or family member before you go.',
  },
  {
    title: 'Never send money or M-Pesa 💸',
    body: 'Scammers often ask for transport fare, airtime, or emergency cash. Never send money or share banking/M-Pesa details with anyone you met online.',
  },
  {
    title: 'Use Block & Report anytime 🚨',
    body: 'If anyone makes you uncomfortable, pressures you, or breaks boundaries, unmatch, block, and report them immediately.',
  },
];

export function DatingRulesPage() {
  const navigate = useNavigate();
  const { ready, isAdult } = useIsAdultUser();

  if (ready && !isAdult) {
    return <Navigate to="/safety-tips" replace />;
  }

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
            <HeartHandshake size={18} className="text-[#EC4899]" />
            <h1 className="font-display text-lg font-bold">Dating Rules &amp; Safety</h1>
          </div>
        </header>

        <main className="mt-5 space-y-3">
          {DATING_RULES.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-1"
            >
              <h2 className="font-display text-sm font-bold text-[#111118] dark:text-white">
                {item.title}
              </h2>
              <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                {item.body}
              </p>
            </div>
          ))}
        </main>
      </div>
    </MobileShell>
  );
}
