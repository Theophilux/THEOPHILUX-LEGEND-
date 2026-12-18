import { Compass, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { AssignmentCard } from '../../components/AssignmentCard';
import { GradientButton } from '../../components/GradientButton';
import { SubmitProofSheet } from '../../components/SubmitProofSheet';
import { useToast } from '../../hooks/useToast';
import type { AssignmentItem } from '../../lib/types';

interface ForMeProps {
  assignments: AssignmentItem[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onRespond: (aid: string, accept: boolean) => Promise<void>;
  onSubmitProof: (params: {
    assignment: AssignmentItem;
    note: string;
    photoBlob: Blob | null;
  }) => Promise<void>;
  onBrowseExplore: () => void;
}

export function ForMe({
  assignments,
  loading,
  error,
  onRefresh,
  onRespond,
  onSubmitProof,
  onBrowseExplore,
}: ForMeProps) {
  const { showToast } = useToast();
  const [proofTarget, setProofTarget] = useState<AssignmentItem | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const visibleAssignments = assignments.filter((a) => a.status !== 'declined');

  const handleSubmitProof = async (params: {
    assignment: AssignmentItem;
    note: string;
    photoBlob: Blob | null;
  }) => {
    await onSubmitProof(params);
    setProofTarget(null);
    showToast('Proof sent! Waiting for approval ⏳', 'info');
  };

  return (
    <div className="space-y-3">
      {loading ? (
        <div className="space-y-3 animate-pulse">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-40 rounded-2xl bg-black/8 dark:bg-white/10" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
          <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
          <GradientButton variant="secondary" fullWidth={false} onClick={onRefresh}>
            Try again
          </GradientButton>
        </div>
      ) : visibleAssignments.length === 0 ? (
        <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
            <Compass size={24} />
          </div>
          <p className="font-display text-base font-bold text-[#111118] dark:text-white">
            No dares for you yet 🎯
          </p>
          <p className="text-xs text-[#76768C] dark:text-[#9898B0] leading-relaxed">
            Pick a challenge in Explore and ask a friend to verify you, or wait for a friend to
            dare you!
          </p>
          <div className="pt-1 flex justify-center">
            <GradientButton fullWidth={false} onClick={onBrowseExplore}>
              Browse challenges
            </GradientButton>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleAssignments.map((item) => (
            <AssignmentCard
              key={item.id}
              assignment={item}
              onRespond={onRespond}
              onOpenSubmitProof={(target) => setProofTarget(target)}
              onViewPhoto={(url) => setLightboxUrl(url)}
            />
          ))}
        </div>
      )}

      {/* Submit Proof Sheet */}
      <AnimatePresence>
        {proofTarget && (
          <SubmitProofSheet
            assignment={proofTarget}
            onClose={() => setProofTarget(null)}
            onSubmit={handleSubmitProof}
          />
        )}
      </AnimatePresence>

      {/* Enlarged Proof Lightbox */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Proof photo preview"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close photo"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X size={20} />
          </button>
          <img
            src={lightboxUrl}
            alt="Submitted proof"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
