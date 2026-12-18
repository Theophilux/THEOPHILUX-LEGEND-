import { Check, MessageSquarePlus, Search, Users, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { notifyInboxRefresh } from '../hooks/useConversations';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PersonSummary } from '../lib/types';
import { Avatar } from './Avatar';
import { GradientButton } from './GradientButton';
import { TextInput } from './TextInput';

interface NewChatSheetProps {
  open: boolean;
  onClose: () => void;
}

interface FollowCandidate extends PersonSummary {
  isMutual: boolean;
}

export function NewChatSheet({ open, onClose }: NewChatSheetProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'dm' | 'group'>('dm');
  const [searchText, setSearchText] = useState('');
  const [candidates, setCandidates] = useState<FollowCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Group state
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  const loadFollowing = useCallback(async () => {
    if (!user || !isSupabaseConfigured || !open) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [{ data: followingRows }, { data: followerRows }] = await Promise.all([
        supabase.from('follows').select('following_id').eq('follower_id', user.id),
        supabase.from('follows').select('follower_id').eq('following_id', user.id),
      ]);

      const followingIds = (followingRows ?? []).map((r) => String(r.following_id));
      const followerSet = new Set((followerRows ?? []).map((r) => String(r.follower_id)));

      if (followingIds.length === 0) {
        setCandidates([]);
        return;
      }

      const { data: profilesData, error: profErr } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, county')
        .in('id', followingIds)
        .order('display_name', { ascending: true });

      if (profErr) throw profErr;

      setCandidates(
        ((profilesData ?? []) as PersonSummary[]).map((p) => ({
          ...p,
          isMutual: followerSet.has(p.id),
        }))
      );
    } catch {
      showToast('Could not load your friends list right now.', 'error');
    } finally {
      setLoading(false);
    }
  }, [open, showToast, user]);

  useEffect(() => {
    if (open) {
      setSearchText('');
      setGroupTitle('');
      setSelectedIds([]);
      loadFollowing();
    }
  }, [loadFollowing, open]);

  const filteredList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const base = mode === 'group' ? candidates.filter((c) => c.isMutual) : candidates;
    if (!q) return base;
    return base.filter(
      (c) =>
        c.username.toLowerCase().includes(q) ||
        c.display_name.toLowerCase().includes(q)
    );
  }, [candidates, mode, searchText]);

  if (!open) return null;

  const handleStartDm = async (person: FollowCandidate) => {
    if (!isSupabaseConfigured || busyId) return;
    setBusyId(person.id);
    try {
      const { data, error } = await supabase.rpc('get_or_create_dm', {
        other: person.id,
      });

      if (error) {
        const msg = (error.message || '').toLowerCase();
        if (msg.includes('not_allowed')) {
          showToast('You can message this person once you follow each other 💛', 'info');
          return;
        }
        if (msg.includes('blocked')) {
          showToast("You can't message this person.", 'error');
          return;
        }
        throw error;
      }

      const cid = String(data);
      notifyInboxRefresh();
      onClose();
      navigate(`/chats/${cid}`);
    } catch {
      showToast('Could not open chat right now. Try again!', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const toggleGroupMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreateGroup = async () => {
    const cleanTitle = groupTitle.trim();
    if (!cleanTitle) {
      showToast('Give your group a fun name first!', 'warning');
      return;
    }
    if (selectedIds.length < 2) {
      showToast('Pick at least 2 mutual friends for a group.', 'warning');
      return;
    }

    setCreatingGroup(true);
    try {
      const { data, error } = await supabase.rpc('create_group', {
        group_title: cleanTitle,
        member_ids: selectedIds,
      });
      if (error) throw error;

      const cid = String(data);
      notifyInboxRefresh();
      onClose();
      navigate(`/chats/${cid}`);
    } catch {
      showToast('Could not create group right now. Make sure you are mutual friends!', 'error');
    } finally {
      setCreatingGroup(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New chat"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[82dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        {/* Header */}
        <div className="border-b border-black/6 dark:border-white/8 px-4 pt-2.5 pb-3 space-y-3">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
          <div className="flex items-center justify-between">
            <div className="w-10" aria-hidden="true" />
            <h2 className="font-display text-base font-bold">New chat</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X size={18} />
            </button>
          </div>

          {/* Segmented Mode Selector */}
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-black/5 dark:bg-[#0B0B12] p-1">
            <button
              type="button"
              onClick={() => setMode('dm')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'dm'
                  ? 'bg-white dark:bg-[#1C1C29] text-[#111118] dark:text-white shadow-sm'
                  : 'text-[#76768C] dark:text-[#9898B0]'
              }`}
            >
              <MessageSquarePlus size={14} />
              <span>New message</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('group')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'group'
                  ? 'bg-white dark:bg-[#1C1C29] text-[#111118] dark:text-white shadow-sm'
                  : 'text-[#76768C] dark:text-[#9898B0]'
              }`}
            >
              <Users size={14} />
              <span>New group</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {mode === 'group' && (
            <TextInput
              label="Group name"
              placeholder="e.g. Westlands Weekend Crew"
              maxLength={50}
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
            />
          )}

          {/* Search box */}
          <div className="relative flex items-center rounded-full border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 focus-within:border-[#EC4899]">
            <Search size={16} className="shrink-0 text-[#76768C]" />
            <input
              type="search"
              placeholder={
                mode === 'group'
                  ? 'Search mutual friends (pick 2+)...'
                  : 'Search people you follow...'
              }
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
            />
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-2xl bg-black/5 dark:bg-white/8" />
              ))}
            </div>
          ) : filteredList.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold">
                {mode === 'group'
                  ? 'No mutual friends found yet'
                  : 'Follow some friends first to start a chat'}
              </p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                {mode === 'group'
                  ? 'Groups can only add friends who follow you back.'
                  : 'Tap Search on the Home feed to find your crew.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredList.map((person) => {
                const isSelected = selectedIds.includes(person.id);
                const isBusy = busyId === person.id;

                return (
                  <button
                    key={person.id}
                    type="button"
                    disabled={Boolean(busyId)}
                    onClick={() =>
                      mode === 'dm' ? handleStartDm(person) : toggleGroupMember(person.id)
                    }
                    className={`flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      mode === 'group' && isSelected
                        ? 'border-[#EC4899] bg-[#EC4899]/10'
                        : 'border-black/6 dark:border-white/8 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <Avatar
                      src={person.avatar_url}
                      name={person.display_name || person.username}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{person.display_name}</p>
                      <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                        @{person.username}
                        {mode === 'dm' && person.isMutual ? ' · Mutual' : ''}
                      </p>
                    </div>

                    {mode === 'group' ? (
                      <div
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                          isSelected
                            ? 'border-[#EC4899] bg-[#EC4899] text-white'
                            : 'border-black/20 dark:border-white/25'
                        }`}
                      >
                        {isSelected && <Check size={13} strokeWidth={3} />}
                      </div>
                    ) : isBusy ? (
                      <span className="text-xs font-semibold text-[#EC4899]">Opening...</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {mode === 'group' && (
          <div className="border-t border-black/8 dark:border-white/10 p-4 pb-safe">
            <GradientButton
              onClick={handleCreateGroup}
              loading={creatingGroup}
              disabled={selectedIds.length < 2 || !groupTitle.trim()}
            >
              Create group ({selectedIds.length} selected)
            </GradientButton>
          </div>
        )}
      </motion.div>
    </div>
  );
}
