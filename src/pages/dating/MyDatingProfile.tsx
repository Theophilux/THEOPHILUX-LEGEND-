import { Edit3, EyeOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { GradientButton } from '../../components/GradientButton';
import { SwipeCard } from '../../components/SwipeCard';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import type { DatingCandidate, DatingProfile } from '../../lib/types';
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

  const previewCandidate: DatingCandidate = {
    user_id: user?.id ?? 'me',
    username: profile?.username ?? 'you',
    display_name: profile?.display_name ?? 'You',
    age_years: ageYears,
    county: profile?.county ?? null,
    headline: datingProfile.headline,
    about: datingProfile.about,
    interests: datingProfile.interests,
    photos: datingProfile.photos,
    intent: datingProfile.intent,
    avatar_url: profile?.avatar_url ?? null,
    super_liked_me: false,
  };

  const handleTogglePause = async () => {
    if (togglingPause) return;
    const nextActive = !datingProfile.is_active;
    setTogglingPause(true);
    try {
      await onToggleActive(nextActive);
      showToast(
        nextActive
          ? 'Your dating profile is live again 💘'
          : 'Profile paused — hidden from Discover',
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
      showToast('Dating profile deleted.', 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not delete dating profile right now.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col px-4 pt-3 pb-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold">Profile preview</h2>
          <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
            This is how others see your card
          </p>
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-brand-gradient px-4 text-xs font-semibold text-white shadow-brand-glow cursor-pointer"
        >
          <Edit3 size={14} />
          <span>Edit</span>
        </button>
      </div>

      {!datingProfile.is_active && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/12 px-4 py-3 text-xs font-semibold text-amber-500">
          <EyeOff size={16} className="shrink-0" />
          <span>Your profile is paused. You&apos;re hidden from Discover, but your matches remain.</span>
        </div>
      )}

      {/* Live Card Preview */}
      <div className="mx-auto w-full max-w-[360px] aspect-[3/4]">
        <SwipeCard
          candidate={previewCandidate}
          isTop={false}
          readOnly
          onSwipe={() => {}}
        />
      </div>

      {/* Controls */}
      <div className="space-y-3 pt-1">
        <label className="flex min-h-[60px] items-center justify-between gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-4 py-3 cursor-pointer">
          <div className="min-w-0">
            <p className="text-sm font-bold">Pause my dating profile</p>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Hides you from everyone while keeping existing matches
            </p>
          </div>
          <input
            type="checkbox"
            disabled={togglingPause}
            checked={!datingProfile.is_active}
            onChange={handleTogglePause}
            className="h-5 w-5 shrink-0 accent-[#EC4899] cursor-pointer"
          />
        </label>

        <button
          type="button"
          onClick={() => setConfirmDeleteOpen(true)}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-rose-500/35 bg-rose-500/10 px-5 text-sm font-semibold text-rose-500 hover:bg-rose-500/15 cursor-pointer"
        >
          <Trash2 size={16} />
          <span>Delete my dating profile</span>
        </button>
      </div>

      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete dating profile"
          onClick={() => setConfirmDeleteOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl text-center"
          >
            <h3 className="font-display text-lg font-bold">Delete dating profile?</h3>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7] leading-relaxed">
              This removes your dating card and preferences. Your main Theophilux Connect account stays untouched.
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
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
