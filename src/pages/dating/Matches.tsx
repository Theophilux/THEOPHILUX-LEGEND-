import {
  Bookmark,
  Check,
  Loader2,
  MessageSquare,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { notifyInboxRefresh, useConversations } from '../../hooks/useConversations';
import {
  openLoungeChat,
  useLoungeFavorites,
  useLoungeWaves,
  useOpenLoungeMembers,
} from '../../hooks/useDating';
import { useToast } from '../../hooks/useToast';
import { getCleanIntentLabel } from '../../lib/loungeAffinity';
import { formatTimeAgo } from '../../lib/timeUtils';
import type { LoungeWaveItem } from '../../lib/types';

interface MatchesProps {
  onGoDiscover: () => void;
}

type ConnectionsTab = 'received' | 'sent' | 'saved' | 'chats';

export function Matches({ onGoDiscover }: MatchesProps) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const {
    received,
    sent,
    respondWave,
    loading: wavesLoading,
    error: wavesError,
    refresh: refreshWaves,
  } = useLoungeWaves(true);
  const { conversations, loading: convosLoading, refresh: refreshConvos } = useConversations();
  const { favoriteIds, toggleFavorite } = useLoungeFavorites();
  const { members, refresh: refreshMembers } = useOpenLoungeMembers(true);

  const [subTab, setSubTab] = useState<ConnectionsTab>('received');
  const [busyId, setBusyId] = useState<string | null>(null);

  const directChats = useMemo(
    () => conversations.filter((c) => !c.is_group).slice(0, 30),
    [conversations]
  );

  const savedMembers = useMemo(
    () => members.filter((m) => favoriteIds.has(m.user_id)),
    [favoriteIds, members]
  );

  const handleOpenChat = async (userId: string) => {
    if (busyId) return;
    setBusyId(userId);
    try {
      const cid = await openLoungeChat(userId);
      notifyInboxRefresh();
      navigate(`/chats/${cid}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not open conversation right now.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondWave = async (wave: LoungeWaveItem, accept: boolean) => {
    if (busyId) return;
    setBusyId(wave.id);
    try {
      const cid = await respondWave(wave, accept);
      if (accept && cid) {
        notifyInboxRefresh();
        showToast(`Connected with ${wave.display_name}.`, 'success');
        navigate(`/chats/${cid}`);
      } else if (!accept) {
        showToast('Wave dismissed.', 'info');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not update wave right now.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const loading = wavesLoading && convosLoading;

  const tabs: Array<{ id: ConnectionsTab; label: string; count: number }> = [
    { id: 'received', label: 'Received', count: received.length },
    { id: 'sent', label: 'Sent', count: sent.length },
    { id: 'saved', label: 'Saved', count: savedMembers.length },
    { id: 'chats', label: 'Chats', count: directChats.length },
  ];

  return (
    <div className="flex flex-1 flex-col px-4 pt-4 pb-8 space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h2 className="font-editorial text-[26px] font-semibold leading-none">
            Connections
          </h2>
          <p className="mt-1 text-xs text-[#76768C] dark:text-[#9898B0]">
            Waves, shortlist, and direct conversations
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void refreshWaves();
            void refreshConvos();
            void refreshMembers();
          }}
          aria-label="Refresh connections"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-black/10 dark:border-white/12 text-[#76768C] hover:text-[#111118] dark:hover:text-white cursor-pointer"
        >
          <RefreshCw size={15} />
        </button>
      </div>

      {/* Sub-navigation */}
      <div
        role="tablist"
        aria-label="Connection categories"
        className="grid grid-cols-4 gap-1 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] p-1"
      >
        {tabs.map((tab) => {
          const selected = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[38px] rounded-xl px-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                selected
                  ? 'bg-[#111118] text-white dark:bg-[#F3D98B] dark:text-[#111118]'
                  : 'text-[#76768C] hover:text-[#111118] dark:hover:text-white'
              }`}
            >
              {tab.label}
              {tab.count > 0 && (
                <span className="ml-1 opacity-75 tabular-nums">{tab.count}</span>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-18 rounded-2xl bg-black/8 dark:bg-white/8" />
          ))}
        </div>
      ) : wavesError && subTab === 'received' ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
          <p className="text-sm text-rose-500 dark:text-rose-200">{wavesError}</p>
          <GradientButton variant="secondary" fullWidth={false} onClick={refreshWaves}>
            Retry
          </GradientButton>
        </div>
      ) : subTab === 'received' ? (
        received.length === 0 ? (
          <div className="my-auto rounded-[24px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] p-8 text-center space-y-3">
            <Sparkles size={24} className="mx-auto text-[#D4AF37]" />
            <p className="font-editorial text-2xl font-semibold">No received waves yet</p>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0] max-w-[260px] mx-auto leading-relaxed">
              When someone waves or sends you a personal introduction, it appears right here.
            </p>
            <div className="pt-1 flex justify-center">
              <GradientButton fullWidth={false} onClick={onGoDiscover}>
                Visit Lounge
              </GradientButton>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-black/6 dark:divide-white/8 overflow-hidden rounded-[22px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D]">
            {received.map((wave) => {
              const busy = busyId === wave.id;
              return (
                <div key={wave.id} className="space-y-2.5 px-4 py-3.5">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/profile/${wave.actor_id}`)}
                      className="shrink-0 cursor-pointer"
                    >
                      <Avatar
                        src={wave.avatar_url}
                        name={wave.display_name}
                        size="md"
                        ring={wave.status === 'pending'}
                      />
                    </button>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate font-editorial text-[20px] font-semibold leading-tight">
                          {wave.display_name}
                          {wave.age_years ? (
                            <span className="ml-1.5 font-sans text-xs font-normal text-[#76768C] tabular-nums">
                              {wave.age_years}
                            </span>
                          ) : null}
                        </p>
                        <span className="shrink-0 text-[11px] text-[#76768C] tabular-nums">
                          {formatTimeAgo(wave.created_at)}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                        {wave.message || 'Sent you a wave in Theophilux Lounge'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    {wave.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRespondWave(wave, false)}
                        aria-label="Dismiss wave"
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-black/10 dark:border-white/12 px-3 text-[11px] font-medium text-[#76768C] hover:text-rose-500 cursor-pointer"
                      >
                        <X size={13} />
                        <span>Dismiss</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRespondWave(wave, true)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full lounge-cta px-4 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      {busy ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : wave.status === 'accepted' ? (
                        <>
                          <MessageSquare size={12} />
                          <span>Open Chat</span>
                        </>
                      ) : (
                        <>
                          <Check size={13} />
                          <span>Wave Back &amp; Chat</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : subTab === 'sent' ? (
        sent.length === 0 ? (
          <div className="my-auto rounded-[24px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] p-8 text-center space-y-3">
            <Sparkles size={24} className="mx-auto text-[#D4AF37]" />
            <p className="font-editorial text-2xl font-semibold">No sent waves yet</p>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Tap Wave on anyone in the Lounge to introduce yourself.
            </p>
            <div className="pt-1 flex justify-center">
              <GradientButton fullWidth={false} onClick={onGoDiscover}>
                Explore Lounge
              </GradientButton>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-black/6 dark:divide-white/8 overflow-hidden rounded-[22px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D]">
            {sent.map((wave) => {
              const busy = busyId === wave.actor_id;
              return (
                <div key={wave.id} className="flex items-center gap-3 px-4 py-3.5">
                  <Avatar src={wave.avatar_url} name={wave.display_name} size="md" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-baseline gap-2">
                      <p className="truncate font-editorial text-[19px] font-semibold leading-tight">
                        {wave.display_name}
                      </p>
                      <span
                        className={`shrink-0 text-[10px] font-semibold uppercase tracking-wider ${
                          wave.status === 'accepted'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#B8860B] dark:text-[#F3D98B]'
                        }`}
                      >
                        {wave.status === 'accepted' ? 'Accepted' : 'Pending'}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#76768C] dark:text-[#A8A8C0]">
                      {wave.message || 'Wave sent'} · {formatTimeAgo(wave.created_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleOpenChat(wave.actor_id)}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-[#111118] dark:bg-white/12 px-3.5 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    {busy ? <Loader2 size={12} className="animate-spin" /> : <MessageSquare size={12} />}
                    <span>Chat</span>
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : subTab === 'saved' ? (
        savedMembers.length === 0 ? (
          <div className="my-auto rounded-[24px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] p-8 text-center space-y-3">
            <Bookmark size={24} className="mx-auto text-[#D4AF37]" />
            <p className="font-editorial text-2xl font-semibold">Your shortlist is empty</p>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Tap the bookmark icon on any profile in the Lounge to save them here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/6 dark:divide-white/8 overflow-hidden rounded-[22px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D]">
            {savedMembers.map((member) => {
              const busy = busyId === member.user_id;
              return (
                <div key={member.user_id} className="flex items-center gap-3 px-4 py-3.5">
                  <Avatar
                    src={member.photos[0] || member.avatar_url}
                    name={member.display_name}
                    size="md"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate font-editorial text-[19px] font-semibold leading-tight">
                      {member.display_name}, {member.age_years}
                    </p>
                    <p className="truncate text-xs text-[#76768C] dark:text-[#A8A8C0]">
                      {[member.county, member.intent ? getCleanIntentLabel(member.intent) : null]
                        .filter(Boolean)
                        .join(' · ') || `@${member.username}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove from saved"
                    onClick={() => void toggleFavorite(member.user_id)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/10 dark:border-white/12 text-[#D4AF37] cursor-pointer"
                  >
                    <Bookmark size={14} className="fill-[#D4AF37]" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleOpenChat(member.user_id)}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full lounge-cta px-3.5 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    {busy ? <Loader2 size={12} className="animate-spin" /> : <MessageSquare size={12} />}
                    <span>Chat</span>
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : directChats.length === 0 ? (
        <div className="my-auto rounded-[24px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] p-8 text-center space-y-3">
          <MessageSquare size={24} className="mx-auto text-[#D4AF37]" />
          <p className="font-editorial text-2xl font-semibold">No conversations yet</p>
          <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
            Start a conversation directly with anyone in Theophilux Lounge.
          </p>
          <div className="pt-1 flex justify-center">
            <GradientButton fullWidth={false} onClick={onGoDiscover}>
              Open Lounge
            </GradientButton>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-black/6 dark:divide-white/8 overflow-hidden rounded-[22px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D]">
          {directChats.map((chat) => (
            <button
              key={chat.conversation_id}
              type="button"
              onClick={() => navigate(`/chats/${chat.conversation_id}`)}
              className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
            >
              <Avatar
                src={chat.other_avatar_url}
                name={chat.other_display_name || chat.title || 'Chat'}
                size="md"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate font-editorial text-[19px] font-semibold leading-tight">
                    {chat.other_display_name || chat.title || 'Member'}
                  </p>
                  {chat.last_at && (
                    <span className="shrink-0 text-[11px] text-[#76768C] tabular-nums">
                      {formatTimeAgo(chat.last_at)}
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                  {chat.last_body || 'Tap to continue chatting'}
                </p>
              </div>
              {Number(chat.unread_count ?? 0) > 0 && (
                <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#BE123C] px-1.5 text-[10px] font-bold text-white tabular-nums">
                  {chat.unread_count}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
