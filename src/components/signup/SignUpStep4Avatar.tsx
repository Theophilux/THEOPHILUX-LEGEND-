import { Camera, ImagePlus, Trash2, ZoomIn } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { cropAndCompressSquareAvatar, isImageFile } from '../../lib/imageUtils';
import type { SignUpFormData } from '../../lib/types';
import { Avatar } from '../Avatar';
import { GradientButton } from '../GradientButton';

interface Props {
  form: SignUpFormData;
  onChange: (patch: Partial<SignUpFormData>) => void;
}

export function SignUpStep4Avatar({ form, onChange }: Props) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [rawImageSrc, setRawImageSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [compressedKb, setCompressedKb] = useState<number | null>(null);

  const handleFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isImageFile(file)) {
      setFileError('Please pick a JPG, PNG, or WebP image.');
      return;
    }

    setFileError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawImageSrc(reader.result);
        setZoom(1);
        setOffsetX(0);
        setOffsetY(0);
      }
    };
    reader.onerror = () => {
      setFileError('Could not read that photo. Please try another one.');
    };
    reader.readAsDataURL(file);
  };

  const handleApplyCrop = async () => {
    if (!rawImageSrc) return;
    setProcessing(true);
    setFileError(null);
    try {
      const { blob, previewUrl } = await cropAndCompressSquareAvatar(rawImageSrc, {
        zoom,
        offsetX,
        offsetY,
      });
      if (form.avatarPreviewUrl) {
        URL.revokeObjectURL(form.avatarPreviewUrl);
      }
      setCompressedKb(Math.max(1, Math.round(blob.size / 1024)));
      onChange({ avatarBlob: blob, avatarPreviewUrl: previewUrl });
      setRawImageSrc(null);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Failed to crop image.');
    } finally {
      setProcessing(false);
    }
  };

  const handleClearPhoto = () => {
    if (form.avatarPreviewUrl) {
      URL.revokeObjectURL(form.avatarPreviewUrl);
    }
    setCompressedKb(null);
    onChange({ avatarBlob: null, avatarPreviewUrl: null });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Show your face (or vibe) 📸
        </h1>
        <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
          Add a profile pic so friends spot you fast, or skip and rock your gradient initials.
        </p>
      </div>

      {/* Hidden inputs for camera & gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        className="hidden"
      />

      {rawImageSrc ? (
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] p-5 space-y-4">
          <p className="text-center text-sm font-semibold">Adjust your square crop</p>

          <div className="mx-auto relative h-56 w-56 overflow-hidden rounded-full border-2 border-[#EC4899] bg-[#0B0B12] shadow-brand-glow">
            <img
              src={rawImageSrc}
              alt="Crop preview"
              className="h-full w-full object-cover select-none pointer-events-none"
              style={{
                transform: `scale(${zoom}) translate(${offsetX * 18}%, ${offsetY * 18}%)`,
              }}
            />
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-center gap-3 text-xs text-[#525266] dark:text-[#B4B4C7]">
              <ZoomIn size={15} className="shrink-0" />
              <span className="w-12 shrink-0 font-medium">Zoom</span>
              <input
                type="range"
                min={1}
                max={2.4}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-[#EC4899]"
              />
            </label>

            <label className="flex items-center gap-3 text-xs text-[#525266] dark:text-[#B4B4C7]">
              <span className="w-16 shrink-0 pl-5 font-medium">Left/Right</span>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={offsetX}
                onChange={(e) => setOffsetX(Number(e.target.value))}
                className="w-full accent-[#EC4899]"
              />
            </label>

            <label className="flex items-center gap-3 text-xs text-[#525266] dark:text-[#B4B4C7]">
              <span className="w-16 shrink-0 pl-5 font-medium">Up/Down</span>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={offsetY}
                onChange={(e) => setOffsetY(Number(e.target.value))}
                className="w-full accent-[#EC4899]"
              />
            </label>
          </div>

          <div className="flex gap-2.5 pt-2">
            <GradientButton
              variant="secondary"
              onClick={() => setRawImageSrc(null)}
              disabled={processing}
            >
              Cancel
            </GradientButton>
            <GradientButton onClick={handleApplyCrop} loading={processing}>
              Save photo
            </GradientButton>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-6 flex flex-col items-center gap-5">
          <Avatar
            src={form.avatarPreviewUrl}
            name={form.displayName || form.username || 'TC'}
            size="xl"
            ring
          />

          <div className="text-center space-y-1">
            <p className="text-sm font-semibold">
              {form.avatarPreviewUrl ? 'Looking sharp! 🔥' : 'Default gradient avatar'}
            </p>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              {compressedKb
                ? `Square cropped · ${compressedKb} KB (under 500 KB limit)`
                : 'Auto-cropped to square & compressed under 500 KB'}
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] px-4 py-2.5 text-sm font-semibold transition-colors hover:border-[#EC4899]/60 active:scale-[0.98] cursor-pointer"
            >
              <Camera size={17} className="text-[#EC4899]" />
              <span>Take photo</span>
            </button>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] px-4 py-2.5 text-sm font-semibold transition-colors hover:border-[#7C3AED]/60 active:scale-[0.98] cursor-pointer"
            >
              <ImagePlus size={17} className="text-[#7C3AED]" />
              <span>Choose from gallery</span>
            </button>
          </div>

          {form.avatarPreviewUrl && (
            <button
              type="button"
              onClick={handleClearPhoto}
              className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
            >
              <Trash2 size={14} />
              <span>Remove photo & use initials</span>
            </button>
          )}
        </div>
      )}

      {fileError && (
        <p className="text-xs font-medium text-rose-500 dark:text-rose-400" role="alert">
          {fileError}
        </p>
      )}
    </div>
  );
}
