import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCached, setCached, updateBadgeCounts } from '../lib/cache';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ConversationInboxItem } from '../lib/types';
import { useAuth } from './useAuth';
import { useToast } from './useToast';

const INBOX_CACHE_MAX_AGE = 5 * 60 * 1000;

export function notifyInboxRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tc:inbox-refresh'));
  }
}

function sortInbox(items: ConversationInboxItem[]): ConversationInboxItem[] {
  return [...items].sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) return pinDiff;
    const ta = a.last_at ? new Date(a.last_at).getTime() : 0;
    const tb = b.last_at ? new Date(b.last_at).getTime() : 0;
    return tb - ta;
  });
}

export function useConversations() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { showToast } = useToast();
  const cacheKey = userId ? `inbox_${userId}` : '';
  const initialCached = cacheKey
    ? getCached<ConversationInboxItem[]>(cacheKey, INBOX_CACHE_MAX_AGE)
    : null;

  const [conversations, setConversations] = useState<ConversationInboxItem[]>(
    () => initialCached ?? []
  );
  const [loading, setLoading] = useState(!initialCached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasDataRef = useRef((initialCached?.length ?? 0) > 0);
  hasDataRef.current = conversations.length > 0;

  const fetchConversations = useCallback(
    async (isRefresh = false) => {
      if (!userId || !isSupabaseConfigured) {
        setConversations([]);
        setLoading(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      }
      setError(null);

      try {
        const { data, error: rpcErr } = await supabase.rpc('my_conversations');
        if (rpcErr) throw rpcErr;

        const sorted = sortInbox((data ?? []) as ConversationInboxItem[]);
        setConversations(sorted);
        setCached(`inbox_${userId}`, sorted);
      } catch {
        setError((prev) => (hasDataRef.current ? prev : 'Could not load your chats right now.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    if (!userId) {
      setConversations([]);
      setLoading(false);
      return;
    }
    const cached = getCached<ConversationInboxItem[]>(`inbox_${userId}`, INBOX_CACHE_MAX_AGE);
    if (cached) {
      setConversations(cached);
      setLoading(false);
    } else if (!hasDataRef.current) {
      setLoading(true);
    }
    fetchConversations(false);
  }, [fetchConversations, userId]);

  // Realtime refresh when any message arrives or local read/send occurs
  useEffect(() => {
    if (!userId || !isSupabaseConfigured) return;

    const handleLocalRefresh = () => {
      fetchConversations(false);
    };
    window.addEventListener('tc:inbox-refresh', handleLocalRefresh);

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(`inbox-messages-${userId}-${uniqueId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        () => {
          fetchConversations(false);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages' },
        () => {
          fetchConversations(false);
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('tc:inbox-refresh', handleLocalRefresh);
      supabase.removeChannel(channel);
    };
  }, [fetchConversations, userId]);

  // Unread badge ignores muted chats
  const totalUnread = useMemo(
    () =>
      conversations.reduce(
        (sum, c) => (c.muted ? sum : sum + Math.max(0, Number(c.unread_count ?? 0))),
        0
      ),
    [conversations]
  );

  useEffect(() => {
    updateBadgeCounts({ unreadChats: totalUnread });
  }, [totalUnread]);

  const togglePin = useCallback(
    async (conversationId: string) => {
      if (!user || !isSupabaseConfigured) return;
      const target = conversations.find((c) => c.conversation_id === conversationId);
      if (!target) return;

      const nextPinned = !Boolean(target.pinned);
      const prev = conversations;

      setConversations((curr) =>
        sortInbox(
          curr.map((c) =>
            c.conversation_id === conversationId ? { ...c, pinned: nextPinned } : c
          )
        )
      );

      try {
        const { error: updErr } = await supabase
          .from('conversation_members')
          .update({ pinned: nextPinned })
          .eq('conversation_id', conversationId)
          .eq('user_id', user.id);
        if (updErr) throw updErr;
        showToast(nextPinned ? 'Chat pinned 📌' : 'Chat unpinned', 'info');
      } catch {
        setConversations(prev);
        showToast('Could not update pin state.', 'error');
      }
    },
    [conversations, showToast, user]
  );

  const toggleMute = useCallback(
    async (conversationId: string) => {
      if (!user || !isSupabaseConfigured) return;
      const target = conversations.find((c) => c.conversation_id === conversationId);
      if (!target) return;

      const nextMuted = !Boolean(target.muted);
      const prev = conversations;

      setConversations((curr) =>
        curr.map((c) =>
          c.conversation_id === conversationId ? { ...c, muted: nextMuted } : c
        )
      );

      try {
        const { error: updErr } = await supabase
          .from('conversation_members')
          .update({ muted: nextMuted })
          .eq('conversation_id', conversationId)
          .eq('user_id', user.id);
        if (updErr) throw updErr;
        showToast(nextMuted ? 'Notifications muted 🔕' : 'Notifications unmuted 🔔', 'info');
      } catch {
        setConversations(prev);
        showToast('Could not update mute setting.', 'error');
      }
    },
    [conversations, showToast, user]
  );

  const leaveConversation = useCallback(
    async (conversationId: string) => {
      if (!user || !isSupabaseConfigured) return false;
      const prev = conversations;
      setConversations((curr) => curr.filter((c) => c.conversation_id !== conversationId));

      try {
        const { error: rpcErr } = await supabase.rpc('leave_conversation', {
          cid: conversationId,
        });
        if (rpcErr) throw rpcErr;
        showToast('Chat removed', 'info');
        return true;
      } catch {
        setConversations(prev);
        showToast('Class chats must be left from the class page.', 'error');
        return false;
      }
    },
    [conversations, showToast, user]
  );

  const refresh = useCallback(async () => {
    await fetchConversations(true);
  }, [fetchConversations]);

  return {
    conversations,
    totalUnread,
    loading,
    refreshing,
    error,
    refresh,
    togglePin,
    toggleMute,
    leaveConversation,
  };
}
