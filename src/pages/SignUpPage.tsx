import confetti from 'canvas-confetti';
import { ArrowLeft, Bell, BellRing, CheckCircle2, ExternalLink, PartyPopper, RefreshCw, Share } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { GradientButton } from '../components/GradientButton';
import { Logo } from '../components/Logo';
import { MobileShell } from '../components/MobileShell';
import { StepProgress } from '../components/StepProgress';
import { SignUpStep1Account } from '../components/signup/SignUpStep1Account';
import { SignUpStep2About, type UsernameStatus } from '../components/signup/SignUpStep2About';
import { SignUpStep3Relation } from '../components/signup/SignUpStep3Relation';
import { SignUpStep4Avatar } from '../components/signup/SignUpStep4Avatar';
import { SignUpStep5Contacts } from '../components/signup/SignUpStep5Contacts';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  clearPendingReferral,
  getPendingReferral,
  savePendingReferral,
  WELCOME_TOUR_PENDING_KEY,
} from '../lib/config';
import {
  getCurrentPushStatus,
  requestBrowserNotificationPermissionOnly,
  subscribeDeviceForPush,
  type PushStatusSnapshot,
} from '../lib/pushNotifications';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { SignUpFormData } from '../lib/types';
import {
  calculateAgeFromDob,
  getFriendlyAuthError,
  isValidEmail,
  normalizePhoneNumber,
  validateUsername,
} from '../lib/validators';

const STEP_TITLES = [
  'Account',
  'About you',
  'Your connection',
  'Profile photo',
  'Contacts & privacy',
];

const INITIAL_FORM: SignUpFormData = {
  email: '',
  password: '',
  confirmPassword: '',
  displayName: '',
  username: '',
  dateOfBirth: '',
  county: '',
  isAdult: false,
  relationId: '',
  relationOption: null,
  avatarBlob: null,
  avatarPreviewUrl: null,
  countryCode: '+254',
  phoneRaw: '',
  phoneNormalized: '',
  sameAsPhone: true,
  whatsappCountryCode: '+254',
  whatsappRaw: '',
  whatsappNormalized: '',
  whatsappVisibility: 'private',
  agreedToTerms: false,
};

export function SignUpPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<SignUpFormData>(INITIAL_FORM);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatusSnapshot | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);
  const [triedPush, setTriedPush] = useState(false);

  const refreshSignUpPushStatus = useCallback(async () => {
    const next = await getCurrentPushStatus();
    setPushStatus(next);
    return next;
  }, []);

  useEffect(() => {
    if (!completed) return;
    void refreshSignUpPushStatus();
    const onFocus = () => {
      void refreshSignUpPushStatus();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [completed, refreshSignUpPushStatus]);

  const urlRefParam =
    searchParams.get('ref') ||
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('ref')
      : null);

  useEffect(() => {
    if (urlRefParam) {
      savePendingReferral(urlRefParam);
    }
  }, [urlRefParam]);

  const updateForm = (patch: Partial<SignUpFormData>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors({});
    setSubmitError(null);
  };

  useEffect(() => {
    if (!completed) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    confetti({
      particleCount: 90,
      spread: 75,
      origin: { y: 0.55 },
      colors: ['#7C3AED', '#EC4899', '#F59E0B', '#34D399'],
    });
  }, [completed]);

  const validateStep1 = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.email.trim() || !isValidEmail(form.email)) {
      nextErrors.email = 'Enter a valid email address';
    }
    if (form.password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters';
    }
    if (form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateStep2 = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.displayName.trim() || form.displayName.trim().length < 2) {
      nextErrors.displayName = 'Enter a display name (at least 2 characters)';
    }

    const userErr = validateUsername(form.username);
    if (userErr) {
      nextErrors.username = userErr;
    } else if (usernameStatus === 'taken') {
      nextErrors.username = 'That username is already taken';
    } else if (usernameStatus === 'checking') {
      nextErrors.username = 'Wait a moment while we check username availability';
    }

    const age = calculateAgeFromDob(form.dateOfBirth);
    if (!age.valid) {
      nextErrors.dateOfBirth = 'Enter a valid date of birth';
    } else if (age.isUnder13) {
      nextErrors.dateOfBirth = 'You must be at least 13 years old to join';
    }

    if (!form.county) {
      nextErrors.county = 'Please choose your county';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateStep3 = () => {
    if (!form.relationId) {
      setErrors({ relation: 'Choose one option that fits you best' });
      return false;
    }
    return true;
  };

  const validateStep5 = () => {
    const nextErrors: Record<string, string> = {};
    const phoneCheck = normalizePhoneNumber(form.phoneRaw, form.countryCode);
    if (!phoneCheck.valid) {
      nextErrors.phone = phoneCheck.error ?? 'Enter a valid phone number';
    }

    if (!form.sameAsPhone) {
      const waCheck = normalizePhoneNumber(form.whatsappRaw, form.whatsappCountryCode);
      if (!waCheck.valid) {
        nextErrors.whatsapp = waCheck.error ?? 'Enter a valid WhatsApp number';
      }
    }

    if (!form.agreedToTerms) {
      nextErrors.terms = 'Please agree to the Terms and Privacy Policy to continue';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    if (step === 3 && !validateStep3()) return;
    if (step < 5) {
      setStep((s) => s + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep((s) => s - 1);
      setErrors({});
      setSubmitError(null);
    } else {
      navigate('/');
    }
  };

  const handleSubmit = async () => {
    if (!validateStep5()) return;

    if (!isSupabaseConfigured) {
      setSubmitError('Paste your Supabase Project URL and anon key into src/lib/supabase.ts first.');
      return;
    }

    const phoneNorm = normalizePhoneNumber(form.phoneRaw, form.countryCode).normalized;
    const whatsappNorm = form.sameAsPhone
      ? phoneNorm
      : normalizePhoneNumber(form.whatsappRaw, form.whatsappCountryCode).normalized;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: form.email.trim().toLowerCase(),
        password: form.password,
        options: {
          data: {
            username: form.username.trim().toLowerCase(),
            display_name: form.displayName.trim(),
            date_of_birth: form.dateOfBirth,
            relation_id: form.relationId,
            phone: phoneNorm,
            whatsapp: whatsappNorm,
            county: form.county,
          },
        },
      });

      if (signUpError) {
        setSubmitError(getFriendlyAuthError(signUpError));
        return;
      }

      const createdUser = signUpData.user;
      if (!createdUser) {
        setSubmitError('Could not complete sign-up. Please try again.');
        return;
      }

      const hasSession = Boolean(signUpData.session);
      setNeedsEmailConfirm(!hasSession);

      if (hasSession) {
        let uploadedAvatarUrl: string | null = null;

        if (form.avatarBlob) {
          const filePath = `${createdUser.id}/avatar.jpg`;
          const { error: uploadError } = await supabase.storage
            .from('avatars')
            .upload(filePath, form.avatarBlob, {
              upsert: true,
              contentType: 'image/jpeg',
            });

          if (uploadError) {
            showToast('Account created, though your photo could not upload right now.', 'warning');
          } else {
            const { data: publicUrlData } = supabase.storage
              .from('avatars')
              .getPublicUrl(filePath);
            uploadedAvatarUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;
          }
        }

        const profileUpdate: { county: string; avatar_url?: string } = {
          county: form.county,
        };
        if (uploadedAvatarUrl) {
          profileUpdate.avatar_url = uploadedAvatarUrl;
        }

        await supabase.from('profiles').update(profileUpdate).eq('id', createdUser.id);

        await supabase
          .from('contacts')
          .update({ whatsapp_visibility: form.whatsappVisibility })
          .eq('user_id', createdUser.id);

        const pendingRef = (urlRefParam || getPendingReferral() || '').trim().replace(/^@/, '').toLowerCase();
        if (pendingRef && pendingRef !== form.username.trim().toLowerCase()) {
          try {
            const { data: claimed } = await supabase.rpc('claim_referral', {
              ref_username: pendingRef,
            });
            if (Number(claimed) === 1) {
              showToast('Referral linked! Complete your first challenge to earn +10 XP 🎯', 'success');
            }
          } catch {
            // ignore referral RPC error quietly
          } finally {
            clearPendingReferral();
          }
        }

        await refreshProfile();
      }

      try {
        window.localStorage.setItem(WELCOME_TOUR_PENDING_KEY, '1');
      } catch {
        // ignore storage errors
      }
      setCompleted(true);
    } catch (err) {
      setSubmitError(getFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (completed) {
    const targetRoute = needsEmailConfirm ? '/login' : '/home';
    const isPushAllowed =
      Boolean(pushStatus?.isSubscribed) || pushStatus?.permission === 'granted';
    const isIframe = pushStatus?.support === 'embedded-iframe';
    const isIosInstall = pushStatus?.support === 'needs-ios-install';
    const isDenied = pushStatus?.support === 'supported' && pushStatus?.permission === 'denied';
    const canAskPush =
      pushStatus?.support === 'supported' && !isPushAllowed && !isDenied;

    const handleAllowAndEnter = async () => {
      setEnablingPush(true);
      try {
        if (needsEmailConfirm) {
          const perm = await requestBrowserNotificationPermissionOnly();
          await refreshSignUpPushStatus();
          if (perm === 'granted') {
            showToast('Notifications allowed! Confirm your email then log in 🔔', 'success');
            navigate(targetRoute, { replace: true });
            return;
          }
          setTriedPush(true);
          showToast('Please tap Allow on your browser prompt to receive alerts.', 'info');
          return;
        }

        const next = await subscribeDeviceForPush();
        setPushStatus(next);
        showToast('Notifications enabled! Welcome to Theophilux Connect 🔔', 'success');
        navigate(targetRoute, { replace: true });
      } catch (err) {
        setTriedPush(true);
        await refreshSignUpPushStatus();
        showToast(
          err instanceof Error ? err.message : 'Allow notifications in your browser to receive alerts.',
          'info'
        );
      } finally {
        setEnablingPush(false);
      }
    };

    return (
      <MobileShell>
        <main className="flex flex-1 flex-col items-center justify-between px-6 py-8 text-center">
          <div className="pt-2">
            <Logo size="sm" />
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="my-auto flex w-full flex-col items-center space-y-4"
          >
            <Avatar
              src={form.avatarPreviewUrl}
              name={form.displayName}
              size="xl"
              ring
            />

            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F59E0B]">
              <PartyPopper size={17} />
              <span>You&apos;re officially in!</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
              Welcome to Theophilux Connect, {form.displayName}! 🎉
            </h1>

            <p className="max-w-xs text-xs sm:text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              {needsEmailConfirm
                ? 'We sent a confirmation link to your email. Confirm it, then log in to jump right in!'
                : `Repping ${form.county} · @${form.username}`}
            </p>

            {/* Pre-entry Notifications Prompt Card */}
            <div className="w-full rounded-3xl border border-[#EC4899]/25 bg-white dark:bg-[#15151F] p-4 text-left shadow-lg space-y-2.5">
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${
                    isPushAllowed ? 'bg-emerald-500' : 'bg-brand-gradient'
                  }`}
                >
                  {isPushAllowed ? <CheckCircle2 size={20} /> : <BellRing size={20} />}
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-display text-sm font-bold text-[#111118] dark:text-white">
                    {isPushAllowed
                      ? 'Notifications allowed 🔔'
                      : isIframe
                        ? 'Open full window for notifications'
                        : isIosInstall
                          ? 'Enable iPhone notifications'
                          : isDenied
                            ? 'Notifications are blocked in browser'
                            : 'Allow notifications before entering'}
                  </p>
                  <p className="text-xs leading-relaxed text-[#76768C] dark:text-[#9898B0]">
                    {isPushAllowed
                      ? 'You will get instant alerts for texts, likes, comments, follows & matches even when closed.'
                      : isIframe
                        ? 'Your browser hides notification prompts inside the preview frame. Open the full app tab to allow alerts.'
                        : isIosInstall
                          ? 'After entering, tap Share → Add to Home Screen on iPhone so lock-screen alerts can turn on.'
                          : isDenied
                            ? 'Open your browser Site Settings → Notifications → Allow, then tap Check again.'
                            : 'Turn on alerts so you know right away when friends text, like, comment, follow you, or start a tournament.'}
                  </p>
                </div>
              </div>

              {isIframe && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl border border-[#EC4899]/40 bg-[#EC4899]/10 text-xs font-bold text-[#EC4899]"
                >
                  <ExternalLink size={14} />
                  <span>Open full app tab to allow</span>
                </a>
              )}

              {isIosInstall && (
                <p className="rounded-xl bg-black/4 dark:bg-white/6 px-3 py-2 text-[11px] font-medium text-[#525266] dark:text-[#B4B4C7]">
                  <Share size={12} className="inline -mt-0.5 text-[#EC4899]" /> Tap Share →{' '}
                  <span className="font-bold">Add to Home Screen</span>
                </p>
              )}

              {isDenied && (
                <button
                  type="button"
                  onClick={() => void refreshSignUpPushStatus()}
                  className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-2xl border border-black/12 dark:border-white/15 text-xs font-bold cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>I allowed it — check again</span>
                </button>
              )}
            </div>
          </motion.div>

          <div className="w-full space-y-2.5 pt-3">
            {canAskPush ? (
              <>
                <GradientButton loading={enablingPush} onClick={() => void handleAllowAndEnter()}>
                  <span className="inline-flex items-center gap-2">
                    <Bell size={16} />
                    <span>
                      {needsEmailConfirm
                        ? 'Allow notifications & go to log in'
                        : 'Allow notifications & enter app'}
                    </span>
                  </span>
                </GradientButton>
                {triedPush && (
                  <button
                    type="button"
                    onClick={() => navigate(targetRoute, { replace: true })}
                    className="min-h-[40px] w-full text-xs font-semibold text-[#76768C] hover:underline cursor-pointer"
                  >
                    {needsEmailConfirm ? 'Go to log in anyway' : 'Enter app without notifications'}
                  </button>
                )}
              </>
            ) : (
              <GradientButton onClick={() => navigate(targetRoute, { replace: true })}>
                {needsEmailConfirm ? 'Go to log in' : 'Enter the app'}
              </GradientButton>
            )}
          </div>
        </main>
      </MobileShell>
    );
  }

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col px-6 pt-5 pb-8">
        <header className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Go back"
              className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] transition-colors hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#111118] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
            >
              <ArrowLeft size={20} />
            </button>
            <Logo size="sm" showText={false} />
            <Link
              to="/login"
              className="flex min-h-[44px] items-center px-2 text-xs font-semibold text-[#EC4899] hover:underline"
            >
              Log in
            </Link>
          </div>

          <StepProgress currentStep={step} totalSteps={5} stepTitle={STEP_TITLES[step - 1]} />
        </header>

        <main className="mt-6 flex flex-1 flex-col">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1"
            >
              {step === 1 && (
                <SignUpStep1Account form={form} errors={errors} onChange={updateForm} />
              )}
              {step === 2 && (
                <SignUpStep2About
                  form={form}
                  errors={errors}
                  usernameStatus={usernameStatus}
                  onUsernameStatusChange={setUsernameStatus}
                  onChange={updateForm}
                />
              )}
              {step === 3 && (
                <SignUpStep3Relation form={form} error={errors.relation} onChange={updateForm} />
              )}
              {step === 4 && <SignUpStep4Avatar form={form} onChange={updateForm} />}
              {step === 5 && (
                <SignUpStep5Contacts form={form} errors={errors} onChange={updateForm} />
              )}
            </motion.div>
          </AnimatePresence>

          {submitError && (
            <div
              role="alert"
              className="mt-4 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-300"
            >
              {submitError}
            </div>
          )}

          <div className="mt-8 space-y-2.5 pt-2">
            {step < 5 ? (
              <>
                <GradientButton onClick={handleNext}>
                  {step === 4 && !form.avatarBlob ? 'Skip for now' : 'Continue'}
                </GradientButton>
              </>
            ) : (
              <GradientButton onClick={handleSubmit} loading={submitting}>
                Create account
              </GradientButton>
            )}
          </div>
        </main>
      </div>
    </MobileShell>
  );
}
