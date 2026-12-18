import { ArrowLeft, ExternalLink, Music } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MobileShell } from '../../components/MobileShell';
import { useMusicStatus } from '../../hooks/useMusicStatus';
import { MUSIC_TERMS_BULLETS, SOUNDSTRIPE_TERMS_URL } from '../../lib/musicTerms';

export function MusicTermsPage() {
  const navigate = useNavigate();
  const { attribution } = useMusicStatus();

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
            <Music size={18} className="text-[#EC4899]" />
            <h1 className="font-display text-lg font-bold">Music Terms</h1>
          </div>
        </header>

        <main className="mt-5 space-y-5 text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
          <p>
            Before adding songs to posts, reels, or stories on Theophilux Connect, please keep these
            music rules in mind:
          </p>

          <ul className="space-y-2.5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4">
            {MUSIC_TERMS_BULLETS.map((bullet, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-sm text-[#111118] dark:text-[#E8E8F2]">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#EC4899]" />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
              Licensor Terms
            </p>
            <a
              href={SOUNDSTRIPE_TERMS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#EC4899] hover:underline"
            >
              <span>Read Soundstripe Terms of Use</span>
              <ExternalLink size={14} />
            </a>
          </div>

          {attribution.showCredit && attribution.creditText && (
            <p className="text-center text-xs font-medium text-[#76768C] dark:text-[#9898B0]">
              {attribution.creditText}
            </p>
          )}
        </main>
      </div>
    </MobileShell>
  );
}
