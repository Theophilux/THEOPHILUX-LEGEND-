import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  ImagePlus,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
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

type ShowMeChoice = 'men' | 'women' | 'both';

function deriveShowMeChoice(arr: DatingGender[] | undefined): ShowMeChoice {
  if (!arr || arr.length === 0) return 'both';
  const hasMan = arr.includes('man');
  const hasWoman = arr.includes('woman');
  if (hasMan && hasWoman) return 'both';
  return hasWoman ? 'women' : 'men';
}

function showMeChoiceToArray(choice: ShowMeChoice): DatingGender[] {
  if (choice === 'men') return ['man'];
  if (choice === 'women') return ['woman'];
  return ['man', 'woman'];
}

export function DatingSetup({
  existingProfile = null,
  initialStep = 1,
  onSaved,
  onCancel,
}: DatingSetupProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isEditing = Boolean(existingProfile);
  const [phase, setPhase] = useState<'welcome' | 'wizard'>(isEditing ? 'wizard' : 'welcome');
  const [agreedRules, setAgreedRules] = useState(isEditing);
  const [step, setStep] = useState(Math.min(5, Math.max(1, initialStep)));

  const [gender, setGender] = useState<DatingGender>(existingProfile?.gender ?? 'man');
  const [showMe, setShowMe] = useState<ShowMeChoice>(
    deriveShowMeChoice(existingProfile?.show_me)
  );
  const [intent, setIntent] = useState<DatingIntent>(
    existingProfile?.intent ?? 'relationship'
  );
  const [photos, setPhotos] = useState<string[]>(existingProfile?.photos ?? []);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const [headline, setHeadline] = useState(existingProfile?.headline ?? '');
  const [about, setAbout] = useState(existingProfile?.about ?? '');
  const [interests, setInterests] = useState<string[]>(existingProfile?.interests ?? []);

  const [minAge, setMinAge] = useState(existingProfile?.min_age ?? 18);
  const [maxAge, setMaxAge] = useState(existingProfile?.max_age ?? 35);
  const [sameCountyOnly, setSameCountyOnly] = useState(
    existingProfile?.same_county_only ?? false
  );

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
            fileName: `dating-${i}.jpg`,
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
      console.error('UPLOAD_ERROR', err);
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

  const handleDragStart = (idx: number) => {
    setDragIndex(idx);
  };

  const handleDrop = (targetIdx: number, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (dragIndex !== null) {
      movePhoto(dragIndex, targetIdx);
    }
    setDragIndex(null);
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

  const handleNextStep = () => {
    setError(null);
    if (step === 3 && photos.length < 2) {
      setError('Add at least 2 photos so people can see your vibe.');
      return;
    }
    if (step === 4 && headline.trim().length === 0) {
      setError('Write a short headline (up to 80 characters).');
      return;
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const handleSave = async () => {
    if (!user || !isSupabaseConfigured || saving) return;
    if (photos.length < 2) {
      setError('Please add at least 2 photos before saving.');
      setStep(3);
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payload: DatingProfile = {
        user_id: user.id,
        is_active: existingProfile?.is_active ?? true,
        gender,
        show_me: showMeChoiceToArray(showMe),
        intent,
        headline: headline.trim().slice(0, 80),
        about: about.trim().slice(0, 400),
        interests,
        photos,
        min_age: Math.max(18, Math.min(minAge, maxAge)),
        max_age: Math.min(60, Math.max(minAge, maxAge)),
        same_county_only: sameCountyOnly,
      };

      const { data, error: upsertErr } = await supabase
        .from('dating_profiles')
        .upsert(payload, { onConflict: 'user_id' })
        .select()
        .single();

      if (upsertErr) throw upsertErr;

      showToast(isEditing ? 'Dating profile updated! 💘' : 'Welcome to Dating! 💘', 'success');
      onSaved((data as DatingProfile) ?? payload);
    } catch {
      setError('Could not save your dating profile right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (phase === 'welcome') {
    return (
      <div className="flex flex-1 flex-col px-5 py-6 space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-gradient text-3xl text-white shadow-brand-glow">
            💘
          </div>
          <h1 className="font-display text-2xl font-extrabold text-balance">
            Date smart on Theophilux Connect 💘
          </h1>
          <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
            Real Kenyan vibes, verified 18+ community. Follow the house rules before you start.
          </p>
        </div>

        <div className="space-y-2.5">
          {DATING_RULES.map((rule) => (
            <div
              key={rule.title}
              className="flex items-start gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5"
            >
              <span className="text-xl leading-none pt-0.5" aria-hidden="true">
                {rule.emoji}
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold">{rule.title}</p>
                <p className="text-xs text-[#525266] dark:text-[#B4B4C7] leading-relaxed">
                  {rule.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        <label className="flex min-h-[48px] items-start gap-3 rounded-2xl border border-[#EC4899]/35 bg-[#EC4899]/8 p-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={agreedRules}
            onChange={(e) => setAgreedRules(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#EC4899]"
          />
          <span className="text-xs font-semibold leading-relaxed text-[#111118] dark:text-[#F5F5FA]">
            I am 18 or older and I agree to the Dating Rules
          </span>
        </label>

        <div className="mt-auto space-y-2">
          <GradientButton disabled={!agreedRules} onClick={() => setPhase('wizard')}>
            Get started
          </GradientButton>
          {onCancel && (
            <GradientButton variant="secondary" onClick={onCancel}>
              Not now
            </GradientButton>
          )}
        </div>
      </div>
    );
  }

  const minPercent = ((minAge - 18) / (60 - 18)) * 100;
  const maxPercent = ((maxAge - 18) / (60 - 18)) * 100;

  return (
    <div className="flex flex-1 flex-col px-5 py-4 space-y-5">
      {/* Wizard Top Bar */}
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
          <StepProgress currentStep={step} totalSteps={5} />
        </div>
      </div>

      {/* Step 1: Gender & Show Me */}
      {step === 1 && (
        <div className="flex-1 space-y-6">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold">Who are you &amp; who do you want to see?</h2>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              You can update this anytime in your preferences.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#76768C]">I am a</p>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { value: 'man', label: 'Man' },
                  { value: 'woman', label: 'Woman' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setGender(opt.value)}
                  className={`min-h-[52px] rounded-2xl border text-sm font-bold transition-all cursor-pointer ${
                    gender === opt.value
                      ? 'border-[#EC4899] bg-brand-gradient text-white shadow-brand-glow'
                      : 'border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#76768C]">Show me</p>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { value: 'men', label: 'Men' },
                  { value: 'women', label: 'Women' },
                  { value: 'both', label: 'Both' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setShowMe(opt.value)}
                  className={`min-h-[52px] rounded-2xl border text-sm font-bold transition-all cursor-pointer ${
                    showMe === opt.value
                      ? 'border-[#EC4899] bg-brand-gradient text-white shadow-brand-glow'
                      : 'border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Looking For */}
      {step === 2 && (
        <div className="flex-1 space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold">What are you looking for?</h2>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Be upfront so you match with people on the same page.
            </p>
          </div>

          <div className="space-y-2.5">
            {DATING_INTENT_OPTIONS.map((opt) => {
              const selected = intent === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setIntent(opt.value)}
                  className={`flex min-h-[68px] w-full items-center gap-3.5 rounded-2xl border px-4 py-3 text-left transition-all cursor-pointer ${
                    selected
                      ? 'border-[#EC4899] bg-[#EC4899]/12 dark:bg-[#EC4899]/15'
                      : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F]'
                  }`}
                >
                  <span className="text-2xl leading-none" aria-hidden="true">
                    {opt.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-bold">{opt.label}</p>
                    <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">{opt.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 3: Photos (2 to 6, drag or tap arrows to reorder) */}
      {step === 3 && (
        <div className="flex-1 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold">Add your best photos 📸</h2>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Add 2 to 6 photos (under 600 KB each). Drag or use arrows to reorder — the first is your main photo.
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
                draggable
                onDragStart={() => handleDragStart(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => handleDrop(idx, e)}
                className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-black/10 group"
              >
                <img
                  src={url}
                  alt={`Dating photo ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />

                {idx === 0 && (
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-brand-gradient px-2 py-0.5 text-[10px] font-bold text-white shadow">
                    Main
                  </span>
                )}

                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white"
                >
                  <GripVertical size={12} />
                </span>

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
                    aria-label="Delete photo"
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
                className="flex aspect-[3/4] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-black/15 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.03] text-xs font-semibold text-[#76768C] hover:border-[#EC4899]/60 cursor-pointer"
              >
                {uploadingPhoto ? (
                  <Loader2 size={22} className="animate-spin text-[#EC4899]" />
                ) : (
                  <ImagePlus size={22} className="text-[#EC4899]" />
                )}
                <span>{uploadingPhoto ? 'Adding...' : 'Add photo'}</span>
              </button>
            )}
          </div>

          <p className="text-xs font-medium text-[#76768C] dark:text-[#9898B0] tabular-nums">
            {photos.length} / 6 added (minimum 2 required)
          </p>
        </div>
      )}

      {/* Step 4: Headline, About, Interests */}
      {step === 4 && (
        <div className="flex-1 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold">Show off your personality ✨</h2>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="dating-headline" className="font-semibold">
                Headline
              </label>
              <span className="text-[#76768C] tabular-nums">{headline.length} / 80</span>
            </div>
            <input
              id="dating-headline"
              type="text"
              maxLength={80}
              placeholder="e.g. Coffee lover who makes fire ugali 🔥"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="dating-about" className="font-semibold">
                About me
              </label>
              <span className="text-[#76768C] tabular-nums">{about.length} / 400</span>
            </div>
            <textarea
              id="dating-about"
              rows={3}
              maxLength={400}
              placeholder="A little about your vibe, weekends, and green flags..."
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 py-3 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Interests (pick up to 8)</span>
              <span className="text-[#EC4899] font-bold tabular-nums">{interests.length} / 8</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {DATING_INTERESTS.map((chip) => {
                const selected = interests.includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleInterest(chip)}
                    className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold transition-all cursor-pointer ${
                      selected
                        ? 'bg-brand-gradient text-white shadow-sm'
                        : 'border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7]'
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

      {/* Step 5: Preferences (Age Range Dual Slider + Same County Toggle) */}
      {step === 5 && (
        <div className="flex-1 space-y-6">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold">Your match preferences 🎯</h2>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Choose who appears in your Discover stack.
            </p>
          </div>

          <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Age range</span>
              <span className="font-display text-base font-extrabold text-[#EC4899] tabular-nums">
                {minAge} – {maxAge}
              </span>
            </div>

            {/* Dual-handle slider */}
            <div className="relative flex h-8 items-center">
              <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10" />
              <div
                className="absolute h-2 rounded-full bg-brand-gradient"
                style={{
                  left: `${minPercent}%`,
                  width: `${Math.max(0, maxPercent - minPercent)}%`,
                }}
              />
              <input
                type="range"
                aria-label="Minimum age"
                min={18}
                max={60}
                value={minAge}
                onChange={(e) => {
                  const val = Math.min(Number(e.target.value), maxAge);
                  setMinAge(Math.max(18, val));
                }}
                className="pointer-events-none absolute inset-0 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#EC4899] [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-pointer"
              />
              <input
                type="range"
                aria-label="Maximum age"
                min={18}
                max={60}
                value={maxAge}
                onChange={(e) => {
                  const val = Math.max(Number(e.target.value), minAge);
                  setMaxAge(Math.min(60, val));
                }}
                className="pointer-events-none absolute inset-0 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#7C3AED] [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-pointer"
              />
            </div>

            <div className="flex justify-between text-[11px] text-[#76768C] tabular-nums">
              <span>18</span>
              <span>60</span>
            </div>
          </div>

          <label className="flex min-h-[60px] items-center justify-between gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-4 py-3 cursor-pointer">
            <div className="min-w-0">
              <p className="text-sm font-bold">Only show people in my county</p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                Prioritize matches close to you
              </p>
            </div>
            <input
              type="checkbox"
              checked={sameCountyOnly}
              onChange={(e) => setSameCountyOnly(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-[#EC4899] cursor-pointer"
            />
          </label>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <div className="pt-2 flex gap-2.5">
        {onCancel && (
          <GradientButton variant="secondary" onClick={onCancel}>
            Cancel
          </GradientButton>
        )}
        {step < 5 ? (
          <GradientButton onClick={handleNextStep} disabled={uploadingPhoto}>
            Continue
          </GradientButton>
        ) : (
          <GradientButton onClick={handleSave} loading={saving}>
            {isEditing ? 'Save changes' : 'Start discovering 💘'}
          </GradientButton>
        )}
      </div>
    </div>
  );
}
