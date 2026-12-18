import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { evaluatePasswordStrength } from '../lib/validators';
import { TextInput, type TextInputProps } from './TextInput';

interface PasswordInputProps extends Omit<TextInputProps, 'type' | 'rightElement'> {
  showStrengthMeter?: boolean;
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ showStrengthMeter = false, value = '', ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const stringValue = typeof value === 'string' ? value : String(value ?? '');
    const strength = showStrengthMeter ? evaluatePasswordStrength(stringValue) : null;

    const barColors = [
      'bg-white/10',
      'bg-rose-500',
      'bg-amber-500',
      'bg-emerald-400',
      'bg-brand-gradient',
    ];

    const labelColors = [
      'text-[#76768C]',
      'text-rose-400',
      'text-amber-400',
      'text-emerald-400',
      'text-[#EC4899]',
    ];

    return (
      <div className="space-y-2">
        <TextInput
          ref={ref}
          type={visible ? 'text' : 'password'}
          value={value}
          rightElement={
            <button
              type="button"
              onClick={() => setVisible((prev) => !prev)}
              aria-label={visible ? 'Hide password' : 'Show password'}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#76768C] transition-colors hover:text-[#111118] dark:text-[#9898B0] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          }
          {...props}
        />

        {showStrengthMeter && strength && stringValue.length > 0 && (
          <div className="space-y-1.5 px-0.5">
            <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
              {[1, 2, 3, 4].map((level) => (
                <div
                  key={level}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    strength.score >= level
                      ? barColors[strength.score]
                      : 'bg-black/10 dark:bg-white/10'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className={`font-semibold ${labelColors[strength.score]}`}>
                {strength.label}
              </span>
              <span className="text-[#76768C] dark:text-[#9898B0]">{strength.hint}</span>
            </div>
          </div>
        )}
      </div>
    );
  }
);

PasswordInput.displayName = 'PasswordInput';
