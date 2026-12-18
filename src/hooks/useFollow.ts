import { useCallback, useEffect, useState } from 'react';
import { updateBadgeCounts } from '../lib/cache';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FollowRelationStatus, FollowRequestItem, RelationshipStatus } from '../lib/types';

function extractRpcErrorCode(err: unknown): string {
  if (!err) return '';
  if (typeof err === 'string') return err.toLowerCase();
  if (typeof err === 'object') {
    const obj = err as { message?: unknown; details?: unknown; hint?: unknown };
    return `${obj.message ?? ''} ${obj.details ?? ''} ${obj.hint ?? ''}`.toLowerCase();
  }
  return '';
}

export function getFriendlyFollowError(err: unknown): string {
  const code = extractRpcErrorCode(err);
  if (code.includes('blocked')) return "You can't follow this user.";
  if (code.includes('not_allowed')) return 'Following this account is not allowed right now.';
  if (code.includes('not_found')) return 'This account was not found.';
  return 'Could not update follow status right now.';
}

export async function followUserRpc(targetId: string): Promise<FollowRelationStatus> {
  const { data, error } = await supabase.rpc('follow_user', { target: targetId });
  if (error) throw error;
  const status = String(data ?? '').toLowerCase();
  if (status === 'requested') return 'requested';
  return 'following';
}

export async function cancelFollowRequestRpc(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_follow_request', { target: targetId });
  if (error) throw error;
}

export async function unfollowUser(myUserId: string, targetId: string): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', myUserId)
    .eq('following_id', targetId);
  if (error) throw error;
}

export async function fetchRelationshipStatus(targetId: string): Promise<RelationshipStatus> {
  const { data, error } = await supabase.rpc('relationship_status', { target: targetId });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') {
    return { status: 'none', can_view: true, is_private: false };
  }
  const r = row as Record<string, unknown>;
  const rawStatus = String(r.status ?? 'none').toLowerCase();
  const status: FollowRelationStatus =
    rawStatus === 'following' || rawStatus === 'requested' ? rawStatus : 'none';
  return {
    status,
    can_view: r.can_view !== false,
    is_private: Boolean(r.is_private),
  };
}

export async function fetchMyFollowRequests(): Promise<FollowRequestItem[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc('my_follow_requests');
  if (error) throw error;
  const rows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;
  const mapped: FollowRequestItem[] = rows.map((r) => ({
    user_id: String(r.user_id ?? ''),
    username: String(r.username ?? 'member'),
    display_name: String(r.display_name ?? r.username ?? 'Member'),
    avatar_url: r.avatar_url ? String(r.avatar_url) : null,
    requested_at: String(r.requested_at ?? new Date().toISOString()),
  }));
  updateBadgeCounts({ pendingFollowRequests: mapped.length });
  return mapped;
}

export async function respondFollowRequestRpc(requesterId: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc('respond_follow_request', {
    requester: requesterId,
    accept,
  });
  if (error) throw error;
}

export function useFollowRequests(enabled: boolean) {
  const [requests, setRequests] = useState<FollowRequestItem[]>([]);
  const [loading, setLoading] = useState(enabled);

  const refresh = useCallback(async () => {
    if (!enabled || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    try {
      const list = await fetchMyFollowRequests();
      setRequests(list);
    } catch {
      // ignore quietly on background sync
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { requests, setRequests, loading, refresh };
}
