import type { RealtimeChannel } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuth } from './useAuth';

interface TypingUser {
  userId: string;
  name: string;
  expiresAt: number;
}

export function useTyping(conversationId: string) {
  const { user, profile } = useAuth();
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const stopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!conversationId || !user || !isSupabaseConfigured) return;

    const channel = supabase.channel(`typing:${conversationId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const senderId = payload?.user_id ? String(payload.user_id) : '';
        const name = payload?.name ? String(payload.name) : 'Someone';
        const isTyping = Boolean(payload?.typing);

        if (!senderId || senderId === user.id) return;

        setTypingUsers((prev) => {
          const without = prev.filter((t) => t.userId !== senderId);
          if (!isTyping) return without;
          return [...without, { userId: senderId, name, expiresAt: Date.now() + 4000 }];
        });
      })
      .subscribe();

    channelRef.current = channel;

    const pruneInterval = window.setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        const active = prev.filter((t) => t.expiresAt > now);
        return active.length === prev.length ? prev : active;
      });
    }, 800);

    return () => {
      window.clearInterval(pruneInterval);
      if (stopTimerRef.current !== null) {
        window.clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [conversationId, user]);

  const notifyTyping = useCallback(
    (isTyping: boolean) => {
      const channel = channelRef.current;
      if (!channel || !user) return;

      const myName =
        profile?.display_name ||
        profile?.username ||
        user.user_metadata?.display_name ||
        'Someone';

      if (stopTimerRef.current !== null) {
        window.clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }

      if (!isTyping) {
        lastSentAtRef.current = 0;
        channel.send({
          type: 'broadcast',
          event: 'typing',
          payload: { user_id: user.id, name: myName, typing: false },
        });
        return;
      }

      const now = Date.now();
      if (now - lastSentAtRef.current >= 2000) {
        lastSentAtRef.current = now;
        channel.send({
          type: 'broadcast',
          event: 'typing',
          payload: { user_id: user.id, name: myName, typing: true },
        });
      }

      stopTimerRef.current = window.setTimeout(() => {
        lastSentAtRef.current = 0;
        channel.send({
          type: 'broadcast',
          event: 'typing',
          payload: { user_id: user.id, name: myName, typing: false },
        });
      }, 3600);
    },
    [profile?.display_name, profile?.username, user]
  );

  return {
    typingUsers,
    notifyTyping,
  };
}
