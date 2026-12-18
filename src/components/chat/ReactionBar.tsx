import { Copy, Pencil, Reply, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { ChatMessage } from '../../lib/types';

export const CHAT_REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '👍', '🙏'] as const;

interface ReactionBarProps {
  message: ChatMessage;
  isMine: boolean;
  myReaction?: string | null;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onClose: () => void;
}

export function ReactionBar({
  message,
  isMine,
  myReaction,
  onReact,
  onReply,
  onCopy,
  onEdit,
  onDelete,
  onClose,
}: ReactionBarProps) {
  const ageMs = Date.now() - new Date(message.created_at).getTime();
  const canEdit = isMine && Boolean(message.body?.trim()) && ageMs < 15 * 60 * 1000 && Boolean(onEdit);
  const canCopy = Boolean(message.body?.trim());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Message actions"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs"
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-4 pb-safe space-y-3 shadow-2xl"
      >
        <div className="mx-auto h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />

        {/* Quick Emoji Bar */}
        <div className="flex items-center justify-between gap-1 rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-1.5">
          {CHAT_REACTION_EMOJIS.map((emoji) => {
            const active = myReaction === emoji;
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onReact(emoji);
                  onClose();
                }}
                aria-label={`React ${emoji}`}
                className={`flex h-11 flex-1 items-center justify-center rounded-xl text-2xl transition-transform active:scale-125 cursor-pointer ${
                  active ? 'bg-brand-gradient/20 ring-2 ring-[#EC4899]' : 'hover:bg-black/5 dark:hover:bg-white/8'
                }`}
              >
                {emoji}
              </button>
            );
          })}
        </div>

        {/* Message Actions */}
        <div className="overflow-hidden rounded-2xl border border-black/8 dark:border-white/10 divide-y divide-black/6 dark:divide-white/8">
          <button
            type="button"
            onClick={() => {
              onReply();
              onClose();
            }}
            className="flex min-h-[48px] w-full items-center gap-3 px-4 text-sm font-semibold hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
          >
            <Reply size={17} className="text-[#EC4899]" />
            <span>Reply</span>
          </button>

          {canCopy && (
            <button
              type="button"
              onClick={() => {
                onCopy();
                onClose();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 px-4 text-sm font-semibold hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
            >
              <Copy size={17} className="text-[#7C3AED]" />
              <span>Copy text</span>
            </button>
          )}

          {canEdit && onEdit && (
            <button
              type="button"
              onClick={() => {
                onEdit();
                onClose();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 px-4 text-sm font-semibold hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
            >
              <Pencil size={17} className="text-sky-500" />
              <span>Edit message</span>
            </button>
          )}

          {isMine && onDelete && (
            <button
              type="button"
              onClick={() => {
                onDelete();
                onClose();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 size={17} />
              <span>Delete</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-black/10 dark:border-white/12 text-xs font-bold text-[#76768C] dark:text-[#9898B0] cursor-pointer"
        >
          <X size={14} />
          <span>Cancel</span>
        </button>
      </motion.div>
    </div>
  );
}
