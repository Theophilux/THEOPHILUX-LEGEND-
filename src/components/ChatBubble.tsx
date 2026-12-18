import { AlertCircle, Check, CheckCheck, Loader2, Reply, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { formatMessageTime } from '../lib/timeUtils';
import type { ChatMemberProfile, ChatMessage, MessageReaction } from '../lib/types';
import { Avatar } from './Avatar';
import { RichText } from './RichText';
import { VerifiedBadge } from './VerifiedBadge';
import { ReplyPreview } from './chat/ReplyPreview';
import { SharedPostCard } from './chat/SharedPostCard';
import { VoiceBubble } from './chat/VoiceBubble';

interface ChatBubbleProps {
  message: ChatMessage;
  isMine: boolean;
  isGroup: boolean;
  currentUserId?: string;
  showSenderHeader: boolean;
  showTime: boolean;
  sender?: ChatMemberProfile;
  replyTarget?: ChatMessage;
  replyTargetSender?: ChatMemberProfile;
  reactions?: MessageReaction[];
  readStatus?: 'seen' | 'delivered' | null;
  highlighted?: boolean;
  onImageClick: (url: string) => void;
  onRetry: (tempId: string) => void;
  onReply: (message: ChatMessage) => void;
  onOpenActions: (message: ChatMessage) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onJumpToMessage?: (messageId: string) => void;
  bubbleMineClass?: string;
  bubbleOtherClass?: string;
}

export function ChatBubble({
  message,
  isMine,
  isGroup,
  currentUserId,
  showSenderHeader,
  showTime,
  sender,
  replyTarget,
  replyTargetSender,
  reactions = [],
  readStatus = null,
  highlighted = false,
  onImageClick,
  onRetry,
  onReply,
  onOpenActions,
  onToggleReaction,
  onJumpToMessage,
  bubbleMineClass,
  bubbleOtherClass,
}: ChatBubbleProps) {
  const pressTimerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef<number>(0);
  const [swipeOffset, setSwipeOffset] = useState(0);

  const imageUrl = message.media_url || message.localPreviewUrl;
  const senderName = sender?.display_name || sender?.username || 'Friend';

  const groupedReactions = useMemo(() => {
    const map = new Map<string, { emoji: string; count: number; mine: boolean }>();
    for (const r of reactions) {
      const entry = map.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
      entry.count += 1;
      if (currentUserId && r.user_id === currentUserId) {
        entry.mine = true;
      }
      map.set(r.emoji, entry);
    }
    return Array.from(map.values());
  }, [currentUserId, reactions]);

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (message.clientStatus === 'sending') return;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    clearPressTimer();
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      onOpenActions(message);
    }, 460);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!startPosRef.current) return;
    const dx = e.clientX - startPosRef.current.x;
    const dy = e.clientY - startPosRef.current.y;

    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      clearPressTimer();
    }

    // Swipe right to reply
    if (dx > 8 && Math.abs(dy) < 28) {
      setSwipeOffset(Math.min(68, dx * 0.6));
    }
  };

  const handlePointerUp = () => {
    clearPressTimer();
    if (swipeOffset >= 42) {
      onReply(message);
    }
    setSwipeOffset(0);
    startPosRef.current = null;
  };

  const handleBubbleClick = () => {
    if (message.clientStatus === 'sending') return;
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      lastTapRef.current = 0;
      onToggleReaction(message.id, '❤️');
    } else {
      lastTapRef.current = now;
    }
  };

  const onlyMediaCard =
    (Boolean(imageUrl) || Boolean(message.post_id) || Boolean(message.story_id)) &&
    !message.body &&
    !message.audio_url &&
    !replyTarget;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className={`relative flex w-full ${isMine ? 'justify-end' : 'justify-start'} ${
        highlighted ? 'rounded-2xl ring-2 ring-[#EC4899]/60 bg-[#EC4899]/10 p-1' : ''
      }`}
    >
      {swipeOffset > 12 && (
        <div
          style={{ opacity: Math.min(1, swipeOffset / 45) }}
          className="absolute left-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-black/10 dark:bg-white/15 text-[#EC4899]"
        >
          <Reply size={15} />
        </div>
      )}

      <div
        style={{ transform: swipeOffset > 0 ? `translateX(${swipeOffset}px)` : undefined }}
        className={`flex max-w-[82%] items-end gap-2 transition-transform duration-100 ${
          isMine ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {isGroup && !isMine && (
          <div className="w-8 shrink-0">
            {showSenderHeader ? (
              <Avatar src={sender?.avatar_url} name={senderName} size="sm" className="!h-8 !w-8" />
            ) : null}
          </div>
        )}

        <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
          {isGroup && !isMine && showSenderHeader && (
            <span className="mb-1 inline-flex items-center gap-1 px-1 text-[11px] font-semibold text-[#76768C] dark:text-[#9898B0]">
              <span>{senderName}</span>
              {sender?.is_verified && <VerifiedBadge size={11} />}
            </span>
          )}

          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => {
              clearPressTimer();
              setSwipeOffset(0);
              startPosRef.current = null;
            }}
            onPointerLeave={() => {
              clearPressTimer();
            }}
            onClick={handleBubbleClick}
            onContextMenu={(e) => {
              if (message.clientStatus === 'sending') return;
              e.preventDefault();
              onOpenActions(message);
            }}
            className={`relative overflow-hidden select-text ${
              isMine
                ? bubbleMineClass
                  ? `rounded-2xl rounded-br-sm text-white shadow-sm ${bubbleMineClass}`
                  : 'rounded-2xl rounded-br-sm bg-brand-gradient text-white shadow-sm'
                : bubbleOtherClass
                  ? `rounded-2xl rounded-bl-sm ${bubbleOtherClass}`
                  : 'rounded-2xl rounded-bl-sm border border-black/6 dark:border-white/8 bg-white dark:bg-[#1B1B27] text-[#111118] dark:text-[#F5F5FA]'
            } ${onlyMediaCard ? 'p-1.5' : 'px-3.5 py-2.5'}`}
          >
            {/* Quoted Reply Inside Bubble */}
            {replyTarget && (
              <ReplyPreview
                variant="bubble"
                message={replyTarget}
                sender={replyTargetSender}
                isOwnMessage={replyTarget.sender_id === currentUserId}
                bubbleIsMine={isMine}
                onJumpToMessage={onJumpToMessage}
              />
            )}

            {/* Shared Post or Story Reply */}
            <SharedPostCard
              postId={message.post_id}
              storyId={message.story_id}
              isMine={isMine}
              hasBody={Boolean(message.body)}
            />

            {/* Image Attachment */}
            {imageUrl && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onImageClick(imageUrl);
                }}
                className={`block overflow-hidden rounded-xl cursor-pointer ${
                  message.body ? 'mb-2' : ''
                }`}
              >
                <img
                  src={imageUrl}
                  alt="Shared in chat"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="max-h-64 w-full max-w-[240px] object-cover"
                />
              </button>
            )}

            {/* Voice Note Bubble */}
            {message.audio_url && (
              <VoiceBubble
                audioUrl={message.audio_url}
                durationSeconds={message.audio_seconds}
                isMine={isMine}
              />
            )}

            {/* Text Body with Tappable Links, Mentions & Hashtags */}
            {message.body && (
              <p className="whitespace-pre-wrap break-words text-[14.5px] leading-snug">
                <RichText text={message.body} allowLinks inverted={isMine} />
              </p>
            )}
          </div>

          {/* Reaction Chips Under Bubble */}
          {groupedReactions.length > 0 && (
            <div
              className={`mt-1 flex flex-wrap gap-1 ${isMine ? 'justify-end' : 'justify-start'}`}
            >
              {groupedReactions.map((r) => (
                <button
                  key={r.emoji}
                  type="button"
                  onClick={() => onToggleReaction(message.id, r.emoji)}
                  className={`inline-flex min-h-[24px] items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold transition-transform active:scale-95 cursor-pointer ${
                    r.mine
                      ? 'border-[#EC4899]/60 bg-[#EC4899]/15 text-[#EC4899]'
                      : 'border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-[#111118] dark:text-[#F5F5FA]'
                  }`}
                >
                  <span>{r.emoji}</span>
                  {r.count > 1 && <span className="tabular-nums">{r.count}</span>}
                </button>
              ))}
            </div>
          )}

          {/* Timestamp / Edited / Read Receipt */}
          {(showTime || message.clientStatus || message.edited_at || readStatus) && (
            <div className="mt-1 flex items-center gap-1.5 px-1 text-[10.5px] text-[#76768C] dark:text-[#9898B0]">
              {message.clientStatus === 'sending' ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 size={10} className="animate-spin" />
                  <span>Sending...</span>
                </span>
              ) : message.clientStatus === 'failed' ? (
                <button
                  type="button"
                  onClick={() => onRetry(message.id)}
                  className="inline-flex items-center gap-1 font-semibold text-rose-500 hover:underline cursor-pointer"
                >
                  <AlertCircle size={11} />
                  <span>Failed</span>
                  <RotateCcw size={10} />
                  <span>Retry</span>
                </button>
              ) : (
                <>
                  {message.edited_at && <span className="italic">edited</span>}
                  {showTime && (
                    <span className="tabular-nums">{formatMessageTime(message.created_at)}</span>
                  )}
                  {readStatus === 'seen' ? (
                    <span className="inline-flex items-center gap-0.5 font-bold text-brand-gradient">
                      <CheckCheck size={13} className="text-[#EC4899]" />
                      <span>Seen</span>
                    </span>
                  ) : readStatus === 'delivered' ? (
                    <span className="inline-flex items-center gap-0.5">
                      <Check size={12} />
                      <span>Delivered</span>
                    </span>
                  ) : null}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
