import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteMedia } from '../lib/mediaDelete';
import { MediaUploadError, uploadMedia } from '../lib/mediaUpload';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ChatMessage, MessageReaction } from '../lib/types';
import { useAuth } from './useAuth';
import { notifyInboxRefresh } from './useConversations';
import { useToast } from './useToast';

const PAGE_SIZE = 30;
const MESSAGE_SELECT =
  'id, conversation_id, sender_id, body, media_url, reply_to, audio_url, audio_seconds, story_id, post_id, edited_at, created_at';

interface UseMessagesOptions {
  conversationId: string;
  onIncomingMessage?: () => void;
}

export function useMessages({ conversationId, onIncomingMessage }: UseMessagesOptions) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reactionsByMsg, setReactionsByMsg] = useState<Record<string, MessageReaction[]>>({});
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  const reactionsRef = useRef<Record<string, MessageReaction[]>>(reactionsByMsg);
  reactionsRef.current = reactionsByMsg;

  const onIncomingRef = useRef(onIncomingMessage);
  onIncomingRef.current = onIncomingMessage;

  const loadReactionsForIds = useCallback(async (messageIds: string[]) => {
    if (messageIds.length === 0 || !isSupabaseConfigured) return;
    try {
      const { data, error: reactErr } = await supabase
        .from('message_reactions')
        .select('message_id, user_id, emoji')
        .in('message_id', messageIds);

      if (reactErr || !Array.isArray(data)) return;

      setReactionsByMsg((prev) => {
        const next = { ...prev };
        for (const id of messageIds) {
          next[id] = [];
        }
        for (const r of data as MessageReaction[]) {
          const mid = String(r.message_id);
          if (!next[mid]) next[mid] = [];
          next[mid].push({
            message_id: mid,
            user_id: String(r.user_id),
            emoji: String(r.emoji),
          });
        }
        return next;
      });
    } catch {
      // Non-blocking
    }
  }, []);

  const loadLatest = useCallback(async () => {
    if (!conversationId || !user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('messages')
        .select(MESSAGE_SELECT)
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (fetchErr) throw fetchErr;

      const rows = ((data ?? []) as ChatMessage[]).reverse();
      setMessages(rows);
      setHasMoreOlder((data ?? []).length === PAGE_SIZE);
      await loadReactionsForIds(rows.map((r) => r.id));
    } catch {
      setError('Could not load messages right now.');
    } finally {
      setLoading(false);
    }
  }, [conversationId, loadReactionsForIds, user]);

  useEffect(() => {
    setReactionsByMsg({});
    loadLatest();
  }, [loadLatest]);

  // Realtime subscription for messages and reactions
  useEffect(() => {
    if (!conversationId || !user || !isSupabaseConfigured) return;

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(`chat-messages-${conversationId}-${uniqueId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as ChatMessage | undefined;
          if (!row?.id) return;

          if (messagesRef.current.some((m) => m.id === row.id)) return;

          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            return [...prev, row];
          });

          if (row.sender_id !== user.id) {
            onIncomingRef.current?.();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as ChatMessage | undefined;
          if (!row?.id) return;
          setMessages((prev) =>
            prev.map((m) => (m.id === row.id ? { ...m, ...row } : m))
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const deletedId = payload.old?.id ? String(payload.old.id) : null;
          if (!deletedId) return;
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'message_reactions',
        },
        (payload) => {
          const newRow = payload.new as Partial<MessageReaction> | undefined;
          const oldRow = payload.old as Partial<MessageReaction> | undefined;
          const targetMsgId = String(newRow?.message_id ?? oldRow?.message_id ?? '');
          if (!targetMsgId) return;
          if (!messagesRef.current.some((m) => m.id === targetMsgId)) return;

          loadReactionsForIds([targetMsgId]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, loadReactionsForIds, user]);

  const loadOlder = useCallback(async (): Promise<boolean> => {
    if (!conversationId || !user || loadingOlder || !hasMoreOlder || !isSupabaseConfigured) {
      return false;
    }

    const oldest = messagesRef.current.find((m) => !m.id.startsWith('temp-'));
    if (!oldest) return false;

    setLoadingOlder(true);
    try {
      const { data, error: olderErr } = await supabase
        .from('messages')
        .select(MESSAGE_SELECT)
        .eq('conversation_id', conversationId)
        .lt('created_at', oldest.created_at)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (olderErr) throw olderErr;

      const olderRows = ((data ?? []) as ChatMessage[]).reverse();
      setHasMoreOlder((data ?? []).length === PAGE_SIZE);

      if (olderRows.length > 0) {
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          const uniqueOlder = olderRows.filter((m) => !seen.has(m.id));
          return [...uniqueOlder, ...prev];
        });
        await loadReactionsForIds(olderRows.map((r) => r.id));
      }
      return olderRows.length > 0;
    } catch {
      showToast('Could not load older messages right now.', 'error');
      return false;
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, hasMoreOlder, loadReactionsForIds, loadingOlder, showToast, user]);

  const executeSend = useCallback(
    async (
      tempId: string,
      params: {
        body: string | null;
        mediaBlob?: Blob;
        audioBlob?: Blob;
        audioSeconds?: number | null;
        audioMimeType?: string;
        replyTo?: string | null;
        storyId?: string | null;
        postId?: string | null;
      }
    ) => {
      if (!user || !conversationId || !isSupabaseConfigured) return;

      try {
        let uploadedUrl: string | null = null;
        if (params.mediaBlob) {
          uploadedUrl = await uploadMedia(params.mediaBlob, 'chat_media', undefined, {
            fileName: 'chat.jpg',
          });
        }

        let uploadedAudioUrl: string | null = null;
        if (params.audioBlob) {
          const mimeHint = (params.audioMimeType || params.audioBlob.type || '').toLowerCase();
          const isMp4 = mimeHint.includes('mp4') || mimeHint.includes('m4a');
          const isOgg = mimeHint.includes('ogg');
          const isMpeg = mimeHint.includes('mpeg') || mimeHint.includes('mp3');
          const ext = isMp4 ? 'm4a' : isOgg ? 'ogg' : isMpeg ? 'mp3' : 'webm';
          uploadedAudioUrl = await uploadMedia(params.audioBlob, 'voice', undefined, {
            fileName: `voice.${ext}`,
          });
        }

        const { data: inserted, error: insertErr } = await supabase
          .from('messages')
          .insert({
            conversation_id: conversationId,
            sender_id: user.id,
            body: params.body?.trim() || null,
            media_url: uploadedUrl,
            audio_url: uploadedAudioUrl,
            audio_seconds: params.audioSeconds ?? null,
            reply_to: params.replyTo ?? null,
            story_id: params.storyId ?? null,
            post_id: params.postId ?? null,
          })
          .select(MESSAGE_SELECT)
          .single();

        if (insertErr) throw insertErr;

        const saved = inserted as ChatMessage;
        setMessages((prev) => {
          const withoutTemp = prev.filter((m) => m.id !== tempId);
          if (withoutTemp.some((m) => m.id === saved.id)) {
            return withoutTemp;
          }
          return [...withoutTemp, saved];
        });
        notifyInboxRefresh();
      } catch (err) {
        console.error('UPLOAD_ERROR', err);
        if (err instanceof MediaUploadError) {
          if (err.code === 'slow_down' || err.code === 'too_big' || err.code === 'unauthorized') {
            showToast(err.message, 'warning');
          }
        }
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, clientStatus: 'failed' } : m))
        );
      }
    },
    [conversationId, showToast, user]
  );

  const sendMessage = useCallback(
    async (params: {
      body?: string;
      mediaBlob?: Blob;
      localPreviewUrl?: string;
      audioBlob?: Blob;
      audioSeconds?: number;
      audioMimeType?: string;
      replyTo?: string | null;
      storyId?: string | null;
      postId?: string | null;
    }) => {
      if (!user || !conversationId || !isSupabaseConfigured) return;
      const trimmedBody = params.body?.trim() || null;
      if (!trimmedBody && !params.mediaBlob && !params.audioBlob && !params.postId) return;

      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const optimisticMsg: ChatMessage = {
        id: tempId,
        conversation_id: conversationId,
        sender_id: user.id,
        body: trimmedBody,
        media_url: null,
        audio_url: params.audioBlob ? URL.createObjectURL(params.audioBlob) : null,
        audio_seconds: params.audioSeconds ?? null,
        reply_to: params.replyTo ?? null,
        story_id: params.storyId ?? null,
        post_id: params.postId ?? null,
        localPreviewUrl: params.localPreviewUrl,
        pendingBlob: params.mediaBlob,
        pendingAudioBlob: params.audioBlob,
        pendingAudioMime: params.audioMimeType,
        created_at: new Date().toISOString(),
        clientStatus: 'sending',
      };

      setMessages((prev) => [...prev, optimisticMsg]);
      await executeSend(tempId, {
        body: trimmedBody,
        mediaBlob: params.mediaBlob,
        audioBlob: params.audioBlob,
        audioSeconds: params.audioSeconds,
        audioMimeType: params.audioMimeType,
        replyTo: params.replyTo,
        storyId: params.storyId,
        postId: params.postId,
      });
    },
    [conversationId, executeSend, user]
  );

  const retryMessage = useCallback(
    async (tempId: string) => {
      const target = messagesRef.current.find((m) => m.id === tempId);
      if (!target) return;

      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, clientStatus: 'sending' } : m))
      );
      await executeSend(tempId, {
        body: target.body,
        mediaBlob: target.pendingBlob,
        audioBlob: target.pendingAudioBlob,
        audioSeconds: target.audio_seconds,
        audioMimeType: target.pendingAudioMime,
        replyTo: target.reply_to,
        storyId: target.story_id,
        postId: target.post_id,
      });
    },
    [executeSend]
  );

  const editMessage = useCallback(
    async (messageId: string, nextBody: string) => {
      if (!user || !isSupabaseConfigured) return false;
      const clean = nextBody.trim();
      if (!clean) return false;

      const prevList = messagesRef.current;
      const editedAt = new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, body: clean, edited_at: editedAt } : m))
      );

      try {
        const { error: updErr } = await supabase
          .from('messages')
          .update({ body: clean, edited_at: editedAt })
          .eq('id', messageId)
          .eq('sender_id', user.id);

        if (updErr) throw updErr;
        notifyInboxRefresh();
        return true;
      } catch {
        setMessages(prevList);
        showToast('Could not edit message right now.', 'error');
        return false;
      }
    },
    [showToast, user]
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      if (!user || !isSupabaseConfigured) return;
      if (messageId.startsWith('temp-')) {
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
        return;
      }

      const prevList = messagesRef.current;
      const targetMsg = prevList.find((m) => m.id === messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));

      try {
        const { error: delErr } = await supabase
          .from('messages')
          .delete()
          .eq('id', messageId)
          .eq('sender_id', user.id);
        if (delErr) throw delErr;
        if (targetMsg) {
          void deleteMedia([targetMsg.media_url, targetMsg.audio_url]);
        }
        notifyInboxRefresh();
      } catch {
        setMessages(prevList);
        showToast('Could not delete that message right now.', 'error');
      }
    },
    [showToast, user]
  );

  const toggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!user || !isSupabaseConfigured || messageId.startsWith('temp-')) return;

      const prevForMsg = reactionsRef.current[messageId] ?? [];
      const mine = prevForMsg.find((r) => r.user_id === user.id);
      const removing = mine?.emoji === emoji;

      const nextForMsg = removing
        ? prevForMsg.filter((r) => r.user_id !== user.id)
        : [
            ...prevForMsg.filter((r) => r.user_id !== user.id),
            { message_id: messageId, user_id: user.id, emoji },
          ];

      setReactionsByMsg((prev) => ({ ...prev, [messageId]: nextForMsg }));

      try {
        if (removing) {
          const { error: delErr } = await supabase
            .from('message_reactions')
            .delete()
            .eq('message_id', messageId)
            .eq('user_id', user.id);
          if (delErr) throw delErr;
        } else {
          const { error: upsErr } = await supabase
            .from('message_reactions')
            .upsert(
              { message_id: messageId, user_id: user.id, emoji },
              { onConflict: 'message_id,user_id' }
            );
          if (upsErr) throw upsErr;
        }
      } catch {
        setReactionsByMsg((prev) => ({ ...prev, [messageId]: prevForMsg }));
        showToast('Could not update reaction.', 'error');
      }
    },
    [showToast, user]
  );

  return {
    messages,
    reactionsByMsg,
    loading,
    loadingOlder,
    hasMoreOlder,
    error,
    reload: loadLatest,
    loadOlder,
    sendMessage,
    retryMessage,
    editMessage,
    deleteMessage,
    toggleReaction,
  };
}
