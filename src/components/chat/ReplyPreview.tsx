import { Reply, X } from 'lucide-react';
import type { ChatMemberProfile, ChatMessage } from '../../lib/types';

interface ReplyPreviewProps {
  message: ChatMessage;
  sender?: ChatMemberProfile;
  isOwnMessage: boolean;
  variant: 'composer' | 'bubble';
  bubbleIsMine?: boolean;
  onCancel?: () => void;
  onJumpToMessage?: (messageId: string) => void;
}

export function getReplySnippet(msg: ChatMessage): string {
  if (msg.body?.trim()) return msg.body.trim();
  if (msg.audio_url) return '🎤 Voice message';
  if (msg.media_url || msg.localPreviewUrl) return '📷 Photo';
  if (msg.post_id) return '📎 Shared post';
  if (msg.story_id) return '✨ Story reply';
  return 'Message';
}

export function ReplyPreview({
  message,
  sender,
  isOwnMessage,
  variant,
  bubbleIsMine = false,
  onCancel,
  onJumpToMessage,
}: ReplyPreviewProps) {
  const senderLabel = isOwnMessage
    ? 'You'
    : sender?.display_name || sender?.username || 'Friend';
  const snippet = getReplySnippet(message);

  if (variant === 'composer') {
    return (
      <div className="flex items-center justify-between gap-2.5 border-t border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#101018] px-3.5 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Reply size={16} className="shrink-0 text-[#EC4899]" />
          <div className="min-w-0 flex-1 rounded-xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-3 py-1.5">
            <p className="truncate text-[11px] font-bold text-[#EC4899]">
              Replying to {senderLabel}
            </p>
            <p className="truncate text-xs text-[#525266] dark:text-[#B4B4C7]">{snippet}</p>
          </div>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel reply"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={16} />
          </button>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onJumpToMessage?.(message.id);
      }}
      className={`mb-1.5 flex w-full flex-col rounded-xl border px-2.5 py-1.5 text-left transition-opacity hover:opacity-90 cursor-pointer ${
        bubbleIsMine
          ? 'border-white/25 bg-black/20 text-white'
          : 'border-black/8 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.06]'
      }`}
    >
      <span
        className={`truncate text-[11px] font-bold ${
          bubbleIsMine ? 'text-white/95' : 'text-[#EC4899]'
        }`}
      >
        {senderLabel}
      </span>
      <span
        className={`line-clamp-2 text-[11.5px] leading-snug ${
          bubbleIsMine ? 'text-white/80' : 'text-[#525266] dark:text-[#B4B4C7]'
        }`}
      >
        {snippet}
      </span>
    </button>
  );
}
