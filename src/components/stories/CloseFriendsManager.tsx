import { Check, Search, Star, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { PersonSummary } from '../../lib/types';
import { Avatar } from '../Avatar';
import { VerifiedBadge } from '../VerifiedBadge';

interface CloseFriendsManagerProps {
  open: boolean;
  onClose: () => void;
  onCountChange?: (count: number) => void;
}

export function CloseFriendsManager({
  open,
  onClose,
  onCountChange,
}: CloseFriendsManagerProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [people, setPeople] = useState<PersonSummary[]>([]);
  const [closeFriendIds, setCloseFriendIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!open || !user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [{ data: followerRows }, { data: followingRows }, { data: cfRows }] = await Promise.all([
        supabase.from('follows').select('follower_id').eq('following_id', user.id),
        supabase.from('follows').select('following_id').eq('follower_id', user.id),
        supabase.from('close_friends').select('friend_id').eq('user_id', user.id),
      ]);

      const cfSet = new Set((cfRows ?? []).map((r) => String(r.friend_id)));
      setCloseFriendIds(cfSet);
      onCountChange?.(cfSet.size);

      const friendIds = Array.from(
        new Set([
          ...(followerRows ?? []).map((r) => String(r.follower_id)),
          ...(followingRows ?? []).map((r) => String(r.following_id)),
          ...Array.from(cfSet),
        ])
      ).filter((id) => id !== user.id);

      if (friendIds.length === 0) {
        setPeople([]);
        return;
      }

      const { data: profilesData, error } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, county, is_verified')
        .in('id', friendIds)
        .order('display_name', { ascending: true });

      if (error) throw error;
      setPeople((profilesData ?? []) as PersonSummary[]);
    } catch {
      showToast('Could not load your friends list right now.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onCountChange, open, showToast, user]);

  useEffect(() => {
    if (open) {
      setSearch('');
      loadData();
    }
  }, [loadData, open]);

  const filteredPeople = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...people].sort((a, b) => {
      const aIn = closeFriendIds.has(a.id) ? 1 : 0;
      const bIn = closeFriendIds.has(b.id) ? 1 : 0;
      return bIn - aIn;
    });
    if (!q) return sorted;
    return sorted.filter(
      (p) =>
        p.username.toLowerCase().includes(q) ||
        p.display_name.toLowerCase().includes(q)
    );
  }, [closeFriendIds, people, search]);

  const toggleFriend = async (friendId: string) => {
    if (!user || !isSupabaseConfigured || togglingId) return;

    const currentlyAdded = closeFriendIds.has(friendId);
    const next = new Set(closeFriendIds);
    if (currentlyAdded) next.delete(friendId);
    else next.add(friendId);

    setCloseFriendIds(next);
    onCountChange?.(next.size);
    setTogglingId(friendId);

    try {
      if (currentlyAdded) {
        const { error } = await supabase
          .from('close_friends')
          .delete()
          .eq('user_id', user.id)
          .eq('friend_id', friendId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('close_friends')
          .insert({ user_id: user.id, friend_id: friendId });
        if (error && !String(error.message).toLowerCase().includes('duplicate')) {
          throw error;
        }
      }
    } catch {
      setCloseFriendIds(closeFriendIds);
      onCountChange?.(closeFriendIds.size);
      showToast('Could not update Close Friends right now.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Close Friends"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[78dvh] w-full max-w-[460px] flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="border-b border-black/6 dark:border-white/8 px-4 pt-2.5 pb-3 space-y-3">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white">
                <Star size={15} className="fill-white" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold leading-tight">Close Friends</h2>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                  {closeFriendIds.size}{' '}
                  {closeFriendIds.size === 1 ? 'person selected' : 'people selected'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Done"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <div className="relative flex items-center rounded-full border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 focus-within:border-emerald-500">
            <Search size={16} className="shrink-0 text-[#76768C]" />
            <input
              type="search"
              placeholder="Search followers & friends..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2 pb-safe">
          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8" />
              ))}
            </div>
          ) : filteredPeople.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <p className="font-display text-sm font-bold">No friends found</p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                Follow friends or gain followers to add them to your Close Friends list.
              </p>
            </div>
          ) : (
            filteredPeople.map((person) => {
              const selected = closeFriendIds.has(person.id);
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => toggleFriend(person.id)}
                  className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-emerald-500/45 bg-emerald-500/10'
                      : 'border-black/6 dark:border-white/8 hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      src={person.avatar_url}
                      name={person.display_name || person.username}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 truncate text-sm font-bold">
                        <span className="truncate">{person.display_name}</span>
                        {person.is_verified && <VerifiedBadge size={13} />}
                      </p>
                      <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                        @{person.username}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-black/20 dark:border-white/25'
                    }`}
                  >
                    {selected && <Check size={14} strokeWidth={3} />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </motion.div>
    </div>
  );
}
