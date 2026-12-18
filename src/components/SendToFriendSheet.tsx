import { Loader2, Search, Send, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { notifyInboxRefresh } from '../hooks/useConversations';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PersonSummary } from '../lib/types';
import { Avatar } from './Avatar';

interface SendToFriendSheetProps {
  title?: string;
  messageText: string;
  onClose: () => void;
}

export function SendToFriendSheet({
  title = 'Send to a friend',
  messageText,
  onClose,
}: SendToFriendSheetProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [friends, setFriends] = useState<PersonSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [sendingToId, setSendingToId] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;
    (async () => {
      setLoading(true);
      try {
        const { data: followRows, error: fErr } = await supabase
          .from('follows')
          .select('following_id')
          .eq('follower_id', user.id);
        if (fErr) throw fErr;

        const ids = (followRows ?? []).map((r) => String(r.following_id));
        if (ids.length === 0) {
          if (active) setFriends([]);
          return;
        }

        const { data: profilesData, error: pErr } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, county')
          .in('id', ids);
        if (pErr) throw pErr;

        if (active) {
          setFriends((profilesData ?? []) as PersonSummary[]);
        }
      } catch {
        if (active) setFriends([]);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [user]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (f) =>
        f.display_name.toLowerCase().includes(q) || f.username.toLowerCase().includes(q)
    );
  }, [friends, searchText]);

  const handleSend = async (friend: PersonSummary) => {
    if (!user || sendingToId || !isSupabaseConfigured) return;

    setSendingToId(friend.id);
    try {
      const { data: cid, error: dmErr } = await supabase.rpc('get_or_create_dm', {
        other: friend.id,
      });
      if (dmErr) throw dmErr;
      if (!cid) throw new Error('No conversation returned');

      const { error: msgErr } = await supabase.from('messages').insert({
        conversation_id: String(cid),
        sender_id: user.id,
        body: messageText,
      });
      if (msgErr) throw msgErr;

      notifyInboxRefresh();
      showToast(`Sent to @${friend.username}! 💬`, 'success');
      onClose();
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message).toLowerCase()
          : '';
      if (msg.includes('not_allowed')) {
        showToast('You can message this person once you follow each other 💛', 'info');
      } else if (msg.includes('blocked')) {
        showToast("You can't message this person.", 'error');
      } else {
        showToast('Could not send right now. Please try again.', 'error');
      }
    } finally {
      setSendingToId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[72dvh] w-full max-w-[460px] flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
          <h2 className="font-display text-base font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-4 pt-3 pb-2 space-y-2.5">
          <div className="rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] px-3.5 py-2.5 text-xs text-[#525266] dark:text-[#B4B4C7] line-clamp-2">
            {messageText}
          </div>

          <div className="flex items-center rounded-full border border-black/10 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5">
            <Search size={15} className="shrink-0 text-[#76768C]" />
            <input
              type="search"
              placeholder="Search people you follow..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full min-h-[42px] bg-transparent px-2.5 text-sm focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-5 space-y-2">
          {loading ? (
            <div className="space-y-2 pt-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-14 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
              {friends.length === 0
                ? 'Follow friends first so you can send them challenges and scores!'
                : 'No matching friends found.'}
            </p>
          ) : (
            filtered.map((friend) => (
              <button
                key={friend.id}
                type="button"
                disabled={Boolean(sendingToId)}
                onClick={() => handleSend(friend)}
                className="flex min-h-[58px] w-full items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 px-3 py-2 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.04] cursor-pointer"
              >
                <Avatar src={friend.avatar_url} name={friend.display_name} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{friend.display_name}</p>
                  <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                    @{friend.username}
                  </p>
                </div>
                {sendingToId === friend.id ? (
                  <Loader2 size={16} className="animate-spin text-[#EC4899]" />
                ) : (
                  <Send size={16} className="text-[#EC4899]" />
                )}
              </button>
            ))
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
