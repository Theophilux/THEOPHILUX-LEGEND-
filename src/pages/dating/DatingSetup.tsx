import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { GradientButton } from '../../components/GradientButton';
import { StepProgress } from '../../components/StepProgress';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  DATING_INTENT_OPTIONS,
  DATING_INTERESTS,
  DATING_RULES,
} from '../../lib/datingConstants';
import { compressChatImage, isImageFile, readFileAsObjectOrDataUrl } from '../../lib/imageUtils';
import { MediaUploadError, uploadMedia } from '../../lib/mediaUpload';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { DatingGender, DatingIntent, DatingProfile } from '../../lib/types';

interface DatingSetupProps {
  existingProfile?: DatingProfile | null;
  initialStep?: number;
  onSaved: (saved: DatingProfile) => void;
  onCancel?: () => void;
}

export function DatingSetup({
  existingProfile = null,
  initialStep = 1,
  onSaved,
  onCancel,
}: DatingSetupProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isEditing = Boolean(existingProfile);
  const [phase, setPhase] = useState<'welcome' | 'wizard'>(isEditing ? 'wizard' : 'welcome');
  const [agreedRules, setAgreedRules] = useState(isEditing);
  const [step, setStep] = useState(Math.min(3, Math.max(1, initialStep)));

  const [gender, setGender] = useState<DatingGender>(existingProfile?.gender ?? 'man');
  const [intent, setIntent] = useState<DatingIntent>(
    existingProfile?.intent ?? 'relationship'
  );
  const [photos, setPhotos] = useState<string[]>(
    existingProfile?.photos?.length
      ? existingProfile.photos
      : profile?.avatar_url
        ? [profile.avatar_url]
        : []
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [headline, setHeadline] = useState(existingProfile?.headline ?? '');
  const [about, setAbout] = useState(existingProfile?.about ?? '');
  const [interests, setInterests] = useState<string[]>(existingProfile?.interests ?? []);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0 || !user || !isSupabaseConfigured) return;

    const remainingSlots = 6 - photos.length;
    if (remainingSlots <= 0) {
      showToast('Maximum 6 photos allowed.', 'info');
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    setUploadingPhoto(true);
    setError(null);

    try {
      const uploadedUrls: string[] = [];
      for (let i = 0; i < toProcess.length; i += 1) {
        const file = toProcess[i];
        if (!isImageFile(file)) continue;

        const { src, revoke } = await readFileAsObjectOrDataUrl(file);
        try {
          const { blob, previewUrl } = await compressChatImage(src);
          URL.revokeObjectURL(previewUrl);

          const publicUrl = await uploadMedia(blob, 'dating_photo', undefined, {
            fileName: `lounge-${i}.jpg`,
          });
          uploadedUrls.push(publicUrl);
        } finally {
          revoke();
        }
      }

      if (uploadedUrls.length > 0) {
        setPhotos((prev) => [...prev, ...uploadedUrls].slice(0, 6));
      }
    } catch (err) {
      setError(
        err instanceof MediaUploadError
          ? err.message
          : 'Could not upload photo right now. Check your connection and try again.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const movePhoto = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= photos.length || fromIdx === toIdx) return;
    setPhotos((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const removePhoto = (idx: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const toggleInterest = (chip: string) => {
    setInterests((prev) => {
      if (prev.includes(chip)) return prev.filter((c) => c !== chip);
      if (prev.length >= 8) {
        showToast('Pick up to 8 interests max.', 'info');
        return prev;
      }
      return [...prev, chip];
    });
  };

  const handleNext = () => {
    setError(null);
    if (step === 2 && photos.length < 1) {
      setError('Add at least 1 photo so members can recognize you.');
      return;
    }
    setStep((s) => Math.min(3, s + 1));
  };

  const handleSave = async () => {
    if (!user || !isSupabaseConfigured || saving) return;
    if (photos.length < 1) {
      setError('Please add at least 1 photo before saving.');
      setStep(2);
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payload: DatingProfile = {
        user_id: user.id,
        is_active: existingProfile?.is_active ?? true,
        gender,
        // Open Lounge mode: everyone is open to meet everyone
        show_me: ['man', 'woman'],
        intent,
        headline: headline.trim().slice(0, 80),
        about: about.trim().slice(0, 400),
        interests,
        photos,
        min_age: 18,
        max_age: 60,
        same_county_only: false,
      };

      const { data, error: upsertErr } = await supabase
        .from('dating_profiles')
        .upsert(payload, { onConflict: 'user_id' })
        .select()
        .single();

      if (upsertErr) throw upsertErr;

      showToast(isEditing ? 'Lounge card updated.' : 'Your Lounge card is live.', 'success');
      onSaved((data as DatingProfile) ?? payload);
    } catch {
      setError('Could not save your Lounge card right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (phase === 'welcome') {
    return (
      <div className="flex flex-1 flex-col px-5 py-6 space-y-6">
        <div className="space-y-2 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B8860B] dark:text-[#F3D98B]">
            Theophilux Lounge
          </p>
          <h2 className="font-editorial text-[34px] font-semibold leading-none text-balance">
            Create your Lounge Card
          </h2>
          <p className="text-sm text-[#525266] dark:text-[#B4B4C7] max-w-[320px] mx-auto leading-relaxed">
            Matching is turned off for now — everyone 18+ can meet and message openly. Add a card to stand out and unlock Affinity scores.
          </p>
        </div>

        <div className="divide-y divide-black/6 dark:divide-white/8 overflow-hidden rounded-[22px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D]">
          {DATING_RULES.map((rule) => (
            <div key={rule.title} className="flex items-start gap-3 px-4 py-3.5">
              <span className="text-lg leading-none pt-0.5" aria-hidden="true">
                {rule.emoji}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{rule.title}</p>
                <p className="text-xs text-[#525266] dark:text-[#A8A8C0] leading-relaxed">
                  {rule.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        <label className="flex min-h-[48px] items-start gap-3 rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/8 p-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={agreedRules}
            onChange={(e) => setAgreedRules(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#B8860B]"
          />
          <span className="text-xs font-medium leading-relaxed text-[#111118] dark:text-[#F5F5FA]">
            I am 18 or older and I agree to keep Theophilux Lounge respectful and safe.
          </span>
        </label>

        <div className="mt-auto space-y-2">
          <button
            type="button"
            disabled={!agreedRules}
            onClick={() => setPhase('wizard')}
            className="min-h-[48px] w-full rounded-full lounge-cta text-sm font-semibold text-white transition-all disabled:opacity-45 cursor-pointer"
          >
            Continue
          </button>
          {onCancel && (
            <GradientButton variant="secondary" onClick={onCancel}>
              Back to Lounge
            </GradientButton>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col px-5 py-4 space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (step > 1) setStep((s) => s - 1);
            else if (!isEditing) setPhase('welcome');
            else onCancel?.();
          }}
          aria-label="Go back"
          className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <StepProgress currentStep={step} totalSteps={3} />
        </div>
      </div>

      {/* Step 1: Identity & Intent */}
      {step === 1 && (
        <div className="flex-1 space-y-6">
          <div className="space-y-1">
            <h2 className="font-editorial text-[30px] font-semibold leading-tight">
              Introduce yourself
            </h2>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Everyone in the Lounge can meet everyone — these details simply help people know your vibe.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#76768C]">
              I am a
            </p>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { value: 'woman', label: 'Woman' },
                  { value: 'man', label: 'Man' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setGender(opt.value)}
                  className={`min-h-[52px] rounded-2xl border text-sm font-semibold transition-all cursor-pointer ${
                    gender === opt.value
                      ? 'border-[#D4AF37]/70 bg-[#111118] text-[#F3D98B] dark:bg-[#F3D98B] dark:text-[#111118]'
                      : 'border-black/10 dark:border-white/12 bg-white dark:bg-[#14141D]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#76768C]">
              What brings you here
            </p>
            <div className="space-y-2">
              {DATING_INTENT_OPTIONS.map((opt) => {
                const selected = intent === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setIntent(opt.value)}
                    className={`flex min-h-[64px] w-full items-center gap-3.5 rounded-2xl border px-4 py-3 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#D4AF37]/70 bg-[#D4AF37]/10'
                        : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#14141D]'
                    }`}
                  >
                    <span className="text-xl leading-none" aria-hidden="true">
                      {opt.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{opt.label}</p>
                      <p className="text-xs text-[#525266] dark:text-[#A8A8C0]">{opt.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Photos (1 to 6) */}
      {step === 2 && (
        <div className="flex-1 space-y-4">
          <div className="space-y-1">
            <h2 className="font-editorial text-[30px] font-semibold leading-tight">
              Your portraits
            </h2>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Add 1 to 6 clear photos. The first portrait appears as your Lounge cover.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handlePhotoUpload}
            className="hidden"
          />

          <div className="grid grid-cols-3 gap-2.5">
            {photos.map((url, idx) => (
              <div
                key={`${url}-${idx}`}
                className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-black/10"
              >
                <img
                  src={url}
                  alt={`Portrait ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                {idx === 0 && (
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-[#F3D98B] backdrop-blur-sm">
                    Cover
                  </span>
                )}
                <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => movePhoto(idx, idx - 1)}
                        aria-label="Move photo earlier"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white cursor-pointer"
                      >
                        <ChevronLeft size={14} />
                      </button>
                    )}
                    {idx < photos.length - 1 && (
                      <button
                        type="button"
                        onClick={() => movePhoto(idx, idx + 1)}
                        aria-label="Move photo later"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white cursor-pointer"
                      >
                        <ChevronRight size={14} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removePhoto(idx)}
                    aria-label="Remove photo"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-600/90 text-white cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}

            {photos.length < 6 && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="flex aspect-[3/4] flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-black/20 dark:border-white/20 bg-white dark:bg-[#14141D] text-xs font-medium text-[#76768C] hover:border-[#D4AF37]/70 cursor-pointer"
              >
                {uploadingPhoto ? (
                  <Loader2 size={20} className="animate-spin text-[#D4AF37]" />
                ) : (
                  <ImagePlus size={20} className="text-[#B8860B] dark:text-[#F3D98B]" />
                )}
                <span>{uploadingPhoto ? 'Uploading…' : 'Add photo'}</span>
              </button>
            )}
          </div>

          <p className="text-xs text-[#76768C] tabular-nums">{photos.length} / 6 portraits added</p>
        </div>
      )}

      {/* Step 3: Headline, About & Interests */}
      {step === 3 && (
        <div className="flex-1 space-y-4">
          <div className="space-y-1">
            <h2 className="font-editorial text-[30px] font-semibold leading-tight">
              Your story &amp; interests
            </h2>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Shared interests power honest Affinity percentages across the Lounge.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="lounge-headline" className="font-semibold">
                Headline
              </label>
              <span className="text-[#76768C] tabular-nums">{headline.length} / 80</span>
            </div>
            <input
              id="lounge-headline"
              type="text"
              maxLength={80}
              placeholder="e.g. Good conversation, weekend coffee, live music"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#14141D] px-4 text-sm focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="lounge-about" className="font-semibold">
                About you
              </label>
              <span className="text-[#76768C] tabular-nums">{about.length} / 400</span>
            </div>
            <textarea
              id="lounge-about"
              rows={3}
              maxLength={400}
              placeholder="Share what you enjoy and what kind of connection feels right…"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#14141D] px-4 py-3 text-sm focus:border-[#D4AF37] focus:outline-none resize-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Interests (up to 8)</span>
              <span className="font-semibold text-[#B8860B] dark:text-[#F3D98B] tabular-nums">
                {interests.length} / 8
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {DATING_INTERESTS.map((chip) => {
                const selected = interests.includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleInterest(chip)}
                    className={`min-h-[38px] rounded-full px-3.5 text-xs font-medium transition-all cursor-pointer ${
                      selected
                        ? 'border border-[#D4AF37]/70 bg-[#111118] text-[#F3D98B] dark:bg-[#F3D98B] dark:text-[#111118]'
                        : 'border border-black/10 dark:border-white/10 bg-white dark:bg-[#14141D] text-[#525266] dark:text-[#B4B4C7]'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <div className="flex gap-2.5 pt-2">
        {onCancel && (
          <GradientButton variant="secondary" onClick={onCancel}>
            Cancel
          </GradientButton>
        )}
        {step < 3 ? (
          <button
            type="button"
            disabled={uploadingPhoto}
            onClick={handleNext}
            className="min-h-[48px] w-full rounded-full lounge-cta text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            Continue
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full lounge-cta text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
          >
            {saving && <Loader2 size={15} className="animate-spin" />}
            <span>{isEditing ? 'Save Lounge Card' : 'Publish Lounge Card'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
