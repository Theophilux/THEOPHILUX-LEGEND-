import { Check, LogOut, Pencil, Search, UserPlus, Users, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { notifyInboxRefresh } from '../hooks/useConversations';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ChatMemberProfile, PersonSummary } from '../lib/types';
import { Avatar } from './Avatar';
import { GradientButton } from './GradientButton';
import { VerifiedBadge } from './VerifiedBadge';

interface GroupInfoSheetProps {
  open: boolean;
  conversationId: string;
  title: string;
  members: ChatMemberProfile[];
  isClassChat: boolean;
  classId?: string | null;
  onClose: () => void;
  onTitleUpdated?: (newTitle: string) => void;
  onMembersAdded?: () => void;
}

export function GroupInfoSheet({
  open,
  conversationId,
  title,
  members,
  isClassChat,
  classId,
  onClose,
  onTitleUpdated,
  onMembersAdded,
}: GroupInfoSheetProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(title);
  const [savingTitle, setSavingTitle] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [friends, setFriends] = useState<PersonSummary[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendSearch, setFriendSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [addingMembers, setAddingMembers] = useState(false);

  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    setTitleInput(title);
    setEditingTitle(false);
    setAddOpen(false);
    setSelectedIds([]);
  }, [open, title]);

  const memberIdsSet = useMemo(() => new Set(members.map((m) => m.user_id)), [members]);

  const openAddMembers = async () => {
    if (!user || !isSupabaseConfigured) return;
    setAddOpen(true);
    setFriendsLoading(true);
    setSelectedIds([]);
    setFriendSearch('');
    try {
      const [{ data: followingRows }, { data: followerRows }] = await Promise.all([
        supabase.from('follows').select('following_id').eq('follower_id', user.id),
        supabase.from('follows').select('follower_id').eq('following_id', user.id),
      ]);

      const followerSet = new Set((followerRows ?? []).map((r) => String(r.follower_id)));
      const mutualIds = (followingRows ?? [])
        .map((r) => String(r.following_id))
        .filter((id) => followerSet.has(id) && !memberIdsSet.has(id));

      if (mutualIds.length === 0) {
        setFriends([]);
        return;
      }

      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, county, is_verified')
        .in('id', mutualIds)
        .order('display_name', { ascending: true });

      setFriends((profilesData ?? []) as PersonSummary[]);
    } catch {
      showToast('Could not load friends right now.', 'error');
    } finally {
      setFriendsLoading(false);
    }
  };

  const filteredFriends = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (f) => f.username.toLowerCase().includes(q) || f.display_name.toLowerCase().includes(q)
    );
  }, [friendSearch, friends]);

  const handleRename = async () => {
    const clean = titleInput.trim();
    if (!clean || !isSupabaseConfigured || savingTitle) return;
    setSavingTitle(true);
    try {
      const { error } = await supabase.rpc('rename_group', {
        cid: conversationId,
        new_title: clean,
      });
      if (error) throw error;
      onTitleUpdated?.(clean);
      notifyInboxRefresh();
      setEditingTitle(false);
      showToast('Group renamed ✨', 'success');
    } catch {
      showToast('Could not rename this group right now.', 'error');
    } finally {
      setSavingTitle(false);
    }
  };

  const handleAddMembers = async () => {
    if (selectedIds.length === 0 || !isSupabaseConfigured || addingMembers) return;
    setAddingMembers(true);
    try {
      const { error } = await supabase.rpc('add_group_members', {
        cid: conversationId,
        member_ids: selectedIds,
      });
      if (error) throw error;
      showToast(`Added ${selectedIds.length} ${selectedIds.length === 1 ? 'friend' : 'friends'}!`, 'success');
      setAddOpen(false);
      setSelectedIds([]);
      onMembersAdded?.();
    } catch {
      showToast('Could not add those friends right now.', 'error');
    } finally {
      setAddingMembers(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (!isSupabaseConfigured || leaving) return;
    setLeaving(true);
    try {
      const { error } = await supabase.rpc('leave_conversation', { cid: conversationId });
      if (error) throw error;
      notifyInboxRefresh();
      showToast('You left the group', 'info');
      setConfirmLeaveOpen(false);
      onClose();
      navigate('/chats', { replace: true });
    } catch {
      showToast('Could not leave group right now.', 'error');
    } finally {
      setLeaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Group info"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[78dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="border-b border-black/6 dark:border-white/8 px-4 pt-2.5 pb-4">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
          <div className="flex items-center justify-between gap-2">
            <div className="w-10" aria-hidden="true" />
            {editingTitle && !isClassChat ? (
              <div className="flex flex-1 items-center gap-1.5">
                <input
                  type="text"
                  maxLength={50}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="min-h-[38px] flex-1 rounded-xl border border-[#EC4899] bg-[#F6F6FA] dark:bg-[#0B0B12] px-3 text-sm font-bold focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingTitle || !titleInput.trim()}
                  onClick={handleRename}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-gradient text-white cursor-pointer"
                >
                  <Check size={15} />
                </button>
              </div>
            ) : (
              <div className="flex min-w-0 items-center gap-1.5 px-2">
                <h2 className="font-display text-base font-bold truncate">{title}</h2>
                {!isClassChat && (
                  <button
                    type="button"
                    onClick={() => setEditingTitle(true)}
                    aria-label="Rename group"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Pencil size={13} />
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close group info"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
          <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
            <Users size={13} />
            <span>
              {members.length} {members.length === 1 ? 'member' : 'members'}
            </span>
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 pb-safe">
          {isClassChat ? (
            <div className="rounded-2xl border border-[#7C3AED]/25 bg-[#7C3AED]/10 p-3.5 text-center space-y-2">
              <p className="text-xs font-semibold text-[#525266] dark:text-[#D4D4E5]">
                Manage this chat from the class page
              </p>
              {classId && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/classes/${classId}`);
                  }}
                  className="text-xs font-bold text-[#EC4899] hover:underline cursor-pointer"
                >
                  Open class page →
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={openAddMembers}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] text-xs font-bold hover:border-[#EC4899] cursor-pointer"
              >
                <UserPlus size={15} className="text-[#EC4899]" />
                <span>Add members</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(true)}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/10 text-xs font-bold text-rose-500 hover:bg-rose-500/15 cursor-pointer"
              >
                <LogOut size={15} />
                <span>Leave group</span>
              </button>
            </div>
          )}

          {/* Add Members Subpanel */}
          {addOpen && !isClassChat && (
            <div className="rounded-2xl border border-[#EC4899]/30 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold">Add friends to group</p>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="text-xs font-semibold text-[#76768C] hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="flex items-center rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3">
                <Search size={14} className="text-[#76768C]" />
                <input
                  type="search"
                  placeholder="Search friends..."
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  className="min-h-[38px] flex-1 bg-transparent px-2 text-xs focus:outline-none"
                />
              </div>

              {friendsLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-11 animate-pulse rounded-xl bg-black/8 dark:bg-white/10" />
                  ))}
                </div>
              ) : filteredFriends.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#76768C]">
                  No eligible friends left to add.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {filteredFriends.map((f) => {
                    const selected = selectedIds.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          setSelectedIds((prev) =>
                            prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                          )
                        }
                        className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left cursor-pointer ${
                          selected
                            ? 'border-[#EC4899] bg-[#EC4899]/10'
                            : 'border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar src={f.avatar_url} name={f.display_name || f.username} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold">{f.display_name}</p>
                            <p className="truncate text-[11px] text-[#76768C]">@{f.username}</p>
                          </div>
                        </div>
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                            selected
                              ? 'border-[#EC4899] bg-[#EC4899] text-white'
                              : 'border-black/20 dark:border-white/25'
                          }`}
                        >
                          {selected && <Check size={11} strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedIds.length > 0 && (
                <GradientButton onClick={handleAddMembers} loading={addingMembers}>
                  Add {selectedIds.length} {selectedIds.length === 1 ? 'member' : 'members'}
                </GradientButton>
              )}
            </div>
          )}

          {/* Members list */}
          <div className="space-y-2">
            {members.map((member) => (
              <button
                key={member.user_id}
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/profile/${member.user_id}`);
                }}
                className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 px-3 py-2 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
              >
                <Avatar
                  src={member.avatar_url}
                  name={member.display_name || member.username}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-sm font-bold">
                    <span className="truncate">{member.display_name}</span>
                    {member.is_verified && <VerifiedBadge size={13} />}
                  </p>
                  <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                    @{member.username}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Confirm Leave Group Modal */}
      {confirmLeaveOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Leave group"
          onClick={() => setConfirmLeaveOpen(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 text-center shadow-2xl"
          >
            <h3 className="font-display text-base font-bold">Leave &ldquo;{title}&rdquo;?</h3>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              You won&apos;t receive new messages from this group unless someone adds you back.
            </p>
            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setConfirmLeaveOpen(false)}>
                Cancel
              </GradientButton>
              <button
                type="button"
                disabled={leaving}
                onClick={handleLeaveGroup}
                className="min-h-[48px] flex-1 rounded-full bg-rose-600 px-4 text-sm font-bold text-white cursor-pointer"
              >
                {leaving ? 'Leaving...' : 'Leave'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
