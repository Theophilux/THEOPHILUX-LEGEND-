import { Check, Copy, Download, Send, Share2, Trophy, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useToast } from '../../hooks/useToast';
import { buildAppShareUrl } from '../../lib/cache';
import { generateCaptionShareCardBlob, type ShareCardPayload } from '../../lib/captionShareCard';
import { SendToFriendSheet } from '../SendToFriendSheet';

interface CaptionShareModalProps {
  payload: ShareCardPayload;
  challengeId: string;
  isPrivateScope?: boolean;
  onClose: () => void;
}

export function CaptionShareModal({
  payload,
  challengeId,
  isPrivateScope = false,
  onClose,
}: CaptionShareModalProps) {
  const { showToast } = useToast();
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [generating, setGenerating] = useState(true);
  const [copied, setCopied] = useState(false);
  const [friendSheetOpen, setFriendSheetOpen] = useState(false);

  // Never expose private member data or private community content in external links
  const shareUrl = isPrivateScope
    ? buildAppShareUrl('/games/caption-this')
    : buildAppShareUrl(`/games/caption-this?challenge=${encodeURIComponent(challengeId)}`);

  const rankPrefix =
    payload.rank === 1
      ? '1st Place Winner on'
      : payload.rank === 2
        ? '2nd Place on'
        : payload.rank === 3
          ? '3rd Place on'
          : 'Playing';

  const shareText = `${rankPrefix} CAPTION THIS! on Theophilux Connect:\n"${payload.captionText}" — by ${payload.displayName}\nJoin the fun: ${shareUrl}`;

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    (async () => {
      setGenerating(true);
      const blob = await generateCaptionShareCardBlob(payload);
      if (!active) return;
      if (blob) {
        createdUrl = URL.createObjectURL(blob);
        setCardBlob(blob);
        setCardUrl(createdUrl);
      }
      setGenerating(false);
    })();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [payload]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      showToast('Share caption copied!', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Could not copy to clipboard.', 'error');
    }
  };

  const handleDownloadCard = () => {
    if (!cardUrl) {
      showToast('Share card is still preparing.', 'info');
      return;
    }
    const link = document.createElement('a');
    link.href = cardUrl;
    link.download = `caption-this-${challengeId.slice(0, 8)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Result card downloaded!', 'success');
  };

  const handleNativeShare = async (platformHint?: 'Instagram' | 'TikTok') => {
    if (navigator.share) {
      try {
        const files: File[] = [];
        if (cardBlob && navigator.canShare) {
          const file = new File([cardBlob], 'caption-this-result.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            files.push(file);
          }
        }
        await navigator.share({
          title: 'CAPTION THIS! · Theophilux Connect',
          text: shareText,
          url: shareUrl,
          ...(files.length > 0 ? { files } : {}),
        });
        return;
      } catch {
        // User canceled or native share unsupported for files; fall back below
      }
    }

    await handleCopyText();
    if (cardUrl) {
      handleDownloadCard();
    }
    if (platformHint) {
      showToast(
        `Card saved and text copied. Upload the PNG in ${platformHint} and paste your caption!`,
        'info'
      );
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(shareText)}`;

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Share Caption This result"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#030816]/80 backdrop-blur-sm sm:p-4"
      >
        <motion.div
          initial={{ y: 30, opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 30, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[90dvh] w-full max-w-[500px] flex-col rounded-t-3xl sm:rounded-3xl border border-[#FBBF24]/25 bg-[#0B1733] text-white shadow-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Trophy size={18} className="text-[#FBBF24]" />
              <h2 className="font-display text-base font-bold">Share Result Card</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share dialog"
              className="flex h-11 w-11 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Live Shareable Result Card Preview */}
            <div className="overflow-hidden rounded-2xl border border-[#FBBF24]/35 bg-[#061024] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-display font-bold tracking-wide text-[#FBBF24]">
                  CAPTION THIS! · THEOPHILUX CONNECT
                </span>
                {payload.rank && payload.rank <= 3 && (
                  <span className="font-bold text-amber-300 tabular-nums">#{payload.rank}</span>
                )}
              </div>

              <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#112247]">
                <img
                  src={payload.imageUrl}
                  alt={payload.challengeTitle}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="rounded-xl bg-[#112247] p-3.5 space-y-1.5">
                <p className="font-display text-sm font-bold leading-snug text-white">
                  &ldquo;{payload.captionText}&rdquo;
                </p>
                <p className="text-xs font-medium text-[#FBBF24] tabular-nums">
                  By {payload.displayName}
                  {typeof payload.votesCount === 'number' && (
                    <> · {payload.votesCount} {payload.votesCount === 1 ? 'vote' : 'votes'}</>
                  )}
                </p>
              </div>
            </div>

            {isPrivateScope && (
              <p className="text-xs text-slate-300">
                Private community and friend challenge details are excluded from public share links.
              </p>
            )}

            {/* Primary Download & Copy Row */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={generating || !cardUrl}
                onClick={handleDownloadCard}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-4 text-sm font-bold text-[#061024] transition-colors hover:bg-[#FBBF24] disabled:opacity-50 cursor-pointer"
              >
                <Download size={16} />
                <span>{generating ? 'Rendering...' : 'Save Card PNG'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyText}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#112247] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#172B57] cursor-pointer"
              >
                {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
                <span>{copied ? 'Copied' : 'Copy Caption'}</span>
              </button>
            </div>

            {/* Social Platform Destinations */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-300">Share directly to</p>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <span>WhatsApp</span>
                </a>

                <a
                  href={facebookHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-blue-400/30 bg-blue-500/15 px-3 text-sm font-semibold text-blue-200 hover:bg-blue-500/25"
                >
                  <span>Facebook</span>
                </a>

                <button
                  type="button"
                  onClick={() => handleNativeShare('Instagram')}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-pink-400/30 bg-pink-500/15 px-3 text-sm font-semibold text-pink-200 hover:bg-pink-500/25 cursor-pointer"
                >
                  <span>Instagram</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNativeShare('TikTok')}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3 text-sm font-semibold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                >
                  <span>TikTok</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleNativeShare()}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#112247] px-3 text-sm font-semibold text-white hover:bg-[#172B57] cursor-pointer"
                >
                  <Share2 size={15} />
                  <span>More Apps</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFriendSheetOpen(true)}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#FBBF24]/35 bg-[#FBBF24]/15 px-3 text-sm font-semibold text-[#FBBF24] hover:bg-[#FBBF24]/25 cursor-pointer"
                >
                  <Send size={15} />
                  <span>Squad Chat</span>
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>

      {friendSheetOpen && (
        <SendToFriendSheet
          title="Share Caption This! result"
          messageText={shareText}
          onClose={() => setFriendSheetOpen(false)}
        />
      )}
    </>
  );
}
