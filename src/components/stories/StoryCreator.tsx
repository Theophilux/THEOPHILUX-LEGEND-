import {
  BarChart2,
  Camera,
  Check,
  Image as ImageIcon,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  Smile,
  Star,
  Trash2,
  Type,
  Users,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useIsAdmin } from '../../hooks/useIsAdmin';
import { useMusicStatus } from '../../hooks/useMusicStatus';
import { useToast } from '../../hooks/useToast';
import {
  pauseCurrentMusic,
  startAudioSegment,
  stopAllMusic,
  subscribeAudioPlayback,
} from '../../lib/audioPreview';
import { compressCanvasToBudget, isImageFile, loadImageElement } from '../../lib/imageUtils';
import { extractUploadErrorDetails, MediaUploadError, uploadMedia } from '../../lib/mediaUpload';
import { upsertStoryMusic, type MusicSelectionDraft } from '../../lib/music';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { StoryAudience } from '../../lib/types';
import { GradientButton } from '../GradientButton';
import { MusicPicker } from '../music/MusicPicker';
import { CloseFriendsManager } from './CloseFriendsManager';

interface StoryCreatorProps {
  open: boolean;
  onClose: () => void;
  onPublished?: () => void;
}

interface PlacedSticker {
  id: string;
  emoji: string;
  xPct: number; // 0 to 100
  yPct: number; // 0 to 100
  size: number; // px relative to preview (~36-96)
}

const STORY_GRADIENTS = [
  { id: 'brand', label: 'Theophilux', from: '#7C3AED', via: '#EC4899', to: '#F59E0B' },
  { id: 'nairobi', label: 'Nairobi Neon', from: '#311042', via: '#A21CAF', to: '#22D3EE' },
  { id: 'coastline', label: 'Coastline', from: '#0F766E', via: '#0EA5E9', to: '#38BDF8' },
  { id: 'sunset', label: 'Sunset', from: '#F97316', via: '#EF4444', to: '#DB2777' },
  { id: 'ocean', label: 'Ocean', from: '#0EA5E9', via: '#2563EB', to: '#4F46E5' },
  { id: 'emerald', label: 'Emerald', from: '#10B981', via: '#059669', to: '#0F766E' },
  { id: 'midnight', label: 'Midnight', from: '#1E1B4B', via: '#312E81', to: '#0F172A' },
  { id: 'berry', label: 'Berry', from: '#9333EA', via: '#C026D3', to: '#F43F5E' },
  { id: 'gold', label: 'Gold', from: '#F59E0B', via: '#D97706', to: '#B45309' },
  { id: 'obsidian', label: 'Classic', from: '#18181B', via: '#27272A', to: '#09090B' },
] as const;

const STORY_FONTS = [
  { id: 'modern', label: 'Modern', cssClass: 'font-sans font-bold', canvasFont: '700 62px "Plus Jakarta Sans", sans-serif' },
  { id: 'display', label: 'Bold', cssClass: 'font-display font-extrabold tracking-tight', canvasFont: '800 66px "Poppins", sans-serif' },
  { id: 'serif', label: 'Editorial', cssClass: 'font-serif italic font-semibold', canvasFont: 'italic 600 62px Georgia, serif' },
  { id: 'mono', label: 'Typewriter', cssClass: 'font-mono font-bold', canvasFont: '700 54px monospace' },
] as const;

const STORY_FRAMES = [
  { id: 'none', label: 'Clean', borderColor: null },
  { id: 'neon-glow', label: 'Neon Frame', borderColor: '#EC4899' },
  { id: 'gold-luxe', label: 'Gold Foil', borderColor: '#F59E0B' },
] as const;

type StoryFrameId = (typeof STORY_FRAMES)[number]['id'];

const STICKER_EMOJIS = [
  '🔥', '❤️', '😂', '✨', '🥳', '💯',
  '🇰🇪', '🙌', '😍', '🤩', '🫶', '⚡',
  '🏆', '💎', '🎧', '🌴', '💘', '🥂',
];

export function StoryCreator({ open, onClose, onPublished }: StoryCreatorProps) {
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();
  const { showToast } = useToast();
  const { enabled: musicEnabled } = useMusicStatus();

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<{ id: string } | null>(null);
  const cachedBlobRef = useRef<Blob | null>(null);
  const cachedUploadUrlRef = useRef<string | null>(null);

  const [mode, setMode] = useState<'photo' | 'text'>('photo');
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [textContent, setTextContent] = useState('');
  const [gradientIdx, setGradientIdx] = useState(0);
  const [fontIdx, setFontIdx] = useState(0);
  const [storyFrame, setStoryFrame] = useState<StoryFrameId>('none');

  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<StoryAudience>('everyone');
  const [closeFriendsCount, setCloseFriendsCount] = useState<number | null>(null);
  const [cfManagerOpen, setCfManagerOpen] = useState(false);

  const [stickers, setStickers] = useState<PlacedSticker[]>([]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [stickerDrawerOpen, setStickerDrawerOpen] = useState(false);

  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollA, setPollA] = useState('Yes 🔥');
  const [pollB, setPollB] = useState('No 👀');

  const [musicSelection, setMusicSelection] = useState<MusicSelectionDraft | null>(null);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [musicPreviewPlaying, setMusicPreviewPlaying] = useState(false);

  const [publishing, setPublishing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadErrorDetails, setUploadErrorDetails] = useState<{
    message: string;
    statusCode?: string | number;
  } | null>(null);
  const [showErrorDetails, setShowErrorDetails] = useState(false);

  useEffect(() => {
    const unsub = subscribeAudioPlayback((st) => {
      setMusicPreviewPlaying(st.activeKey === 'story-creator-preview' && st.playing);
    });
    return () => {
      unsub();
      stopAllMusic();
    };
  }, []);

  useEffect(() => {
    if (!open || !user || !isSupabaseConfigured) return;
    supabase
      .from('close_friends')
      .select('friend_id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .then(({ count }) => {
        if (typeof count === 'number') setCloseFriendsCount(count);
      });
  }, [open, user]);

  useEffect(() => {
    return () => {
      if (photoSrc?.startsWith('blob:')) URL.revokeObjectURL(photoSrc);
    };
  }, [photoSrc]);

  if (!open) return null;

  const resetDraftCache = () => {
    cachedBlobRef.current = null;
    cachedUploadUrlRef.current = null;
    setUploadError(null);
    setUploadErrorDetails(null);
    setShowErrorDetails(false);
  };

  const resetAndClose = () => {
    stopAllMusic();
    if (photoSrc?.startsWith('blob:')) URL.revokeObjectURL(photoSrc);
    resetDraftCache();
    setPhotoSrc(null);
    setTextContent('');
    setCaption('');
    setStickers([]);
    setSelectedStickerId(null);
    setPollOpen(false);
    setPollQuestion('');
    setPollA('Yes 🔥');
    setPollB('No 👀');
    setMusicSelection(null);
    setMusicPickerOpen(false);
    setStickerDrawerOpen(false);
    setAudience('everyone');
    setMode('photo');
    setStoryFrame('none');
    onClose();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isImageFile(file)) {
      showToast('Pick a JPG, PNG, or WebP photo for your story.', 'error');
      return;
    }
    if (photoSrc?.startsWith('blob:')) URL.revokeObjectURL(photoSrc);
    resetDraftCache();
    setPhotoSrc(URL.createObjectURL(file));
    setMode('photo');
  };

  const handleAddSticker = (emoji: string) => {
    const id = `stk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setStickers((prev) => [...prev, { id, emoji, xPct: 50, yPct: 45, size: 54 }]);
    setSelectedStickerId(id);
    setStickerDrawerOpen(false);
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    const targetId = draggingRef.current.id;
    setStickers((prev) =>
      prev.map((s) => (s.id === targetId ? { ...s, xPct, yPct } : s))
    );
  };

  const handleStagePointerUp = () => {
    draggingRef.current = null;
  };

  const renderStoryToBlob = async (): Promise<Blob> => {
    const width = 1080;
    const height = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    if (mode === 'photo' && photoSrc) {
      const img = await loadImageElement(photoSrc);
      const grad = STORY_GRADIENTS[gradientIdx];
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, grad.from);
      bg.addColorStop(0.5, grad.via);
      bg.addColorStop(1, grad.to);
      ctx.fillStyle = '#0B0B12';
      ctx.fillRect(0, 0, width, height);

      // Cover crop or fit nicely
      const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
    } else {
      const grad = STORY_GRADIENTS[gradientIdx];
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, grad.from);
      bg.addColorStop(0.5, grad.via);
      bg.addColorStop(1, grad.to);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const font = STORY_FONTS[fontIdx];
      ctx.font = font.canvasFont;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 16;

      // Word wrap text inside 880px width
      const words = (textContent.trim() || '✨').split(/\s+/);
      const lines: string[] = [];
      let currentLine = '';
      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        if (ctx.measureText(testLine).width > 860 && currentLine) {
          lines.push(currentLine);
          currentLine = word;
        } else {
          currentLine = testLine;
        }
      }
      if (currentLine) lines.push(currentLine);

      const lineHeight = 84;
      const startY = height / 2 - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, startY + idx * lineHeight);
      });
      ctx.shadowBlur = 0;
    }

    // Draw emoji stickers at scaled coordinates
    for (const s of stickers) {
      const x = (s.xPct / 100) * width;
      const y = (s.yPct / 100) * height;
      const fontSize = Math.round(s.size * 2.8);
      ctx.font = `${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.emoji, x, y);
    }

    // Optional studio border overlay
    if (storyFrame !== 'none') {
      const frameGrad = ctx.createLinearGradient(0, 0, width, height);
      if (storyFrame === 'neon-glow') {
        frameGrad.addColorStop(0, '#EC4899');
        frameGrad.addColorStop(0.5, '#7C3AED');
        frameGrad.addColorStop(1, '#22D3EE');
      } else {
        frameGrad.addColorStop(0, '#FDE047');
        frameGrad.addColorStop(0.5, '#F59E0B');
        frameGrad.addColorStop(1, '#B45309');
      }
      ctx.lineWidth = 28;
      ctx.strokeStyle = frameGrad;
      ctx.strokeRect(14, 14, width - 28, height - 28);
    }

    return compressCanvasToBudget(canvas);
  };

  const [uploadProgress, setUploadProgress] = useState(0);

  const handlePublish = async (retry = false) => {
    if (!user || !isSupabaseConfigured || publishing) return;
    if (mode === 'photo' && !photoSrc) {
      showToast('Choose a photo or switch to Text mode.', 'warning');
      return;
    }
    if (mode === 'text' && !textContent.trim()) {
      showToast('Write something on your text story first.', 'warning');
      return;
    }
    if (pollOpen && (!pollQuestion.trim() || !pollA.trim() || !pollB.trim())) {
      showToast('Fill in the poll question and both options.', 'warning');
      return;
    }

    setPublishing(true);
    setUploadProgress(5);
    setUploadError(null);
    setUploadErrorDetails(null);
    setShowErrorDetails(false);
    if (!retry) {
      cachedBlobRef.current = null;
      cachedUploadUrlRef.current = null;
    }

    try {
      let {
        data: { session },
        error: sessionErr,
      } = await supabase.auth.getSession();

      const expiresSoon =
        typeof session?.expires_at === 'number' &&
        session.expires_at * 1000 <= Date.now() + 90_000;

      if (sessionErr || !session?.user || expiresSoon) {
        const refreshed = await supabase.auth.refreshSession();
        if (!refreshed.error && refreshed.data.session?.user) {
          session = refreshed.data.session;
          sessionErr = null;
        }
      }

      if (sessionErr || !session?.user) {
        showToast('Please log in again', 'error');
        onClose();
        window.location.assign('/login');
        return;
      }

      const userId = session.user.id;
      const storyBlob = cachedBlobRef.current ?? (await renderStoryToBlob());
      cachedBlobRef.current = storyBlob;

      const publicUrl =
        cachedUploadUrlRef.current ??
        (await uploadMedia(
          storyBlob,
          'story_media',
          (pct) => setUploadProgress(Math.max(10, Math.min(90, pct))),
          { fileName: 'story.jpg' }
        ));
      cachedUploadUrlRef.current = publicUrl;

      setUploadProgress(94);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const { data: insertedStory, error: insertErr } = await supabase
        .from('stories')
        .insert({
          user_id: userId,
          media_url: publicUrl,
          caption: caption.trim() || null,
          expires_at: expiresAt,
          audience,
          poll_question: pollOpen ? pollQuestion.trim() : null,
          poll_a: pollOpen ? pollA.trim() : null,
          poll_b: pollOpen ? pollB.trim() : null,
        })
        .select('id')
        .single();

      if (insertErr) throw insertErr;

      let musicAttachFailed = false;
      const draftMusic = musicSelection;
      if (musicEnabled && draftMusic && insertedStory?.id) {
        try {
          await upsertStoryMusic(insertedStory.id, draftMusic);
        } catch {
          musicAttachFailed = true;
          showToast('Posted without music', 'warning', {
            actionLabel: 'Retry',
            durationMs: 8000,
            onAction: () => {
              upsertStoryMusic(insertedStory.id, draftMusic)
                .then(() => {
                  showToast('Music added to your story! 🎵', 'success');
                  window.dispatchEvent(new Event('tc:stories-refresh'));
                })
                .catch(() => showToast('Could not attach music right now.', 'error'));
            },
          });
        }
      }

      setUploadProgress(100);
      if (!musicAttachFailed) {
        showToast(
          audience === 'close_friends' ? 'Shared with Close Friends 💚' : 'Story posted! 🔥',
          'success'
        );
      }
      onPublished?.();
      resetAndClose();
    } catch (err) {
      const details = extractUploadErrorDetails(err);
      const isRlsErr =
        String(details.statusCode ?? '') === '42501' ||
        details.message.toLowerCase().includes('row-level security');
      if (isRlsErr) {
        console.error('STORY_PUBLISH_ERROR', err);
      } else {
        console.error('UPLOAD_ERROR', err);
      }
      const friendly =
        err instanceof MediaUploadError
          ? err.message
          : isRlsErr
          ? isAdmin
            ? 'Media uploaded, but a database permission rule (42501) blocked saving the story.'
            : 'Could not save your story right now. Try again shortly!'
          : 'Could not post your story right now. Try again!';
      setUploadError(friendly);
      setUploadErrorDetails(details);
      showToast(friendly, 'error');
    } finally {
      setPublishing(false);
      setUploadProgress(0);
    }
  };

  const activeGradient = STORY_GRADIENTS[gradientIdx];
  const activeFont = STORY_FONTS[fontIdx];
  const selectedSticker = stickers.find((s) => s.id === selectedStickerId) ?? null;

  return (
    <>
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create story"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-2 sm:p-4"
      >
        <div className="flex max-h-[96dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#15151F] text-white shadow-2xl">
          {/* Header + Mode switcher */}
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
            <div className="flex items-center gap-1 rounded-full bg-white/8 p-1">
              <button
                type="button"
                onClick={() => setMode('photo')}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'photo' ? 'bg-brand-gradient text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                <ImageIcon size={14} />
                <span>Photo</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('text')}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'text' ? 'bg-brand-gradient text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                <Type size={14} />
                <span>Text</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              {musicEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    stopAllMusic();
                    setMusicPickerOpen(true);
                  }}
                  aria-label="Add music to story"
                  className={`flex h-10 w-10 items-center justify-center rounded-full cursor-pointer ${
                    musicSelection ? 'bg-[#EC4899] text-white' : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <Music size={18} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setStickerDrawerOpen((p) => !p)}
                aria-label="Add emoji sticker"
                className={`flex h-10 w-10 items-center justify-center rounded-full cursor-pointer ${
                  stickerDrawerOpen ? 'bg-[#EC4899] text-white' : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Smile size={18} />
              </button>
              <button
                type="button"
                onClick={() => setPollOpen((p) => !p)}
                aria-label="Add poll sticker"
                className={`flex h-10 w-10 items-center justify-center rounded-full cursor-pointer ${
                  pollOpen ? 'bg-[#EC4899] text-white' : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <BarChart2 size={18} />
              </button>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Close story creator"
                className="flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Interactive Stage */}
          <div className="flex-1 overflow-y-auto">
            <div
              ref={stageRef}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerLeave={handleStagePointerUp}
              onClick={() => setSelectedStickerId(null)}
              style={
                mode === 'text'
                  ? {
                      backgroundImage: `linear-gradient(135deg, ${activeGradient.from}, ${activeGradient.via}, ${activeGradient.to})`,
                    }
                  : undefined
              }
              className="relative mx-auto aspect-[9/14] max-h-[50dvh] w-full overflow-hidden bg-black touch-none select-none"
            >
              {mode === 'photo' ? (
                photoSrc ? (
                  <img
                    src={photoSrc}
                    alt="Story draft"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10">
                      <ImageIcon size={28} className="text-[#EC4899]" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-display text-base font-bold">Pick a photo for your story</p>
                      <p className="text-xs text-white/60">
                        Or switch to Text mode above for gradient quotes
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="flex min-h-[44px] items-center gap-2 rounded-full bg-brand-gradient px-4 text-xs font-bold text-white shadow-brand-glow cursor-pointer"
                      >
                        <ImageIcon size={15} />
                        <span>Gallery</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 text-xs font-bold text-white cursor-pointer"
                      >
                        <Camera size={15} />
                        <span>Take photo</span>
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="flex h-full w-full items-center justify-center p-6">
                  <textarea
                    rows={4}
                    maxLength={220}
                    placeholder="Type something..."
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className={`w-full resize-none bg-transparent text-center text-2xl leading-snug text-white placeholder:text-white/55 focus:outline-none drop-shadow ${activeFont.cssClass}`}
                  />
                </div>
              )}

              {/* Studio Frame Preview Overlay */}
              {storyFrame !== 'none' && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-10 border-[6px] ${
                    storyFrame === 'neon-glow'
                      ? 'border-[#EC4899] shadow-[inset_0_0_24px_rgba(236,72,153,0.45)]'
                      : 'border-[#F59E0B] shadow-[inset_0_0_24px_rgba(245,158,11,0.45)]'
                  }`}
                />
              )}

              {/* Placed Emoji Stickers */}
              {stickers.map((stk) => {
                const isSelected = stk.id === selectedStickerId;
                return (
                  <div
                    key={stk.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      draggingRef.current = { id: stk.id };
                      setSelectedStickerId(stk.id);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedStickerId(stk.id);
                    }}
                    style={{
                      left: `${stk.xPct}%`,
                      top: `${stk.yPct}%`,
                      fontSize: `${stk.size}px`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-grab active:cursor-grabbing leading-none ${
                      isSelected ? 'rounded-2xl ring-2 ring-white/80 bg-black/25 p-1' : ''
                    }`}
                  >
                    {stk.emoji}
                  </div>
                );
              })}

              {/* Attached Music Chip Overlay on Story Stage */}
              {musicEnabled && musicSelection && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-3 left-3 right-3 z-20 flex justify-center"
                >
                  <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/20 bg-black/65 px-2.5 py-1 text-white backdrop-blur-md shadow-lg">
                    <button
                      type="button"
                      onClick={() => {
                        if (musicPreviewPlaying) {
                          pauseCurrentMusic();
                        } else {
                          void startAudioSegment({
                            key: 'story-creator-preview',
                            previewUrl: musicSelection.track.previewUrl,
                            songId: musicSelection.track.id,
                            startSec: musicSelection.start_sec,
                            clipSec: musicSelection.clip_sec,
                            volume: musicSelection.music_volume,
                            muted: false,
                            loop: true,
                            maxPreviewSec: 15,
                          });
                        }
                      }}
                      aria-label={musicPreviewPlaying ? 'Pause music' : 'Play music'}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EC4899] text-white cursor-pointer"
                    >
                      {musicPreviewPlaying ? <Pause size={11} /> : <Play size={11} className="ml-0.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopAllMusic();
                        setMusicPickerOpen(true);
                      }}
                      className="min-w-0 truncate text-xs font-semibold cursor-pointer"
                    >
                      ♪ {musicSelection.track.title} · {musicSelection.track.artist}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopAllMusic();
                        setMusicSelection(null);
                      }}
                      aria-label="Remove story music"
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white/70 hover:text-white cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
              )}

              {/* Live Poll Sticker Preview */}
              {pollOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute inset-x-6 bottom-5 rounded-2xl bg-white/95 p-3 text-center text-[#111118] shadow-xl"
                >
                  <p className="text-xs font-extrabold text-[#7C3AED] mb-2">
                    {pollQuestion.trim() || 'Ask a question...'}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                    <div className="rounded-xl bg-[#F6F6FA] py-2 px-2 truncate">
                      {pollA.trim() || 'Yes'}
                    </div>
                    <div className="rounded-xl bg-[#F6F6FA] py-2 px-2 truncate">
                      {pollB.trim() || 'No'}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Selected sticker resize / delete bar */}
            {selectedSticker && (
              <div className="flex items-center justify-between border-t border-white/10 bg-black/40 px-4 py-2">
                <span className="text-xs font-semibold text-white/75">
                  Resize {selectedSticker.emoji}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setStickers((prev) =>
                        prev.map((s) =>
                          s.id === selectedSticker.id
                            ? { ...s, size: Math.max(28, s.size - 8) }
                            : s
                        )
                      )
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 cursor-pointer"
                  >
                    <Minus size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStickers((prev) =>
                        prev.map((s) =>
                          s.id === selectedSticker.id
                            ? { ...s, size: Math.min(110, s.size + 8) }
                            : s
                        )
                      )
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 cursor-pointer"
                  >
                    <Plus size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStickers((prev) => prev.filter((s) => s.id !== selectedSticker.id));
                      setSelectedStickerId(null);
                    }}
                    aria-label="Remove sticker"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/20 text-rose-400 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            )}

            {/* Sticker Picker Drawer */}
            {stickerDrawerOpen && (
              <div className="border-t border-white/10 bg-[#0B0B12] px-4 py-3">
                <p className="mb-2 text-[11px] font-bold text-white/60">
                  Tap an emoji to place &amp; drag on your story
                </p>
                <div className="grid grid-cols-6 gap-2">
                  {STICKER_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => handleAddSticker(em)}
                      className="flex h-10 items-center justify-center rounded-xl bg-white/6 text-2xl hover:bg-white/15 cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Text mode gradient + font selectors */}
            {mode === 'text' && (
              <div className="space-y-2.5 border-t border-white/10 px-4 py-3">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {STORY_GRADIENTS.map((g, idx) => (
                    <button
                      key={g.id}
                      type="button"
                      aria-label={g.label}
                      onClick={() => setGradientIdx(idx)}
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${g.from}, ${g.via}, ${g.to})`,
                      }}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 cursor-pointer ${
                        gradientIdx === idx ? 'border-white scale-110' : 'border-transparent opacity-75'
                      }`}
                    >
                      {gradientIdx === idx && <Check size={13} strokeWidth={3} />}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {STORY_FONTS.map((f, idx) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFontIdx(idx)}
                      className={`min-h-[34px] shrink-0 rounded-full px-3 text-xs font-bold cursor-pointer ${
                        fontIdx === idx
                          ? 'bg-white text-[#111118]'
                          : 'bg-white/10 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Studio Border Frame Selector */}
            <div className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-2">
              <span className="text-[11px] font-bold text-white/65">Studio Frame</span>
              <div className="flex items-center gap-1.5">
                {STORY_FRAMES.map((fr) => (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() => {
                      resetDraftCache();
                      setStoryFrame(fr.id);
                    }}
                    className={`min-h-[30px] rounded-xl px-2.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      storyFrame === fr.id
                        ? 'bg-white text-[#111118]'
                        : 'bg-white/10 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {fr.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Photo replace quick button */}
            {mode === 'photo' && photoSrc && (
              <div className="flex items-center justify-center gap-2 border-t border-white/10 px-4 py-2">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="text-xs font-semibold text-white/80 hover:text-white underline cursor-pointer"
                >
                  Change photo
                </button>
                <span className="text-white/30">·</span>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="text-xs font-semibold text-white/80 hover:text-white underline cursor-pointer"
                >
                  Retake
                </button>
              </div>
            )}

            {/* Poll editor inputs */}
            {pollOpen && (
              <div className="space-y-2 border-t border-white/10 bg-black/30 px-4 py-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#EC4899]">Poll sticker</span>
                  <button
                    type="button"
                    onClick={() => setPollOpen(false)}
                    className="text-xs text-white/60 hover:text-white cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={90}
                  placeholder="Poll question..."
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-white/15 bg-[#0B0B12] px-3 text-xs text-white placeholder:text-white/45 focus:border-[#EC4899] focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    maxLength={32}
                    placeholder="Option A"
                    value={pollA}
                    onChange={(e) => setPollA(e.target.value)}
                    className="min-h-[40px] rounded-xl border border-white/15 bg-[#0B0B12] px-3 text-xs text-white focus:border-[#EC4899] focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={32}
                    placeholder="Option B"
                    value={pollB}
                    onChange={(e) => setPollB(e.target.value)}
                    className="min-h-[40px] rounded-xl border border-white/15 bg-[#0B0B12] px-3 text-xs text-white focus:border-[#EC4899] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Caption + Audience + Submit */}
            <div className="space-y-3 border-t border-white/10 p-4">
              <input
                type="text"
                maxLength={150}
                placeholder="Add a caption (optional)..."
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full min-h-[42px] rounded-2xl border border-white/12 bg-[#0B0B12] px-3.5 text-sm text-white placeholder:text-white/45 focus:border-[#EC4899] focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="grid flex-1 grid-cols-2 gap-1 rounded-2xl bg-[#0B0B12] p-1">
                  <button
                    type="button"
                    onClick={() => setAudience('everyone')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      audience === 'everyone'
                        ? 'bg-brand-gradient text-white'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <Users size={13} />
                    <span>Everyone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudience('close_friends')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      audience === 'close_friends'
                        ? 'bg-emerald-600 text-white'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <Star size={13} className={audience === 'close_friends' ? 'fill-white' : ''} />
                    <span>Close Friends</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setCfManagerOpen(true)}
                  className="min-h-[40px] shrink-0 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer tabular-nums"
                >
                  Edit ({closeFriendsCount ?? 0})
                </button>
              </div>

              {publishing && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-white/75">
                    <span>Uploading story...</span>
                    <span className="tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-brand-gradient transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {uploadError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span>{uploadError}</span>
                    <button
                      type="button"
                      disabled={publishing}
                      onClick={() => void handlePublish(true)}
                      className="min-h-[32px] shrink-0 rounded-full bg-rose-600 hover:bg-rose-500 px-3 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                  {isAdmin && uploadErrorDetails && (
                    <div className="pt-1 border-t border-rose-500/20">
                      <button
                        type="button"
                        onClick={() => setShowErrorDetails((p) => !p)}
                        className="text-[11px] font-semibold underline hover:opacity-80 cursor-pointer"
                      >
                        {showErrorDetails ? 'Hide details' : 'Show details'}
                      </button>
                      {showErrorDetails && (
                        <div className="mt-1 rounded-xl bg-black/35 p-2 text-[10.5px] font-mono break-all text-rose-200 space-y-0.5">
                          {uploadErrorDetails.statusCode !== undefined && (
                            <p>Status: {String(uploadErrorDetails.statusCode)}</p>
                          )}
                          <p>Message: {uploadErrorDetails.message}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <GradientButton
                onClick={() => void handlePublish(false)}
                loading={publishing}
                disabled={mode === 'photo' ? !photoSrc : !textContent.trim()}
              >
                {audience === 'close_friends' ? 'Share to Close Friends 💚' : 'Share story 🔥'}
              </GradientButton>
            </div>
          </div>
        </div>
      </div>

      <CloseFriendsManager
        open={cfManagerOpen}
        onClose={() => setCfManagerOpen(false)}
        onCountChange={setCloseFriendsCount}
      />

      {musicPickerOpen && musicEnabled && (
        <MusicPicker
          maxClipSec={15}
          hasOriginalAudio={false}
          initialSelection={musicSelection}
          onConfirm={(sel) => {
            setMusicSelection(sel);
            setMusicPickerOpen(false);
            showToast(`Added "${sel.track.title}" 🎵`, 'success');
          }}
          onRemove={
            musicSelection
              ? () => {
                  setMusicSelection(null);
                  setMusicPickerOpen(false);
                }
              : undefined
          }
          onClose={() => setMusicPickerOpen(false)}
        />
      )}
    </>
  );
}
