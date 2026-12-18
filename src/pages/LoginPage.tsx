import { ArrowLeft, MailCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { GradientButton } from '../components/GradientButton';
import { Logo } from '../components/Logo';
import { MobileShell } from '../components/MobileShell';
import { PasswordInput } from '../components/PasswordInput';
import { TextInput } from '../components/TextInput';
import { FOUNDER_EMAIL } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { clearPushLoginPromptDismissed } from '../lib/pushNotifications';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { getFriendlyAuthError, isValidEmail } from '../lib/validators';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const rawNext = searchParams.get('next') ?? '';
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [resetMode, setResetMode] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    let hasError = false;
    if (!email.trim() || !isValidEmail(email)) {
      setEmailError('Enter a valid email address');
      hasError = true;
    } else {
      setEmailError(null);
    }

    if (!password) {
      setPasswordError('Enter your password');
      hasError = true;
    } else {
      setPasswordError(null);
    }

    if (hasError) return;

    if (!isSupabaseConfigured) {
      setFormError('Paste your Supabase URL and anon key into src/lib/supabase.ts first.');
      return;
    }

    setSubmitting(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        setFormError(getFriendlyAuthError(error));
        return;
      }

      clearPushLoginPromptDismissed();
      window.dispatchEvent(new CustomEvent('tc:push-login-gate-reset'));

      if (normalizedEmail === FOUNDER_EMAIL) {
        showToast('Karibu back, Theophilux! Admin Panel unlocked 👑', 'success');
        navigate(safeNext || '/admin', { replace: true });
      } else {
        showToast('Karibu back! 👋', 'success');
        navigate(safeNext || '/home', { replace: true });
      }
    } catch (err) {
      setFormError(getFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email.trim() || !isValidEmail(email)) {
      setEmailError('Enter the email you signed up with');
      return;
    }
    setEmailError(null);

    if (!isSupabaseConfigured) {
      setFormError('Paste your Supabase URL and anon key into src/lib/supabase.ts first.');
      return;
    }

    setResetSending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) {
        setFormError(getFriendlyAuthError(error));
        return;
      }
      setResetSent(true);
      showToast('Password reset link sent to your inbox!', 'success');
    } catch (err) {
      setFormError(getFriendlyAuthError(err));
    } finally {
      setResetSending(false);
    }
  };

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col px-6 pt-5 pb-8">
        <header className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => (resetMode ? setResetMode(false) : navigate('/'))}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] transition-colors hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#111118] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
          >
            <ArrowLeft size={20} />
          </button>
          <Logo size="sm" showText={false} />
          <div className="w-11" aria-hidden="true" />
        </header>

        <motion.main
          key={resetMode ? 'reset' : 'login'}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="mt-6 flex flex-1 flex-col"
        >
          {resetMode ? (
            <>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                  Reset password 🔑
                </h1>
                <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                  Drop your email below and we will send you a fresh link to get back in.
                </p>
              </div>

              {resetSent ? (
                <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 space-y-3">
                  <div className="flex items-center gap-2.5 text-emerald-500 dark:text-emerald-400">
                    <MailCheck size={20} />
                    <h2 className="font-semibold text-base">Check your email</h2>
                  </div>
                  <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
                    We sent a password reset link to{' '}
                    <span className="font-semibold text-[#111118] dark:text-white">{email}</span>.
                  </p>
                  <GradientButton
                    variant="secondary"
                    onClick={() => {
                      setResetMode(false);
                      setResetSent(false);
                    }}
                  >
                    Back to log in
                  </GradientButton>
                </div>
              ) : (
                <form onSubmit={handlePasswordReset} className="mt-6 flex flex-1 flex-col gap-5" noValidate>
                  <TextInput
                    label="Email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) setEmailError(null);
                    }}
                    error={emailError}
                  />

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-300"
                    >
                      {formError}
                    </div>
                  )}

                  <div className="mt-auto space-y-3 pt-4">
                    <GradientButton type="submit" loading={resetSending}>
                      Send reset link
                    </GradientButton>
                    <GradientButton
                      variant="ghost"
                      onClick={() => {
                        setResetMode(false);
                        setFormError(null);
                      }}
                    >
                      Cancel
                    </GradientButton>
                  </div>
                </form>
              )}
            </>
          ) : (
            <>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                  Welcome back! 👋
                </h1>
                <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
                  Good to see you again. Log in to catch up with the squad.
                </p>
              </div>

              <form onSubmit={handleLogin} className="mt-6 flex flex-1 flex-col gap-4" noValidate>
                <TextInput
                  label="Email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                    if (formError) setFormError(null);
                  }}
                  error={emailError}
                />

                <div className="space-y-1">
                  <PasswordInput
                    label="Password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError(null);
                      if (formError) setFormError(null);
                    }}
                    error={passwordError}
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setResetMode(true);
                        setFormError(null);
                      }}
                      className="min-h-[44px] px-2 text-xs font-semibold text-[#EC4899] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] rounded-lg"
                    >
                      Forgot password?
                    </button>
                  </div>
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-300"
                  >
                    {formError}
                  </div>
                )}

                <div className="mt-auto space-y-4 pt-4">
                  <GradientButton type="submit" loading={submitting}>
                    Log in
                  </GradientButton>

                  <p className="text-center text-sm text-[#525266] dark:text-[#B4B4C7]">
                    New around here?{' '}
                    <Link
                      to="/signup"
                      className="font-semibold text-[#EC4899] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] rounded"
                    >
                      Create account
                    </Link>
                  </p>
                </div>
              </form>
            </>
          )}
        </motion.main>
      </div>
    </MobileShell>
  );
}
