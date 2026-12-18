import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MobileShell } from '../../components/MobileShell';
import {
  BUSINESS_NAME_PLACEHOLDER,
  LEGAL_DATE_PLACEHOLDER,
  LEGAL_EMAIL_PLACEHOLDER,
  SUPPORT_EMAIL,
} from '../../lib/config';

export function PrivacyPage() {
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
            <ShieldCheck size={18} className="text-[#7C3AED]" />
            <h1 className="font-display text-lg font-bold">Privacy Policy</h1>
          </div>
        </header>

        <main className="mt-5 space-y-5 text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
          <p className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
            Data Controller: {BUSINESS_NAME_PLACEHOLDER} · Last updated: {LEGAL_DATE_PLACEHOLDER}
          </p>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              1. Kenya Data Protection Act, 2019
            </h2>
            <p>
              We process your personal information in compliance with the{' '}
              <span className="font-semibold text-[#111118] dark:text-white">
                Kenya Data Protection Act, 2019
              </span>
              . We only collect information needed to run your social profile, keep teens safe, and
              help you connect with friends.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              2. Data we collect
            </h2>
            <p>
              Account details (email, username, display name, county, date of birth for 13+/18+ age
              gating), optional phone/WhatsApp numbers (kept private by default), plus posts,
              stories, comments, challenge proofs, and chat messages you choose to create.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              3. Privacy controls
            </h2>
            <p>
              You control who sees your WhatsApp number (Private, Friends, or Everyone), whether
              your account is Private 🔒 (approved followers only), who sees your Close Friends
              stories, and whether your online activity status is visible.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              4. Your rights (Access, Portability &amp; Deletion)
            </h2>
            <p>
              Under the Data Protection Act, 2019, you can request access, correction, export, or
              deletion of your personal data. You can instantly download a JSON copy of your data
              via <span className="font-semibold">Settings → Download my data 📥</span>, or erase
              your account anytime in <span className="font-semibold">Settings → Danger zone</span>.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
              5. Contact our Data Protection contact
            </h2>
            <p>
              Reach {BUSINESS_NAME_PLACEHOLDER} at{' '}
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
