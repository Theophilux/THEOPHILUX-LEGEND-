import { Edit3, EyeOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { GradientButton } from '../../components/GradientButton';
import { LoungeMemberCard } from '../../components/dating/LoungeMemberCard';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { computeCardStrength, computeLoungeAffinity } from '../../lib/loungeAffinity';
import type { DatingProfile, LoungeMember } from '../../lib/types';
import { calculateAgeFromDob } from '../../lib/validators';

interface MyDatingProfileProps {
  datingProfile: DatingProfile;
  onEdit: () => void;
  onToggleActive: (isActive: boolean) => Promise<void>;
  onDelete: () => Promise<void>;
}

export function MyDatingProfile({
  datingProfile,
  onEdit,
  onToggleActive,
  onDelete,
}: MyDatingProfileProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [togglingPause, setTogglingPause] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const ageCheck = calculateAgeFromDob(profile?.date_of_birth ?? '');
  const ageYears = Math.max(18, ageCheck.valid ? ageCheck.age : 18);

  const previewMember: LoungeMember = {
    user_id: user?.id ?? 'me',
    username: profile?.username ?? 'you',
    display_name: profile?.display_name ?? 'You',
    age_years: ageYears,
    county: profile?.county ?? null,
    bio: profile?.bio ?? null,
    headline: datingProfile.headline || null,
    about: datingProfile.about || null,
    interests: datingProfile.interests,
    photos: datingProfile.photos,
    intent: datingProfile.intent,
    gender: datingProfile.gender,
    avatar_url: profile?.avatar_url ?? null,
    has_dating_profile: true,
    is_verified: Boolean(profile?.is_verified),
    last_seen_at: new Date().toISOString(),
  };

  const previewAffinity = computeLoungeAffinity(
    { county: profile?.county, datingProfile },
    previewMember
  );

  const strength = computeCardStrength(datingProfile);

  const handleTogglePause = async () => {
    if (togglingPause) return;
    const nextActive = !datingProfile.is_active;
    setTogglingPause(true);
    try {
      await onToggleActive(nextActive);
      showToast(
        nextActive
          ? 'Your Lounge card is visible again.'
          : 'Card paused — hidden from the Lounge.',
        'info'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not update visibility right now.',
        'error'
      );
    } finally {
      setTogglingPause(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete();
      setConfirmDeleteOpen(false);
      showToast('Lounge card deleted.', 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not delete your card right now.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col px-4 pt-4 pb-8 space-y-5">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h2 className="font-editorial text-[26px] font-semibold leading-none">
            My Lounge Card
          </h2>
          <p className="mt-1 text-xs text-[#76768C] dark:text-[#9898B0]">
            Preview how you appear to everyone in the Lounge
          </p>
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#111118] dark:bg-[#F3D98B] px-4 text-xs font-semibold text-white dark:text-[#111118] cursor-pointer"
        >
          <Edit3 size={13} />
          <span>Edit</span>
        </button>
      </div>

      {/* Real Card Strength Meter */}
      <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#111118] dark:text-[#F5F3EE]">
            Card strength
          </span>
          <span className="font-semibold text-[#B8860B] dark:text-[#F3D98B] tabular-nums">
            {strength.percent}%
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#BE123C] transition-all duration-500"
            style={{ width: `${strength.percent}%` }}
          />
        </div>
        {strength.tips.length > 0 && (
          <p className="text-[11px] text-[#76768C] dark:text-[#A8A8C0]">
            Next: {strength.tips[0]}
          </p>
        )}
      </div>

      {!datingProfile.is_active && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
          <EyeOff size={15} className="shrink-0" />
          <span>Your card is paused. Unpause below whenever you are ready to meet again.</span>
        </div>
      )}

      <LoungeMemberCard
        member={previewMember}
        affinity={{ ...previewAffinity, score: null }}
        presence={{ isActiveNow: true, label: 'Preview' }}
        mode="spotlight"
        onOpenDossier={() => {}}
        onChat={() => {}}
        onWave={() => {}}
      />

      <div className="space-y-3 pt-1">
        <label className="flex min-h-[60px] items-center justify-between gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] px-4 py-3 cursor-pointer">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Pause my Lounge card</p>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Temporarily hides you from the Open Lounge directory
            </p>
          </div>
          <input
            type="checkbox"
            disabled={togglingPause}
            checked={!datingProfile.is_active}
            onChange={handleTogglePause}
            className="h-5 w-5 shrink-0 accent-[#BE123C] cursor-pointer"
          />
        </label>

        <button
          type="button"
          onClick={() => setConfirmDeleteOpen(true)}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-rose-500/35 bg-rose-500/8 px-5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/14 cursor-pointer"
        >
          <Trash2 size={15} />
          <span>Delete my Lounge card</span>
        </button>
      </div>

      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete Lounge card"
          onClick={() => setConfirmDeleteOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-3xl border border-white/12 bg-white dark:bg-[#14141D] p-5 space-y-4 shadow-2xl text-center"
          >
            <h3 className="font-editorial text-2xl font-semibold">Delete Lounge card?</h3>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7] leading-relaxed">
              This removes your photos, headline, and interests from the Lounge. Your main Theophilux Connect account remains untouched.
            </p>
            <div className="flex gap-2.5">
              <GradientButton
                variant="secondary"
                disabled={deleting}
                onClick={() => setConfirmDeleteOpen(false)}
              >
                Cancel
              </GradientButton>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-[48px] w-full rounded-full bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-500 cursor-pointer disabled:opacity-60"
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
