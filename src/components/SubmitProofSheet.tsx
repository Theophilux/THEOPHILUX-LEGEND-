import { AlertCircle, Camera, Check, ImagePlus, Send, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { compressProofImage, isImageFile, readFileAsObjectOrDataUrl } from '../lib/imageUtils';
import type { AssignmentItem } from '../lib/types';
import { GradientButton } from './GradientButton';

const MAX_NOTE = 300;
const MIN_TEXT_ONLY_NOTE = 5;

interface SubmitProofSheetProps {
  assignment: AssignmentItem;
  onClose: () => void;
  onSubmit: (params: {
    assignment: AssignmentItem;
    note: string;
    photoBlob: Blob | null;
  }) => Promise<void>;
}

export function SubmitProofSheet({ assignment, onClose, onSubmit }: SubmitProofSheetProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [note, setNote] = useState('');
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoKb, setPhotoKb] = useState<number | null>(null);

  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const handlePhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isImageFile(file)) {
      setError('Please pick a JPG, PNG, or WebP photo.');
      return;
    }

    setProcessingPhoto(true);
    setError(null);
    try {
      const { src, revoke } = await readFileAsObjectOrDataUrl(file);
      try {
        const { blob, previewUrl } = await compressProofImage(src);
        if (photoPreview) URL.revokeObjectURL(photoPreview);
        setPhotoBlob(blob);
        setPhotoPreview(previewUrl);
        setPhotoKb(Math.max(1, Math.round(blob.size / 1024)));
      } finally {
        revoke();
      }
    } catch (err) {
      console.error('UPLOAD_ERROR', err);
      setError('Could not prepare that photo. Try another one.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoBlob(null);
    setPhotoPreview(null);
    setPhotoKb(null);
  };

  const trimmedNote = note.trim();
  const hasValidProof = Boolean(photoBlob) || trimmedNote.length >= MIN_TEXT_ONLY_NOTE;

  const handleSubmit = async () => {
    if (submitting || processingPhoto) return;
    if (!hasValidProof) {
      setError('Add a photo or write at least 5 characters');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        assignment,
        note: trimmedNote,
        photoBlob,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send proof right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const reviewerName = assignment.from_name || `@${assignment.from_username}`;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => !submitting && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Submit proof for ${assignment.title}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-[480px] flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-5 py-3.5">
          <div className="min-w-0 pr-3">
            <p className="text-xs font-semibold text-[#EC4899] truncate">
              Sent to {reviewerName} for approval
            </p>
            <h2 className="font-display text-base font-bold truncate text-[#111118] dark:text-white">
              {assignment.title}
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close proof sheet"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <X size={19} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoPick}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoPick}
            className="hidden"
          />

          {assignment.review_note && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-200 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertCircle size={14} />
                <span>
                  Redo requested (Attempt {Math.min(2, Math.max(1, assignment.attempts))} of 2)
                </span>
              </div>
              <p className="leading-relaxed">
                {reviewerName} wrote: &ldquo;{assignment.review_note}&rdquo;
              </p>
            </div>
          )}

          {/* Photo Proof Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#111118] dark:text-white">
                Photo proof gets approved faster 📸
              </span>
              {photoKb && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 tabular-nums">
                  <Check size={12} /> {photoKb} KB
                </span>
              )}
            </div>

            {photoPreview ? (
              <div className="relative overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-black">
                <img
                  src={photoPreview}
                  alt="Proof preview"
                  className="max-h-56 w-full object-cover"
                />
                <div className="absolute right-2 top-2 flex gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => galleryInputRef.current?.click()}
                    aria-label="Change photo"
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black/90 cursor-pointer"
                  >
                    <Camera size={17} />
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleRemovePhoto}
                    aria-label="Remove photo"
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-600/90 text-white hover:bg-rose-600 cursor-pointer"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={processingPhoto || submitting}
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-dashed border-[#EC4899]/40 bg-[#EC4899]/8 px-3 text-xs font-bold text-[#EC4899] hover:bg-[#EC4899]/14 cursor-pointer disabled:opacity-50"
                >
                  <Camera size={17} />
                  <span>{processingPhoto ? 'Preparing...' : 'Take photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={processingPhoto || submitting}
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.03] px-3 text-xs font-bold text-[#525266] dark:text-[#B4B4C7] hover:border-[#EC4899]/60 cursor-pointer disabled:opacity-50"
                >
                  <ImagePlus size={17} className="text-[#7C3AED]" />
                  <span>Pick from gallery</span>
                </button>
              </div>
            )}
          </div>

          {/* Note Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="proof-note" className="font-semibold text-[#111118] dark:text-white">
                {photoBlob ? 'Add a note (optional)' : 'Describe how you did it (min 5 chars)'}
              </label>
              <span className="text-[#76768C] dark:text-[#9898B0] tabular-nums">
                {note.length} / {MAX_NOTE}
              </span>
            </div>
            <textarea
              id="proof-note"
              rows={3}
              maxLength={MAX_NOTE}
              disabled={submitting}
              placeholder="Tell your friend what went down..."
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (error) setError(null);
              }}
              className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 py-3 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none resize-none"
            />
          </div>

          <p className="text-xs text-[#76768C] dark:text-[#9898B0] leading-relaxed">
            XP (+{assignment.xp} + 5 bonus) is awarded once {reviewerName} approves your proof.
          </p>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-300"
            >
              {error}
            </div>
          )}
        </div>

        <div className="border-t border-black/6 dark:border-white/8 px-5 py-4 pb-safe">
          <GradientButton
            onClick={handleSubmit}
            loading={submitting}
            disabled={processingPhoto || submitting || !hasValidProof}
          >
            <span className="inline-flex items-center gap-2">
              <Send size={16} />
              <span>{submitting ? 'Sending proof...' : 'Send proof for approval'}</span>
            </span>
          </GradientButton>
        </div>
      </motion.div>
    </motion.div>
  );
}
