import { PasswordInput } from '../PasswordInput';
import { TextInput } from '../TextInput';
import type { SignUpFormData } from '../../lib/types';

interface Props {
  form: SignUpFormData;
  errors: Partial<Record<'email' | 'password' | 'confirmPassword', string>>;
  onChange: (patch: Partial<SignUpFormData>) => void;
}

export function SignUpStep1Account({ form, errors, onChange }: Props) {
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Let&apos;s get you started ✨
        </h1>
        <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
          Create your login details. Keep your password strong and memorable.
        </p>
      </div>

      <div className="space-y-4">
        <TextInput
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={form.email}
          onChange={(e) => onChange({ email: e.target.value })}
          error={errors.email}
        />

        <PasswordInput
          label="Password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          showStrengthMeter
          value={form.password}
          onChange={(e) => onChange({ password: e.target.value })}
          error={errors.password}
        />

        <PasswordInput
          label="Confirm password"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={form.confirmPassword}
          onChange={(e) => onChange({ confirmPassword: e.target.value })}
          error={errors.confirmPassword}
        />
      </div>
    </div>
  );
}
