import { ArrowLeft, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MobileShell } from '../../components/MobileShell';
import {
  BUSINESS_NAME_PLACEHOLDER,
  LEGAL_DATE_PLACEHOLDER,
  LEGAL_EMAIL_PLACEHOLDER,
  SUPPORT_EMAIL,
} from '../../lib/config';

export function TermsPage() {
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
            <FileText size={18} className="text-[#EC4899]" />
            <h1 className="font-display text-lg font-bold">Terms of Service</h1>
          </div>
        </header>

        <main className="mt-5 space-y-5 text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
          <p className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
            Operated by {BUSINESS_NAME_PLACEHOLDER} · Last updated: {LEGAL_DATE_PLACEHOLDER}
          </p>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              1. Who can join
            </h2>
            <p>
              You must be at least 13 years old to create an account on Theophilux Connect. Certain
              18+ spaces (such as Dating) are strictly restricted to verified adults aged 18 and
              older.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              2. Your account &amp; content
            </h2>
            <p>
              You own the photos, videos, captions, and messages you share. By posting on
              Theophilux Connect, you grant us permission to host and display your content inside the
              app according to your chosen privacy settings (public or private account). Do not post
              anything illegal, harmful, or belonging to someone else without consent.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              3. XP, Gems &amp; virtual rewards
            </h2>
            <p>
              XP, Gems, profile rings, titles, and boosts are strictly in-app virtual rewards earned
              through challenges, streaks, and referrals. They have no cash value, cannot be sold or
              transferred for money, and never involve real-money payments inside the app.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              4. Community safety &amp; moderation
            </h2>
            <p>
              We may remove content, deduct fraudulently earned XP, or suspend accounts that break
              our Community Guidelines, harass users, impersonate others, or attempt scams. You can
              delete your account anytime from Settings.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              5. Governing law &amp; contact
            </h2>
            <p>
              These terms are governed by the laws of the Republic of Kenya. Questions? Contact{' '}
              <span className="font-semibold text-[#111118] dark:text-white">
                {LEGAL_EMAIL_PLACEHOLDER}
              </span>{' '}
              or{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[#EC4899] underline">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </section>
        </main>
      </div>
    </MobileShell>
  );
}
