import { CheckCircle2, ChevronDown, Loader2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { KENYA_COUNTIES } from '../../lib/kenyaCounties';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { SignUpFormData } from '../../lib/types';
import { calculateAgeFromDob, validateUsername } from '../../lib/validators';
import { TextInput } from '../TextInput';

export type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

interface Props {
  form: SignUpFormData;
  errors: Partial<Record<'displayName' | 'username' | 'dateOfBirth' | 'county', string>>;
  usernameStatus: UsernameStatus;
  onUsernameStatusChange: (status: UsernameStatus) => void;
  onChange: (patch: Partial<SignUpFormData>) => void;
}

export function SignUpStep2About({
  form,
  errors,
  usernameStatus,
  onUsernameStatusChange,
  onChange,
}: Props) {
  const [checkError, setCheckError] = useState<string | null>(null);
  const ageInfo = calculateAgeFromDob(form.dateOfBirth);
  const todayIso = new Date().toISOString().split('T')[0];

  useEffect(() => {
    const clean = form.username.trim();
    if (!clean) {
      onUsernameStatusChange('idle');
      setCheckError(null);
      return;
    }

    const validationError = validateUsername(clean);
    if (validationError) {
      onUsernameStatusChange('invalid');
      setCheckError(null);
      return;
    }

    if (!isSupabaseConfigured) {
      onUsernameStatusChange('available');
      setCheckError(null);
      return;
    }

    let cancelled = false;
    onUsernameStatusChange('checking');
    setCheckError(null);

    const timer = window.setTimeout(async () => {
      try {
        const { data, error } = await supabase.rpc('username_available', {
          u: clean,
        });

        if (cancelled) return;
        if (error) {
          onUsernameStatusChange('idle');
          setCheckError('Could not verify availability right now');
          return;
        }
        onUsernameStatusChange(data === true ? 'available' : 'taken');
      } catch {
        if (!cancelled) {
          onUsernameStatusChange('idle');
          setCheckError('Could not verify availability right now');
        }
      }
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [form.username, onUsernameStatusChange]);

  const handleDobChange = (nextDob: string) => {
    const nextAge = calculateAgeFromDob(nextDob);
    const patch: Partial<SignUpFormData> = {
      dateOfBirth: nextDob,
      isAdult: nextAge.valid ? nextAge.isAdult : false,
    };
    if (form.relationOption?.adult_only && !nextAge.isAdult) {
      patch.relationId = '';
      patch.relationOption = null;
    }
    onChange(patch);
  };

  const renderUsernameRight = () => {
    if (usernameStatus === 'checking') {
      return (
        <span className="pr-2 text-[#76768C]" title="Checking availability">
          <Loader2 size={18} className="animate-spin" />
        </span>
      );
    }
    if (usernameStatus === 'available') {
      return (
        <span className="flex items-center gap-1 pr-2 text-xs font-semibold text-emerald-400">
          <CheckCircle2 size={16} />
          <span>Free</span>
        </span>
      );
    }
    if (usernameStatus === 'taken') {
      return (
        <span className="flex items-center gap-1 pr-2 text-xs font-semibold text-rose-400">
          <XCircle size={16} />
          <span>Taken</span>
        </span>
      );
    }
    return null;
  };

  const usernameError =
    errors.username ??
    (usernameStatus === 'taken'
      ? 'That username is already taken — try adding numbers or an underscore'
      : checkError);

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Tell us about you 🙌
        </h1>
        <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
          Pick your vibe name, handle, and where you rep in Kenya.
        </p>
      </div>

      <div className="space-y-4">
        <TextInput
          label="Display name"
          type="text"
          autoComplete="name"
          placeholder="e.g. Theo Mwangi"
          maxLength={40}
          value={form.displayName}
          onChange={(e) => onChange({ displayName: e.target.value })}
          error={errors.displayName}
        />

        <TextInput
          label="Username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="theo.ke"
          maxLength={20}
          leftElement={<span className="font-semibold text-[#76768C]">@</span>}
          rightElement={renderUsernameRight()}
          value={form.username}
          onChange={(e) =>
            onChange({
              username: e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''),
            })
          }
          hint="3–20 characters: lowercase letters, numbers, _ or ."
          error={usernameError}
        />

        <div className="space-y-1.5">
          <TextInput
            label="Date of birth"
            type="date"
            max={todayIso}
            value={form.dateOfBirth}
            onChange={(e) => handleDobChange(e.target.value)}
            error={errors.dateOfBirth}
          />
          {ageInfo.valid && ageInfo.isUnder13 && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200"
            >
              Hey! You need to be at least 13 years old to join Theophilux Connect. Come back when
              you turn 13 — we&apos;ll keep a spot ready for you! 💛
            </div>
          )}
          {ageInfo.valid && !ageInfo.isUnder13 && (
            <p className="text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
              Age {ageInfo.age} · {ageInfo.isAdult ? '18+ verified' : 'Under 18 safety mode active'}
            </p>
          )}
        </div>

        <div className="w-full space-y-1.5">
          <label
            htmlFor="signup-county"
            className="block text-sm font-medium text-[#111118] dark:text-[#E8E8F2]"
          >
            County
          </label>
          <div
            className={`relative flex min-h-[48px] items-center rounded-2xl border bg-white dark:bg-[#15151F] transition-colors focus-within:ring-2 focus-within:ring-[#EC4899]/40 ${
              errors.county
                ? 'border-rose-500/80'
                : 'border-black/10 dark:border-white/10 focus-within:border-[#EC4899]'
            }`}
          >
            <select
              id="signup-county"
              value={form.county}
              onChange={(e) => onChange({ county: e.target.value })}
              className="w-full min-h-[46px] appearance-none bg-transparent px-4 pr-10 py-2.5 text-[15px] text-[#111118] dark:text-[#F5F5FA] focus:outline-none cursor-pointer"
            >
              <option value="" className="bg-white dark:bg-[#15151F]">
                Select your county (47 counties)
              </option>
              {KENYA_COUNTIES.map((county) => (
                <option key={county} value={county} className="bg-white dark:bg-[#15151F]">
                  {county}
                </option>
              ))}
            </select>
            <ChevronDown
              size={18}
              className="pointer-events-none absolute right-3.5 text-[#76768C]"
              aria-hidden="true"
            />
          </div>
          {errors.county && (
            <p className="text-xs font-medium text-rose-500 dark:text-rose-400">{errors.county}</p>
          )}
        </div>
      </div>
    </div>
  );
}
