import { useCallback, useEffect, useRef, useState } from 'react';
import { getCached, setCached, updateBadgeCounts } from '../lib/cache';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FollowRelationStatus, NotificationItem } from '../lib/types';
import { useAuth } from './useAuth';
import {
  cancelFollowRequestRpc,
  fetchMyFollowRequests,
  followUserRpc,
  getFriendlyFollowError,
  respondFollowRequestRpc,
  unfollowUser,
} from './useFollow';
import { useToast } from './useToast';

const NOTIF_CACHE_MAX_AGE = 5 * 60 * 1000;

let globalNotificationsRefreshTick = 0;
const refreshListeners = new Set<() => void>();

export function notifyNotificationsRefresh() {
  globalNotificationsRefreshTick += 1;
  refreshListeners.forEach((fn) => fn());
}

export function useNotifications() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { showToast } = useToast();

  const initialCached = userId
    ? getCached<NotificationItem[]>(`notifs_${userId}`, NOTIF_CACHE_MAX_AGE)
    : null;

  const [notifications, setNotifications] = useState<NotificationItem[]>(
    () => initialCached ?? []
  );
  const [unreadCount, setUnreadCount] = useState(() =>
    initialCached ? initialCached.filter((n) => !n.is_read).length : 0
  );
  const [followRequestCount, setFollowRequestCount] = useState(0);
  const [requestedActors, setRequestedActors] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(globalNotificationsRefreshTick);
  const hasDataRef = useRef((initialCached?.length ?? 0) > 0);
  hasDataRef.current = notifications.length > 0;

  useEffect(() => {
    updateBadgeCounts({ unreadNotifications: unreadCount });
  }, [unreadCount]);

  useEffect(() => {
    const listener = () => setRefreshTick((n) => n + 1);
    refreshListeners.add(listener);
    return () => {
      refreshListeners.delete(listener);
    };
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!userId || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    try {
      const [{ data, error: fetchErr }, reqList] = await Promise.all([
        supabase
          .from('notifications_view')
          .select(
            'id, type, post_id, comment_id, message, is_read, created_at, actor_id, actor_username, actor_name, actor_avatar, post_thumb, i_follow_actor'
          )
          .order('created_at', { ascending: false })
          .limit(80),
        fetchMyFollowRequests().catch(() => []),
      ]);

      if (fetchErr) throw fetchErr;
      const rows = (data ?? []) as NotificationItem[];
      setNotifications(rows);
      setUnreadCount(rows.filter((n) => !n.is_read).length);
      setFollowRequestCount(reqList.length);
      setCached(`notifs_${userId}`, rows);
      setError(null);
    } catch {
      if (!hasDataRef.current) {
        setError('Could not load your notifications right now.');
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (userId) {
      const cached = getCached<NotificationItem[]>(`notifs_${userId}`, NOTIF_CACHE_MAX_AGE);
      if (cached) {
        setNotifications(cached);
        setUnreadCount(cached.filter((n) => !n.is_read).length);
        setLoading(false);
      } else if (!hasDataRef.current) {
        setLoading(true);
      }
    }
    fetchNotifications();
  }, [fetchNotifications, refreshTick, userId]);

  // Realtime listener for notifications
  useEffect(() => {
    if (!userId || !isSupabaseConfigured) return;

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const channel = supabase
      .channel(`notifications-rt-${userId}-${uniqueId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          fetchNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchNotifications, userId]);

  const markAllRead = useCallback(async () => {
    if (!userId || !isSupabaseConfigured) return;
    try {
      await supabase.rpc('mark_notifications_read');
      window.setTimeout(() => {
        setUnreadCount(0);
        setNotifications((prev) => {
          const updated = prev.map((n) => ({ ...n, is_read: true }));
          setCached(`notifs_${userId}`, updated);
          return updated;
        });
        notifyNotificationsRefresh();
      }, 1000);
    } catch {
      // ignore non-blocking read sync failure
    }
  }, [userId]);

  const deleteNotification = useCallback(
    async (id: string) => {
      if (!userId || !isSupabaseConfigured) return;
      const prevList = notifications;
      setNotifications((curr) => curr.filter((n) => n.id !== id));
      setUnreadCount((curr) => {
        const target = prevList.find((n) => n.id === id);
        return target && !target.is_read ? Math.max(0, curr - 1) : curr;
      });

      try {
        const { error: delErr } = await supabase.from('notifications').delete().eq('id', id);
        if (delErr) throw delErr;
      } catch {
        setNotifications(prevList);
        showToast('Could not remove notification right now.', 'error');
      }
    },
    [notifications, showToast, userId]
  );

  const toggleFollowBack = useCallback(
    async (actorId: string, currentlyFollowing: boolean) => {
      if (!user || !isSupabaseConfigured) return;
      const currentlyRequested = Boolean(requestedActors[actorId]);

      if (currentlyRequested) {
        setRequestedActors((prev) => ({ ...prev, [actorId]: false }));
        try {
          await cancelFollowRequestRpc(actorId);
        } catch (err) {
          setRequestedActors((prev) => ({ ...prev, [actorId]: true }));
          showToast(getFriendlyFollowError(err), 'error');
        }
        return;
      }

      if (currentlyFollowing) {
        setNotifications((prev) =>
          prev.map((n) => (n.actor_id === actorId ? { ...n, i_follow_actor: false } : n))
        );
        try {
          await unfollowUser(user.id, actorId);
        } catch (err) {
          setNotifications((prev) =>
            prev.map((n) => (n.actor_id === actorId ? { ...n, i_follow_actor: true } : n))
          );
          showToast(getFriendlyFollowError(err), 'error');
        }
        return;
      }

      // Call follow_user RPC
      setNotifications((prev) =>
        prev.map((n) => (n.actor_id === actorId ? { ...n, i_follow_actor: true } : n))
      );
      try {
        const status: FollowRelationStatus = await followUserRpc(actorId);
        if (status === 'requested') {
          setNotifications((prev) =>
            prev.map((n) => (n.actor_id === actorId ? { ...n, i_follow_actor: false } : n))
          );
          setRequestedActors((prev) => ({ ...prev, [actorId]: true }));
        }
      } catch (err) {
        setNotifications((prev) =>
          prev.map((n) => (n.actor_id === actorId ? { ...n, i_follow_actor: false } : n))
        );
        showToast(getFriendlyFollowError(err), 'error');
      }
    },
    [requestedActors, showToast, user]
  );

  const respondToFollowRequestNotification = useCallback(
    async (notificationId: string, requesterId: string, accept: boolean) => {
      if (!user || !isSupabaseConfigured) return;
      try {
        await respondFollowRequestRpc(requesterId, accept);
        setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
        setFollowRequestCount((c) => {
          const next = Math.max(0, c - 1);
          updateBadgeCounts({ pendingFollowRequests: next });
          return next;
        });
        showToast(accept ? 'Follow request accepted! 🤝' : 'Follow request removed', 'info');
      } catch {
        showToast('Could not respond to follow request right now.', 'error');
      }
    },
    [showToast, user]
  );

  return {
    notifications,
    unreadCount,
    followRequestCount,
    requestedActors,
    loading,
    error,
    refresh: fetchNotifications,
    markAllRead,
    deleteNotification,
    toggleFollowBack,
    respondToFollowRequestNotification,
  };
}
