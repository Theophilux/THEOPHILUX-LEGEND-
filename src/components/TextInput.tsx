import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  hint?: string;
  leftElement?: ReactNode;
  rightElement?: ReactNode;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  ({ label, error, hint, leftElement, rightElement, id, className = '', ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;

    return (
      <div className="w-full space-y-1.5">
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-[#111118] dark:text-[#E8E8F2]"
        >
          {label}
        </label>

        <div
          className={`flex min-h-[48px] items-center rounded-2xl border bg-white dark:bg-[#15151F] transition-colors focus-within:ring-2 focus-within:ring-[#EC4899]/40 ${
            error
              ? 'border-rose-500/80 focus-within:border-rose-500'
              : 'border-black/10 dark:border-white/10 focus-within:border-[#EC4899]'
          }`}
        >
          {leftElement && (
            <div className="flex shrink-0 items-center pl-3.5 text-sm text-[#525266] dark:text-[#B4B4C7]">
              {leftElement}
            </div>
          )}

          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
            className={`w-full min-h-[46px] bg-transparent px-4 py-2.5 text-[15px] text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
              leftElement ? 'pl-2' : ''
            } ${rightElement ? 'pr-2' : ''} ${className}`}
            {...props}
          />

          {rightElement && <div className="flex shrink-0 items-center pr-2">{rightElement}</div>}
        </div>

        {error ? (
          <p id={`${inputId}-error`} className="text-xs font-medium text-rose-500 dark:text-rose-400">
            {error}
          </p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="text-xs text-[#76768C] dark:text-[#9898B0]">
            {hint}
          </p>
        ) : null}
      </div>
    );
  }
);

TextInput.displayName = 'TextInput';
