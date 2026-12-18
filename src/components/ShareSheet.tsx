import { Check, Copy, Loader2, MessageCircle, Search, Send, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { notifyInboxRefresh } from '../hooks/useConversations';
import { useToast } from '../hooks/useToast';
import { buildAppShareUrl } from '../lib/cache';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ConversationInboxItem, FeedPost, PersonSummary } from '../lib/types';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface ShareSheetProps {
  post: FeedPost;
  onClose: () => void;
}

interface ShareTarget {
  key: string;
  title: string;
  subtitle: string;
  avatarUrl: string | null;
  isVerified?: boolean;
  conversationId?: string;
  userId?: string;
}

export function ShareSheet({ post, onClose }: ShareSheetProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [targets, setTargets] = useState<ShareTarget[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [optionalNote, setOptionalNote] = useState('');
  const [sendingMap, setSendingMap] = useState<Record<string, boolean>>({});
  const [sentMap, setSentMap] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const postUrl = buildAppShareUrl(`/post/${post.id}`);

  useEffect(() => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const [inboxRes, followsRes] = await Promise.all([
          supabase.rpc('my_inbox'),
          supabase.from('follows').select('following_id').eq('follower_id', user.id),
        ]);

        const inboxRows = (!inboxRes.error && Array.isArray(inboxRes.data)
          ? inboxRes.data
          : []) as ConversationInboxItem[];

        const list: ShareTarget[] = [];
        const seenUserIds = new Set<string>();

        for (const conv of inboxRows) {
          if (conv.other_user_id) {
            seenUserIds.add(conv.other_user_id);
          }
          list.push({
            key: `conv-${conv.conversation_id}`,
            title: conv.is_group
              ? conv.title || 'Group chat'
              : conv.other_display_name || conv.other_username || 'Chat',
            subtitle: conv.is_group
              ? 'Group chat'
              : conv.other_username
              ? `@${conv.other_username}`
              : 'Direct chat',
            avatarUrl: conv.other_avatar_url,
            isVerified: conv.other_is_verified,
            conversationId: conv.conversation_id,
            userId: conv.other_user_id ?? undefined,
          });
        }

        const friendIds = (followsRes.data ?? [])
          .map((f) => String(f.following_id))
          .filter((id) => !seenUserIds.has(id));

        if (friendIds.length > 0) {
          const { data: profilesData } = await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url, county, is_verified')
            .in('id', friendIds)
            .limit(30);

          for (const p of (profilesData ?? []) as PersonSummary[]) {
            list.push({
              key: `user-${p.id}`,
              title: p.display_name || p.username,
              subtitle: `@${p.username}`,
              avatarUrl: p.avatar_url,
              isVerified: p.is_verified,
              userId: p.id,
            });
          }
        }

        if (!cancelled) setTargets(list);
      } catch {
        if (!cancelled) setTargets([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const filteredTargets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return targets;
    return targets.filter(
      (t) =>
        t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q)
    );
  }, [searchQuery, targets]);

  const handleSendToTarget = async (target: ShareTarget) => {
    if (!user || !isSupabaseConfigured || sendingMap[target.key] || sentMap[target.key]) return;
    setSendingMap((prev) => ({ ...prev, [target.key]: true }));

    try {
      let targetConversationId = target.conversationId;
      if (!targetConversationId && target.userId) {
        const { data, error: dmErr } = await supabase.rpc('get_or_create_dm', {
          other: target.userId,
        });
        if (dmErr) throw dmErr;
        targetConversationId = String(data);
      }

      if (!targetConversationId) throw new Error('No conversation found');

      const { error: msgErr } = await supabase.from('messages').insert({
        conversation_id: targetConversationId,
        sender_id: user.id,
        post_id: post.id,
        body: optionalNote.trim() || null,
      });

      if (msgErr) throw msgErr;

      notifyInboxRefresh();
      setSentMap((prev) => ({ ...prev, [target.key]: true }));
      showToast(`Sent to ${target.title}! ✈️`, 'success');
    } catch {
      showToast('Could not send post to that chat right now.', 'error');
    } finally {
      setSendingMap((prev) => ({ ...prev, [target.key]: false }));
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(postUrl);
      setCopied(true);
      showToast('Link copied to clipboard! 🔗', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy link.', 'error');
    }
  };

  const handleWhatsAppShare = () => {
    const text = encodeURIComponent(
      `Check out @${post.username}'s post on Theophilux Connect:\n${postUrl}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `@${post.username} on Theophilux Connect`,
          text: post.caption || 'Check out this post on Theophilux Connect!',
          url: postUrl,
        });
      } catch {
        // cancelled
      }
    } else {
      handleCopyLink();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share post"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[84dvh] w-full max-w-[440px] flex-col rounded-t-[32px] sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-[#111118] dark:text-[#F5F5FA] shadow-2xl overflow-hidden pb-safe"
      >
        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-5 py-4">
          <h3 className="font-display text-base font-bold">Share post</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search + optional note */}
        <div className="px-4 pt-3 pb-2 space-y-2 border-b border-black/6 dark:border-white/8">
          <div className="relative flex items-center rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3">
            <Search size={15} className="text-[#76768C] shrink-0" />
            <input
              type="search"
              placeholder="Search chats & friends..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[40px] bg-transparent px-2 text-xs focus:outline-none"
            />
          </div>
          <input
            type="text"
            maxLength={140}
            placeholder="Write a message (optional)..."
            value={optionalNote}
            onChange={(e) => setOptionalNote(e.target.value)}
            className="w-full min-h-[38px] rounded-xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3 text-xs focus:border-[#EC4899] focus:outline-none"
          />
        </div>

        {/* Chats & Friends list */}
        <div className="flex-1 overflow-y-auto px-4 py-2 space-y-1.5">
          {loading ? (
            <div className="space-y-2.5 py-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8" />
              ))}
            </div>
          ) : filteredTargets.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#76768C] dark:text-[#9898B0]">
              {searchQuery ? 'No matching chats or friends found.' : 'No chats or friends yet.'}
            </p>
          ) : (
            filteredTargets.map((target) => {
              const isSent = Boolean(sentMap[target.key]);
              const isSending = Boolean(sendingMap[target.key]);
              return (
                <div
                  key={target.key}
                  className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar src={target.avatarUrl} name={target.title} size="md" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 truncate text-sm font-bold">
                        <span className="truncate">{target.title}</span>
                        {target.isVerified && <VerifiedBadge size={13} />}
                      </p>
                      <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                        {target.subtitle}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isSent || isSending}
                    onClick={() => handleSendToTarget(target)}
                    className={`flex min-h-[36px] min-w-[72px] items-center justify-center gap-1 rounded-full px-3.5 text-xs font-bold transition-all cursor-pointer ${
                      isSent
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-brand-gradient text-white shadow-sm active:scale-95'
                    }`}
                  >
                    {isSending ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : isSent ? (
                      <>
                        <Check size={13} />
                        <span>Sent</span>
                      </>
                    ) : (
                      <>
                        <Send size={12} />
                        <span>Send</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom quick actions */}
        <div className="grid grid-cols-3 gap-2.5 border-t border-black/6 dark:border-white/8 p-4">
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-black/8 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] px-3 text-xs font-bold cursor-pointer active:scale-95"
          >
            {copied ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} />}
            <span>{copied ? 'Copied' : 'Copy link'}</span>
          </button>

          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600/15 px-3 text-xs font-bold text-emerald-600 dark:text-emerald-400 cursor-pointer active:scale-95"
          >
            <MessageCircle size={15} />
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={handleNativeShare}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-brand-gradient px-3 text-xs font-bold text-white shadow-sm cursor-pointer active:scale-95"
          >
            <Share2 size={15} />
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
}
