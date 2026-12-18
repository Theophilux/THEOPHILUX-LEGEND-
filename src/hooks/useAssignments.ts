import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCached, setCached, updateBadgeCounts } from '../lib/cache';
import { getLevelInfo } from '../lib/levels';
import { MediaUploadError, uploadMedia } from '../lib/mediaUpload';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AssignmentItem, AssignmentStatus } from '../lib/types';
import { useAuth } from './useAuth';
import { notifyInboxRefresh } from './useConversations';
import { notifyXpRefresh } from './useXP';

const ASSIGNMENTS_CACHE_MAX_AGE = 3 * 60 * 1000;
const CELEBRATION_EVENT = 'tc:dare-celebration';
const REFRESH_EVENT = 'tc:assignments-refresh';

export interface CelebrationPayload {
  assignmentId: string;
  title: string;
  fromName: string;
  challengeXp: number;
  bonusXp: number;
  totalXp: number;
  totalGems: number;
  leveledUp: boolean;
  newLevel?: number;
  newLevelName?: string;
  newLevelEmoji?: string;
}

export function notifyAssignmentsRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
  }
}

export function extractSupabaseErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const obj = err as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
  return `${String(obj.message ?? '')} ${String(obj.details ?? '')} ${String(obj.hint ?? '')}`.toLowerCase();
}

export function mapSubmitAssignmentError(err: unknown): string {
  const msg = extractSupabaseErrorCode(err);
  if (msg.includes('proof_required')) return 'Add a photo or write at least 5 characters';
  if (msg.includes('expired')) return 'This dare has expired ⌛';
  if (msg.includes('already_submitted')) return 'Proof has already been sent for this dare ⏳';
  if (msg.includes('already_done')) return 'This dare is already approved ✅';
  if (msg.includes('closed')) return 'This dare is closed ❌';
  if (msg.includes('bad_proof')) return 'Please attach a valid proof photo or note.';
  if (msg.includes('adult_only')) return 'This dare is for 18+ members only.';
  return 'Could not send proof right now. Please try again.';
}

export function mapApproveAssignmentError(err: unknown): string {
  const msg = extractSupabaseErrorCode(err);
  if (msg.includes('pair_limit')) {
    return 'You have approved enough dares for this friend today. Try again tomorrow 💜';
  }
  if (msg.includes('daily_cap')) {
    return "This friend reached today's XP limit. Approve again tomorrow ⏳";
  }
  if (msg.includes('review_expired')) {
    return "This proof is older than 7 days and can't be approved. Ask your friend to send it again.";
  }
  if (msg.includes('not_submitted')) return 'No submitted proof is waiting for review.';
  if (msg.includes('not_found')) return 'This dare could not be found.';
  return 'Could not review this proof right now. Please try again.';
}

export function mapAssignOrVerifyError(err: unknown): string {
  const msg = extractSupabaseErrorCode(err);
  if (msg.includes('not_allowed')) return 'You can ask people once you follow each other 💛';
  if (msg.includes('already_sent')) return 'You already have an active dare for this challenge!';
  if (msg.includes('already_done')) return 'You already earned this one ✅';
  if (msg.includes('blocked')) return "You can't send this request to this person.";
  if (msg.includes('adult_only')) return 'This challenge is for 18+ members only.';
  return 'Could not send request right now. Please try again.';
}

function normalizeAssignment(raw: Record<string, unknown>): AssignmentItem {
  const statusRaw = String(raw.status ?? 'pending') as AssignmentStatus;
  return {
    id: String(raw.id ?? ''),
    challenge_id: String(raw.challenge_id ?? ''),
    status: statusRaw,
    message: raw.message ? String(raw.message) : null,
    due_at: raw.due_at ? String(raw.due_at) : null,
    created_at: String(raw.created_at ?? new Date().toISOString()),
    submitted_at: raw.submitted_at ? String(raw.submitted_at) : null,
    reviewed_at: raw.reviewed_at ? String(raw.reviewed_at) : null,
    completed_at: raw.completed_at ? String(raw.completed_at) : null,
    review_note: raw.review_note ? String(raw.review_note) : null,
    attempts: Math.max(0, Number(raw.attempts ?? 0) || 0),
    self_requested: Boolean(raw.self_requested),
    proof_url: raw.proof_url ? String(raw.proof_url) : null,
    proof_note: raw.proof_note ? String(raw.proof_note) : null,
    post_id: raw.post_id ? String(raw.post_id) : null,
    title: String(raw.title ?? 'Challenge'),
    description: raw.description ? String(raw.description) : null,
    category: String(raw.category ?? 'Fun'),
    xp: Math.max(0, Number(raw.xp ?? 0) || 0),
    difficulty: Math.min(3, Math.max(1, Number(raw.difficulty ?? 1) || 1)),
    from_user: String(raw.from_user ?? ''),
    from_username: String(raw.from_username ?? 'friend'),
    from_name: raw.from_name ? String(raw.from_name) : null,
    from_avatar: raw.from_avatar ? String(raw.from_avatar) : null,
    to_user: String(raw.to_user ?? ''),
    to_username: String(raw.to_username ?? 'friend'),
    to_name: raw.to_name ? String(raw.to_name) : null,
    to_avatar: raw.to_avatar ? String(raw.to_avatar) : null,
  };
}

function getSeenApprovedSet(userId: string): Set<string> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`tc_seen_approved_dares_${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : null;
  } catch {
    return null;
  }
}

function saveSeenApprovedSet(userId: string, ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `tc_seen_approved_dares_${userId}`,
      JSON.stringify(Array.from(ids).slice(-250))
    );
  } catch {
    // ignore storage quota
  }
}

function getLastKnownXp(userId: string, fallbackXp: number): number {
  if (typeof window === 'undefined') return fallbackXp;
  try {
    const raw = window.localStorage.getItem(`tc_last_celebrated_xp_${userId}`);
    if (raw === null) return fallbackXp;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : fallbackXp;
  } catch {
    return fallbackXp;
  }
}

function saveLastKnownXp(userId: string, xp: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`tc_last_celebrated_xp_${userId}`, String(xp));
  } catch {
    // ignore
  }
}

export function subscribeCelebrations(listener: (payload: CelebrationPayload) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<CelebrationPayload>;
    if (custom.detail) listener(custom.detail);
  };
  window.addEventListener(CELEBRATION_EVENT, handler);
  return () => {
    window.removeEventListener(CELEBRATION_EVENT, handler);
  };
}

export function useAssignments(options?: { enableCelebrationWatcher?: boolean }) {
  const { user, profile, refreshProfile } = useAuth();
  const userId = user?.id ?? null;
  const refreshProfileRef = useRef(refreshProfile);
  refreshProfileRef.current = refreshProfile;

  const cachedInit = userId
    ? getCached<AssignmentItem[]>(`assignments_${userId}`, ASSIGNMENTS_CACHE_MAX_AGE)
    : null;

  const [assignments, setAssignments] = useState<AssignmentItem[]>(() => cachedInit ?? []);
  const [loading, setLoading] = useState(!cachedInit);
  const [error, setError] = useState<string | null>(null);
  const hasDataRef = useRef((cachedInit?.length ?? 0) > 0);
  hasDataRef.current = assignments.length > 0;

  const profileXpRef = useRef<number>(Number(profile?.xp ?? 0) || 0);
  profileXpRef.current = Math.max(0, Number(profile?.xp ?? 0) || 0);

  const emitCelebrationForAssignment = useCallback(
    async (item: AssignmentItem) => {
      if (!userId || typeof window === 'undefined') return;
      const seen = getSeenApprovedSet(userId) ?? new Set<string>();
      if (seen.has(item.id)) return;
      seen.add(item.id);
      saveSeenApprovedSet(userId, seen);

      await refreshProfileRef.current();
      let nextXp = profileXpRef.current;
      if (isSupabaseConfigured) {
        const { data: xpRow } = await supabase
          .from('profiles')
          .select('xp')
          .eq('id', userId)
          .maybeSingle();
        if (xpRow && xpRow.xp !== undefined && xpRow.xp !== null) {
          nextXp = Math.max(0, Number(xpRow.xp) || 0);
        }
      }
      const prevXp = getLastKnownXp(userId, Math.max(0, nextXp - (item.xp + 5)));
      saveLastKnownXp(userId, nextXp);

      const prevLv = getLevelInfo(prevXp);
      const nextLv = getLevelInfo(nextXp);
      const totalXp = item.xp + 5;

      const payload: CelebrationPayload = {
        assignmentId: item.id,
        title: item.title,
        fromName: item.from_name || `@${item.from_username}`,
        challengeXp: item.xp,
        bonusXp: 5,
        totalXp,
        totalGems: totalXp,
        leveledUp: nextLv.level > prevLv.level,
        newLevel: nextLv.level,
        newLevelName: nextLv.name,
        newLevelEmoji: nextLv.emoji,
      };

      window.dispatchEvent(new CustomEvent(CELEBRATION_EVENT, { detail: payload }));
      notifyXpRefresh();
    },
    [userId]
  );

  const checkNewApprovals = useCallback(
    (rows: AssignmentItem[], forceLatestUnseen = false) => {
      if (!userId || !options?.enableCelebrationWatcher) return;
      const completedForMe = rows.filter(
        (a) => a.to_user === userId && a.status === 'completed'
      );

      const existingSeen = getSeenApprovedSet(userId);
      if (existingSeen === null && !forceLatestUnseen) {
        // First time initializing storage: celebrate only if approved very recently (< 10 min)
        const now = Date.now();
        const seeded = new Set<string>();
        let freshCandidate: AssignmentItem | null = null;
        for (const item of completedForMe) {
          const ts = new Date(item.completed_at || item.reviewed_at || item.created_at).getTime();
          if (!freshCandidate && now - ts < 10 * 60 * 1000) {
            freshCandidate = item;
          } else {
            seeded.add(item.id);
          }
        }
        saveSeenApprovedSet(userId, seeded);
        saveLastKnownXp(userId, profileXpRef.current);
        if (freshCandidate) {
          void emitCelebrationForAssignment(freshCandidate);
        }
        return;
      }

      const seenSet = existingSeen ?? new Set<string>();
      const newlyCompleted = completedForMe.filter((a) => !seenSet.has(a.id));
      if (newlyCompleted.length > 0) {
        // Celebrate the newest one, mark older unseen ones seen cleanly
        const [newest, ...rest] = newlyCompleted;
        for (const extra of rest) {
          seenSet.add(extra.id);
        }
        saveSeenApprovedSet(userId, seenSet);
        void emitCelebrationForAssignment(newest);
      }
    },
    [emitCelebrationForAssignment, options?.enableCelebrationWatcher, userId]
  );

  const fetchAssignments = useCallback(
    async (forceCelebration = false) => {
      if (!userId || !isSupabaseConfigured) {
        setAssignments([]);
        setLoading(false);
        return [];
      }

      try {
        const { data, error: fetchErr } = await supabase
          .from('my_assignments')
          .select(
            'id, challenge_id, status, message, due_at, created_at, submitted_at, reviewed_at, completed_at, review_note, attempts, self_requested, proof_url, proof_note, post_id, title, description, category, xp, difficulty, from_user, from_username, from_name, from_avatar, to_user, to_username, to_name, to_avatar'
          )
          .order('created_at', { ascending: false });

        if (fetchErr) throw fetchErr;
        const normalized = ((data ?? []) as Array<Record<string, unknown>>).map(
          normalizeAssignment
        );
        setAssignments(normalized);
        setCached(`assignments_${userId}`, normalized);
        setError(null);
        checkNewApprovals(normalized, forceCelebration);
        return normalized;
      } catch {
        if (!hasDataRef.current) {
          setError('Could not load your dares right now.');
        }
        return [];
      } finally {
        setLoading(false);
      }
    },
    [checkNewApprovals, userId]
  );

  useEffect(() => {
    if (!userId) {
      setAssignments([]);
      setLoading(false);
      return;
    }

    const cached = getCached<AssignmentItem[]>(
      `assignments_${userId}`,
      ASSIGNMENTS_CACHE_MAX_AGE
    );
    if (cached) {
      setAssignments(cached);
      setLoading(false);
    } else if (!hasDataRef.current) {
      setLoading(true);
    }
    void fetchAssignments(false);
  }, [fetchAssignments, userId]);

  // Listen for manual refreshes and realtime updates
  useEffect(() => {
    if (!userId || !isSupabaseConfigured) return;

    const handleRefresh = () => {
      void fetchAssignments(false);
    };
    window.addEventListener(REFRESH_EVENT, handleRefresh);

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const channel = supabase
      .channel(`assignments-rt-${userId}-${uniqueId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'challenge_assignments' },
        () => {
          void fetchAssignments(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as { type?: string } | null;
          if (row?.type === 'dare_approved') {
            void fetchAssignments(true);
          } else if (
            row?.type === 'dare' ||
            row?.type === 'dare_submitted' ||
            row?.type === 'dare_rejected' ||
            row?.type === 'dare_verify'
          ) {
            void fetchAssignments(false);
          }
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener(REFRESH_EVENT, handleRefresh);
      supabase.removeChannel(channel);
    };
  }, [fetchAssignments, userId]);

  const forMeAssignments = useMemo(() => {
    if (!user) return [];
    const priority: Record<AssignmentStatus, number> = {
      pending: 0,
      accepted: 1,
      submitted: 2,
      completed: 3,
      rejected: 4,
      declined: 5,
    };
    return assignments
      .filter((a) => a.to_user === user.id && a.status !== 'declined')
      .sort((a, b) => {
        const aRedo = a.status === 'accepted' && Boolean(a.review_note) ? -0.5 : 0;
        const bRedo = b.status === 'accepted' && Boolean(b.review_note) ? -0.5 : 0;
        const diff = priority[a.status] + aRedo - (priority[b.status] + bRedo);
        if (diff !== 0) return diff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [assignments, user]);

  const sentAssignments = useMemo(() => {
    if (!user) return [];
    return assignments.filter((a) => a.from_user === user.id);
  }, [assignments, user]);

  const toReviewAssignments = useMemo(
    () => sentAssignments.filter((a) => a.status === 'submitted'),
    [sentAssignments]
  );

  const otherSentAssignments = useMemo(
    () => sentAssignments.filter((a) => a.status !== 'submitted'),
    [sentAssignments]
  );

  const pendingForMeCount = useMemo(
    () => forMeAssignments.filter((a) => a.status === 'pending').length,
    [forMeAssignments]
  );

  const redoForMeCount = useMemo(
    () => forMeAssignments.filter((a) => a.status === 'accepted' && Boolean(a.review_note)).length,
    [forMeAssignments]
  );

  const toReviewCount = toReviewAssignments.length;
  const totalBadgeCount = pendingForMeCount + toReviewCount + redoForMeCount;

  useEffect(() => {
    updateBadgeCounts({ pendingDares: totalBadgeCount });
  }, [totalBadgeCount]);

  // Actions — zero optimistic mutations for submit/approve
  const respondAssignment = useCallback(
    async (aid: string, accept: boolean): Promise<void> => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Please sign in first.');
      }
      const { error: rpcErr } = await supabase.rpc('respond_assignment', { aid, accept });
      if (rpcErr) throw rpcErr;
      await fetchAssignments(false);
      notifyAssignmentsRefresh();
    },
    [fetchAssignments, user]
  );

  const submitAssignment = useCallback(
    async (params: {
      assignment: AssignmentItem;
      note: string;
      photoBlob: Blob | null;
    }): Promise<void> => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Please sign in first.');
      }

      const trimmedNote = params.note.trim();
      if (!params.photoBlob && trimmedNote.length < 5) {
        throw new Error('Add a photo or write at least 5 characters');
      }

      let photoUrl: string | null = null;
      if (params.photoBlob) {
        try {
          photoUrl = await uploadMedia(params.photoBlob, 'proof', undefined, {
            fileName: 'proof.jpg',
          });
        } catch (err) {
          if (err instanceof MediaUploadError) {
            throw new Error(err.message);
          }
          throw new Error('Could not upload your photo proof. Please try again.');
        }
      }

      const { error: rpcErr } = await supabase.rpc('submit_assignment', {
        aid: params.assignment.id,
        note: trimmedNote || null,
        photo: photoUrl,
        proof_post: null,
      });

      if (rpcErr) {
        throw new Error(mapSubmitAssignmentError(rpcErr));
      }

      // Notify friend in DM (best effort, never blocks proof submission)
      if (params.assignment.from_user && params.assignment.from_user !== user.id) {
        try {
          const { data: cid } = await supabase.rpc('get_or_create_dm', {
            other: params.assignment.from_user,
          });
          if (cid) {
            await supabase.from('messages').insert({
              conversation_id: String(cid),
              sender_id: user.id,
              body: `✅ I finished: ${params.assignment.title}. Please check my proof in Challenges.`,
            });
            notifyInboxRefresh();
          }
        } catch {
          // Non-blocking DM notification
        }
      }

      await fetchAssignments(false);
      notifyAssignmentsRefresh();
    },
    [fetchAssignments, user]
  );

  const approveAssignment = useCallback(
    async (params: {
      assignment: AssignmentItem;
      ok: boolean;
      review?: string;
    }): Promise<{ earnedXp: number }> => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Please sign in first.');
      }

      const { data: rpcData, error: rpcErr } = await supabase.rpc('approve_assignment', {
        aid: params.assignment.id,
        ok: params.ok,
        review: params.review?.trim() || null,
      });

      if (rpcErr) {
        throw new Error(mapApproveAssignmentError(rpcErr));
      }

      let earnedXp = params.assignment.xp + 5;
      if (typeof rpcData === 'number') {
        earnedXp = rpcData;
      } else if (rpcData && typeof rpcData === 'object' && 'xp' in rpcData) {
        earnedXp = Number((rpcData as { xp: unknown }).xp) || earnedXp;
      }

      await fetchAssignments(false);
      notifyAssignmentsRefresh();
      notifyXpRefresh();
      return { earnedXp };
    },
    [fetchAssignments, user]
  );

  const assignChallenge = useCallback(
    async (params: {
      toUserId: string;
      challengeId: string;
      message?: string;
      dueDays: number;
    }): Promise<void> => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Please sign in first.');
      }
      const { error: rpcErr } = await supabase.rpc('assign_challenge', {
        to_id: params.toUserId,
        cid: params.challengeId,
        msg: params.message?.trim() || null,
        due_days: params.dueDays,
      });
      if (rpcErr) {
        throw new Error(mapAssignOrVerifyError(rpcErr));
      }
      await fetchAssignments(false);
      notifyAssignmentsRefresh();
    },
    [fetchAssignments, user]
  );

  const requestVerification = useCallback(
    async (params: {
      challengeId: string;
      verifierId: string;
      message?: string;
      dueDays: number;
    }): Promise<void> => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Please sign in first.');
      }
      const { error: rpcErr } = await supabase.rpc('request_verification', {
        cid: params.challengeId,
        verifier: params.verifierId,
        msg: params.message?.trim() || null,
        due_days: params.dueDays,
      });
      if (rpcErr) {
        throw new Error(mapAssignOrVerifyError(rpcErr));
      }
      await fetchAssignments(false);
      notifyAssignmentsRefresh();
    },
    [fetchAssignments, user]
  );

  return {
    assignments,
    forMeAssignments,
    sentAssignments,
    toReviewAssignments,
    otherSentAssignments,
    pendingForMeCount,
    redoForMeCount,
    toReviewCount,
    totalBadgeCount,
    loading,
    error,
    refresh: () => fetchAssignments(false),
    respondAssignment,
    submitAssignment,
    approveAssignment,
    assignChallenge,
    requestVerification,
  };
}
