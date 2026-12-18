import { Check, ChevronDown, Globe, Lock, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { SignUpFormData, WhatsappVisibility } from '../../lib/types';
import { COUNTRY_PREFIXES, normalizePhoneNumber } from '../../lib/validators';
import { TextInput } from '../TextInput';

interface Props {
  form: SignUpFormData;
  errors: Partial<Record<'phone' | 'whatsapp' | 'terms', string>>;
  onChange: (patch: Partial<SignUpFormData>) => void;
}

const VISIBILITY_OPTIONS: Array<{
  value: WhatsappVisibility;
  title: string;
  desc: string;
  icon: typeof Lock;
}> = [
  {
    value: 'private',
    title: 'Private',
    desc: 'Only me (default)',
    icon: Lock,
  },
  {
    value: 'friends',
    title: 'Friends',
    desc: 'People who follow me and I follow back',
    icon: Users,
  },
  {
    value: 'everyone',
    title: 'Everyone',
    desc: 'Anyone on Theophilux Connect',
    icon: Globe,
  },
];

export function SignUpStep5Contacts({ form, errors, onChange }: Props) {
  const phonePreview = normalizePhoneNumber(form.phoneRaw, form.countryCode);

  const handlePhoneChange = (nextRaw: string, nextCode = form.countryCode) => {
    const norm = normalizePhoneNumber(nextRaw, nextCode);
    const patch: Partial<SignUpFormData> = {
      countryCode: nextCode,
      phoneRaw: nextRaw,
      phoneNormalized: norm.valid ? norm.normalized : '',
    };
    if (form.sameAsPhone) {
      patch.whatsappCountryCode = nextCode;
      patch.whatsappRaw = nextRaw;
      patch.whatsappNormalized = norm.valid ? norm.normalized : '';
    }
    onChange(patch);
  };

  const handleWhatsappChange = (nextRaw: string, nextCode = form.whatsappCountryCode) => {
    const norm = normalizePhoneNumber(nextRaw, nextCode);
    onChange({
      whatsappCountryCode: nextCode,
      whatsappRaw: nextRaw,
      whatsappNormalized: norm.valid ? norm.normalized : '',
    });
  };

  const handleSameAsPhoneToggle = (checked: boolean) => {
    if (checked) {
      const norm = normalizePhoneNumber(form.phoneRaw, form.countryCode);
      onChange({
        sameAsPhone: true,
        whatsappCountryCode: form.countryCode,
        whatsappRaw: form.phoneRaw,
        whatsappNormalized: norm.valid ? norm.normalized : '',
      });
    } else {
      onChange({ sameAsPhone: false });
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Stay connected 📱
        </h1>
        <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
          Add your Kenyan number & choose who can ever see your WhatsApp.
        </p>
      </div>

      <div className="space-y-4">
        <TextInput
          label="Phone number"
          type="tel"
          autoComplete="tel"
          placeholder="0712 345 678"
          value={form.phoneRaw}
          onChange={(e) => handlePhoneChange(e.target.value)}
          leftElement={
            <div className="relative flex items-center">
              <select
                aria-label="Country dial code"
                value={form.countryCode}
                onChange={(e) => handlePhoneChange(form.phoneRaw, e.target.value)}
                className="appearance-none bg-transparent pr-5 font-semibold text-[#111118] dark:text-white focus:outline-none cursor-pointer"
              >
                {COUNTRY_PREFIXES.map((p) => (
                  <option key={p.code} value={p.code} className="bg-white dark:bg-[#15151F]">
                    {p.flag} {p.code}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-0 text-[#76768C]"
              />
            </div>
          }
          hint={
            phonePreview.valid
              ? `Saved as ${phonePreview.normalized}`
              : 'Formats like 0712345678 or 712345678 work great'
          }
          error={errors.phone}
        />

        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-4 py-2.5">
          <input
            type="checkbox"
            checked={form.sameAsPhone}
            onChange={(e) => handleSameAsPhoneToggle(e.target.checked)}
            className="h-5 w-5 rounded accent-[#EC4899] cursor-pointer"
          />
          <span className="text-sm font-medium">WhatsApp is the same as phone number</span>
        </label>

        {!form.sameAsPhone && (
          <TextInput
            label="WhatsApp number"
            type="tel"
            placeholder="0712 345 678"
            value={form.whatsappRaw}
            onChange={(e) => handleWhatsappChange(e.target.value)}
            leftElement={
              <div className="relative flex items-center">
                <select
                  aria-label="WhatsApp country dial code"
                  value={form.whatsappCountryCode}
                  onChange={(e) => handleWhatsappChange(form.whatsappRaw, e.target.value)}
                  className="appearance-none bg-transparent pr-5 font-semibold text-[#111118] dark:text-white focus:outline-none cursor-pointer"
                >
                  {COUNTRY_PREFIXES.map((p) => (
                    <option key={p.code} value={p.code} className="bg-white dark:bg-[#15151F]">
                      {p.flag} {p.code}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute right-0 text-[#76768C]"
                />
              </div>
            }
            error={errors.whatsapp}
          />
        )}

        {/* Privacy selector */}
        <fieldset className="space-y-2 pt-1">
          <legend className="text-sm font-medium text-[#111118] dark:text-[#E8E8F2]">
            Who can see your WhatsApp number?
          </legend>
          <div className="space-y-2">
            {VISIBILITY_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = form.whatsappVisibility === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChange({ whatsappVisibility: option.value })}
                  className={`flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] ${
                    active
                      ? 'border-[#EC4899] bg-[#EC4899]/10'
                      : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] hover:border-[#EC4899]/40'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      active
                        ? 'bg-brand-gradient text-white'
                        : 'bg-black/5 dark:bg-white/8 text-[#76768C] dark:text-[#9898B0]'
                    }`}
                  >
                    <Icon size={17} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">{option.title}</p>
                    <p className="text-xs text-[#525266] dark:text-[#9898B0]">{option.desc}</p>
                  </div>
                  <div
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? 'border-[#EC4899] bg-[#EC4899] text-white'
                        : 'border-black/20 dark:border-white/25'
                    }`}
                  >
                    {active && <Check size={12} strokeWidth={3} />}
                  </div>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Privacy reassurance note */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-black/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] px-3.5 py-3 text-xs text-[#525266] dark:text-[#B4B4C7]">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" />
          <p className="leading-relaxed">
            Your numbers are never shown publicly unless you choose. You can change this anytime in
            your profile.
          </p>
        </div>

        {/* Terms checkbox */}
        <div className="space-y-1.5">
          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 pt-1">
            <input
              type="checkbox"
              checked={form.agreedToTerms}
              onChange={(e) => onChange({ agreedToTerms: e.target.checked })}
              className="mt-0.5 h-5 w-5 shrink-0 rounded accent-[#EC4899] cursor-pointer"
            />
            <span className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              I agree to the{' '}
              <Link to="/terms" className="font-semibold text-[#EC4899] hover:underline">
                Terms
              </Link>{' '}
              and{' '}
              <Link to="/privacy" className="font-semibold text-[#EC4899] hover:underline">
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          {errors.terms && (
            <p className="text-xs font-medium text-rose-500 dark:text-rose-400">{errors.terms}</p>
          )}
        </div>
      </div>
    </div>
  );
}
