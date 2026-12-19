import {
  ArrowUpDown,
  Layers,
  LayoutGrid,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GradientButton } from '../../components/GradientButton';
import { LoungeDeckView } from '../../components/dating/LoungeDeckView';
import { LoungeMemberCard } from '../../components/dating/LoungeMemberCard';
import { LoungeMemberDossier } from '../../components/dating/LoungeMemberDossier';
import { useAuth } from '../../hooks/useAuth';
import { notifyInboxRefresh } from '../../hooks/useConversations';
import {
  openLoungeChat,
  sendIntroToChat,
  sendLoungeWave,
  useLoungeFavorites,
  useLoungeWaves,
  useOpenLoungeMembers,
} from '../../hooks/useDating';
import { usePresence, usePresenceHeartbeat } from '../../hooks/usePresence';
import { useToast } from '../../hooks/useToast';
import { DATING_INTENT_OPTIONS, DATING_REPORT_REASONS } from '../../lib/datingConstants';
import { computeLoungeAffinity } from '../../lib/loungeAffinity';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { DatingProfile, LoungeMember } from '../../lib/types';

interface DiscoverProps {
  myDatingProfile: DatingProfile | null;
  isPaused: boolean;
  onCreateOrEditCard: () => void;
}

type ViewMode = 'spotlight' | 'deck' | 'gallery';
type GenderFilter = 'all' | 'woman' | 'man';
type IntentFilter = 'all' | 'relationship' | 'casual_dating' | 'friends_first' | 'not_sure';
type SortMode = 'affinity' | 'active' | 'newest' | 'nearby';

export function Discover({
  myDatingProfile,
  isPaused,
  onCreateOrEditCard,
}: DiscoverProps) {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  usePresenceHeartbeat(Boolean(user));

  const { members, loading, error, refresh, removeMember } = useOpenLoungeMembers(true);
  const { wavedIds, markWaved } = useLoungeWaves(true);
  const { favoriteIds, toggleFavorite } = useLoungeFavorites();

  const memberIds = useMemo(() => members.map((m) => m.user_id), [members]);
  const { getStatus } = usePresence(memberIds);

  const [viewMode, setViewMode] = useState<ViewMode>('spotlight');
  const [sortMode, setSortMode] = useState<SortMode>('affinity');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');
  const [intentFilter, setIntentFilter] = useState<IntentFilter>('all');
  const [activeOnly, setActiveOnly] = useState(false);
  const [sameCountyOnly, setSameCountyOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedMember, setSelectedMember] = useState<LoungeMember | null>(null);
  const [chatBusyId, setChatBusyId] = useState<string | null>(null);
  const [waveBusyId, setWaveBusyId] = useState<string | null>(null);

  const [reportTarget, setReportTarget] = useState<LoungeMember | null>(null);
  const [reportReason, setReportReason] = useState<string>(DATING_REPORT_REASONS[0]);
  const [reportBusy, setReportBusy] = useState(false);

  const myCounty = profile?.county?.trim().toLowerCase() ?? '';

  const enrichedAll = useMemo(() => {
    return members.map((member) => {
      const presence = getStatus(member.user_id);
      const affinity = computeLoungeAffinity(
        { county: profile?.county, datingProfile: myDatingProfile },
        member
      );
      return { member, presence, affinity };
    });
  }, [getStatus, members, myDatingProfile, profile?.county]);

  // Quick Pulse Rail: online now first, then completed lounge cards
  const pulseMembers = useMemo(() => {
    return [...enrichedAll]
      .sort((a, b) => {
        const aOn = Number(Boolean(a.presence?.isActiveNow));
        const bOn = Number(Boolean(b.presence?.isActiveNow));
        if (aOn !== bOn) return bOn - aOn;
        return (
          Number(b.member.has_dating_profile && b.member.photos.length > 0) -
          Number(a.member.has_dating_profile && a.member.photos.length > 0)
        );
      })
      .slice(0, 12);
  }, [enrichedAll]);

  const enrichedMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = enrichedAll.filter(({ member, presence }) => {
      if (genderFilter !== 'all' && member.gender !== genderFilter) return false;
      if (intentFilter !== 'all' && member.intent !== intentFilter) return false;
      if (activeOnly && !presence?.isActiveNow) return false;
      if (sameCountyOnly && myCounty && (member.county ?? '').trim().toLowerCase() !== myCounty) {
        return false;
      }
      if (q) {
        const hay = [
          member.display_name,
          member.username,
          member.county ?? '',
          member.headline ?? '',
          member.about ?? '',
          member.bio ?? '',
          ...member.interests,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortMode === 'active') {
        const aOn = Number(Boolean(a.presence?.isActiveNow));
        const bOn = Number(Boolean(b.presence?.isActiveNow));
        if (aOn !== bOn) return bOn - aOn;
      }
      if (sortMode === 'nearby') {
        const aNear = Number(Boolean(a.affinity.sameCounty));
        const bNear = Number(Boolean(b.affinity.sameCounty));
        if (aNear !== bNear) return bNear - aNear;
      }
      if (sortMode === 'newest') {
        const aTs = a.member.created_at ? new Date(a.member.created_at).getTime() : 0;
        const bTs = b.member.created_at ? new Date(b.member.created_at).getTime() : 0;
        if (aTs !== bTs) return bTs - aTs;
      }
      // Default: highest real affinity, then completed cards
      const aScore = a.affinity.score ?? -1;
      const bScore = b.affinity.score ?? -1;
      if (aScore !== bScore) return bScore - aScore;
      return (
        Number(b.member.has_dating_profile && b.member.photos.length > 0) -
        Number(a.member.has_dating_profile && a.member.photos.length > 0)
      );
    });
  }, [
    activeOnly,
    enrichedAll,
    genderFilter,
    intentFilter,
    myCounty,
    sameCountyOnly,
    searchQuery,
    sortMode,
  ]);

  const activeCount = useMemo(
    () => enrichedAll.filter((item) => item.presence?.isActiveNow).length,
    [enrichedAll]
  );

  const hasActiveFilters =
    genderFilter !== 'all' ||
    intentFilter !== 'all' ||
    activeOnly ||
    sameCountyOnly ||
    searchQuery.trim().length > 0;

  const clearFilters = () => {
    setGenderFilter('all');
    setIntentFilter('all');
    setActiveOnly(false);
    setSameCountyOnly(false);
    setSearchQuery('');
  };

  const handleOpenChat = useCallback(
    async (member: LoungeMember) => {
      if (chatBusyId) return;
      setChatBusyId(member.user_id);
      try {
        const convoId = await openLoungeChat(member.user_id);
        notifyInboxRefresh();
        setSelectedMember(null);
        navigate(`/chats/${convoId}`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not open conversation right now.',
          'error'
        );
      } finally {
        setChatBusyId(null);
      }
    },
    [chatBusyId, navigate, showToast]
  );

  const handleSendIntroMessage = useCallback(
    async (member: LoungeMember, text: string) => {
      if (!user || chatBusyId) return;
      setChatBusyId(member.user_id);
      try {
        const convoId = await sendIntroToChat(user.id, member.user_id, text);
        notifyInboxRefresh();
        setSelectedMember(null);
        showToast(`Message sent to ${member.display_name}.`, 'success');
        navigate(`/chats/${convoId}`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not send message right now.',
          'error'
        );
      } finally {
        setChatBusyId(null);
      }
    },
    [chatBusyId, navigate, showToast, user]
  );

  const handleSendWave = useCallback(
    async (member: LoungeMember, note?: string) => {
      if (!user || waveBusyId) return;
      setWaveBusyId(member.user_id);
      try {
        const res = await sendLoungeWave(user.id, member.user_id, note);
        markWaved(member.user_id);
        if (res.throttled) {
          showToast(`You already waved to ${member.display_name} a moment ago.`, 'info');
        } else if (res.deliveredVia === 'chat' && res.convoId) {
          notifyInboxRefresh();
          showToast(`Sent your wave straight to ${member.display_name}'s chat.`, 'success');
        } else {
          showToast(
            note
              ? `Introduction wave sent to ${member.display_name}.`
              : `Wave sent to ${member.display_name}.`,
            'success'
          );
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not send wave right now.',
          'error'
        );
      } finally {
        setWaveBusyId(null);
      }
    },
    [markWaved, showToast, user, waveBusyId]
  );

  const handleToggleSave = useCallback(
    async (member: LoungeMember) => {
      const savedNow = await toggleFavorite(member.user_id);
      showToast(
        savedNow
          ? `Saved ${member.display_name} to your shortlist.`
          : `Removed ${member.display_name} from saved.`,
        'info'
      );
    },
    [showToast, toggleFavorite]
  );

  const handleCopyHandle = useCallback(
    async (member: LoungeMember) => {
      try {
        await navigator.clipboard.writeText(`@${member.username}`);
        showToast(`Copied @${member.username}`, 'success');
      } catch {
        showToast(`@${member.username}`, 'info');
      }
    },
    [showToast]
  );

  const handleBlock = useCallback(
    async (member: LoungeMember) => {
      if (!user || !isSupabaseConfigured) return;
      setSelectedMember(null);
      removeMember(member.user_id);
      try {
        const { error: blockErr } = await supabase.from('blocks').insert({
          blocker_id: user.id,
          blocked_id: member.user_id,
        });
        if (blockErr && !String(blockErr.message).toLowerCase().includes('duplicate')) {
          throw blockErr;
        }
        showToast(`Blocked @${member.username}`, 'info');
      } catch {
        showToast('Could not block user right now.', 'error');
      }
    },
    [removeMember, showToast, user]
  );

  const handleSubmitReport = async () => {
    if (!user || !reportTarget || !isSupabaseConfigured || reportBusy) return;
    setReportBusy(true);
    try {
      const { error: repErr } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: reportTarget.user_id,
        reason: `[Open Lounge] ${reportReason}`,
      });
      if (repErr) throw repErr;
      removeMember(reportTarget.user_id);
      setReportTarget(null);
      setSelectedMember(null);
      showToast('Report submitted. Thank you for keeping the Lounge respectful.', 'success');
    } catch {
      showToast('Could not submit report right now.', 'error');
    } finally {
      setReportBusy(false);
    }
  };

  const cycleSort = () => {
    const order: SortMode[] = ['affinity', 'active', 'nearby', 'newest'];
    const next = order[(order.indexOf(sortMode) + 1) % order.length];
    setSortMode(next);
  };

  const sortLabel: Record<SortMode, string> = {
    affinity: 'Affinity',
    active: 'Active',
    nearby: 'Nearby',
    newest: 'Newest',
  };

  const selectedMeta = selectedMember
    ? {
        presence: getStatus(selectedMember.user_id),
        affinity: computeLoungeAffinity(
          { county: profile?.county, datingProfile: myDatingProfile },
          selectedMember
        ),
      }
    : null;

  return (
    <div className="flex flex-1 flex-col px-4 pt-3.5 pb-8 space-y-4">
      {/* Header Row: Title + 3-Way View Switcher */}
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="font-editorial text-[26px] font-semibold leading-none text-[#111118] dark:text-[#F5F3EE]">
            Everyone, open to meet
          </p>
          <p className="mt-1 text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
            {members.length} {members.length === 1 ? 'member' : 'members'}
            {activeCount > 0 ? ` · ${activeCount} online` : ''}
          </p>
        </div>

        <div
          role="group"
          aria-label="View layout"
          className="flex shrink-0 items-center rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#14141D] p-0.5"
        >
          {(
            [
              { id: 'spotlight', icon: Square, label: 'Spotlight view' },
              { id: 'deck', icon: Layers, label: 'Interactive deck view' },
              { id: 'gallery', icon: LayoutGrid, label: 'Gallery view' },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              aria-label={label}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                viewMode === id
                  ? 'bg-[#111118] text-white dark:bg-[#F3D98B] dark:text-[#111118]'
                  : 'text-[#76768C] hover:text-[#111118] dark:hover:text-white'
              }`}
            >
              <Icon size={14} />
            </button>
          ))}
        </div>
      </div>

      {/* Live Pulse Rail — Quick Tap into Any Member */}
      {!loading && pulseMembers.length > 0 && (
        <section aria-label="Featured members" className="-mx-4">
          <div className="no-scrollbar flex items-start gap-3 overflow-x-auto px-4 py-1">
            {pulseMembers.map(({ member, presence }) => {
              const photo = member.photos[0] || member.avatar_url;
              const isOnline = Boolean(presence?.isActiveNow);
              return (
                <button
                  key={`pulse-${member.user_id}`}
                  type="button"
                  onClick={() => setSelectedMember(member)}
                  className="flex w-[60px] shrink-0 flex-col items-center gap-1.5 cursor-pointer group"
                >
                  <div
                    className={`relative h-[56px] w-[56px] rounded-full p-[2px] transition-transform group-hover:scale-105 ${
                      isOnline
                        ? 'bg-gradient-to-tr from-[#10B981] via-[#D4AF37] to-[#F3D98B]'
                        : member.has_dating_profile
                          ? 'bg-gradient-to-tr from-[#D4AF37]/80 to-[#BE123C]/70'
                          : 'bg-black/15 dark:bg-white/15'
                    }`}
                  >
                    <div className="h-full w-full overflow-hidden rounded-full bg-[#1C1C28] border-2 border-[#FAF9F7] dark:border-[#0B0B12]">
                      {photo ? (
                        <img
                          src={photo}
                          alt={member.display_name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-editorial text-lg font-semibold text-[#F3D98B]">
                          {member.display_name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    {isOnline && (
                      <span
                        aria-label="Active now"
                        className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-[#FAF9F7] dark:border-[#0B0B12] bg-emerald-400"
                      />
                    )}
                  </div>
                  <span className="w-full truncate text-center text-[11px] font-medium text-[#343446] dark:text-[#C5C5D8]">
                    {member.display_name.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Optional Lounge Card Callout (never blocks browsing) */}
      {!myDatingProfile ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/8 px-4 py-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-[#111118] dark:text-[#F5F3EE]">
              Personalize your Lounge Card
            </p>
            <p className="text-[11px] text-[#525266] dark:text-[#B4B4C7]">
              Add photos &amp; interests to unlock full Affinity breakdowns.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateOrEditCard}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-[#111118] dark:bg-[#F3D98B] px-3.5 text-[11px] font-semibold text-white dark:text-[#111118] cursor-pointer"
          >
            <Sparkles size={12} />
            <span>Create</span>
          </button>
        </div>
      ) : isPaused ? (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300">
          Your card is paused — unpause in My Card so others can discover you too.
        </div>
      ) : null}

      {/* Search + Smart Sort */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 items-center rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#14141D] px-3.5 focus-within:border-[#D4AF37]/70">
          <Search size={15} className="shrink-0 text-[#76768C]" />
          <input
            type="search"
            placeholder="Name, county, or interest…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="min-h-[42px] w-full bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#76768C] hover:text-[#111118] dark:hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={cycleSort}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#14141D] px-3.5 text-xs font-semibold text-[#343446] dark:text-[#D0D0E0] hover:border-[#D4AF37]/60 cursor-pointer"
        >
          <ArrowUpDown size={13} className="text-[#B8860B] dark:text-[#F3D98B]" />
          <span>{sortLabel[sortMode]}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'all', label: 'Everyone' },
              { id: 'woman', label: 'Women' },
              { id: 'man', label: 'Men' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGenderFilter(g.id)}
              className={`min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                genderFilter === g.id
                  ? 'bg-[#111118] text-white dark:bg-[#F3D98B] dark:text-[#111118]'
                  : 'border border-black/10 dark:border-white/10 bg-white dark:bg-[#14141D] text-[#525266] dark:text-[#B4B4C7]'
              }`}
            >
              {g.label}
            </button>
          ))}

          <span className="mx-0.5 h-5 w-px shrink-0 bg-black/10 dark:bg-white/10" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setActiveOnly((v) => !v)}
            className={`min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeOnly
                ? 'border border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'border border-black/10 dark:border-white/10 bg-white dark:bg-[#14141D] text-[#525266] dark:text-[#B4B4C7]'
            }`}
          >
            Online now
          </button>

          {myCounty && (
            <button
              type="button"
              onClick={() => setSameCountyOnly((v) => !v)}
              className={`min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                sameCountyOnly
                  ? 'border border-[#D4AF37]/60 bg-[#D4AF37]/14 text-[#8F6500] dark:text-[#F3D98B]'
                  : 'border border-black/10 dark:border-white/10 bg-white dark:bg-[#14141D] text-[#525266] dark:text-[#B4B4C7]'
              }`}
            >
              {profile?.county}
            </button>
          )}
        </div>

        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-black/6 dark:border-white/6 pb-2 text-xs">
          <button
            type="button"
            onClick={() => setIntentFilter('all')}
            className={`shrink-0 font-medium transition-colors cursor-pointer ${
              intentFilter === 'all'
                ? 'text-[#9F1239] dark:text-[#F3D98B] font-semibold'
                : 'text-[#76768C] hover:text-[#111118] dark:hover:text-white'
            }`}
          >
            All goals
          </button>
          {DATING_INTENT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setIntentFilter(opt.value)}
              className={`shrink-0 font-medium transition-colors cursor-pointer ${
                intentFilter === opt.value
                  ? 'text-[#9F1239] dark:text-[#F3D98B] font-semibold'
                  : 'text-[#76768C] hover:text-[#111118] dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Views */}
      {loading ? (
        <div className="space-y-4">
          {viewMode === 'gallery' ? (
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[3/4] animate-pulse rounded-[22px] bg-black/8 dark:bg-white/8"
                />
              ))}
            </div>
          ) : (
            <div className="aspect-[4/4.8] animate-pulse rounded-[26px] bg-black/8 dark:bg-white/8" />
          )}
        </div>
      ) : error ? (
        <div className="my-auto rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
          <p className="text-sm text-rose-600 dark:text-rose-200">{error}</p>
          <GradientButton variant="secondary" fullWidth={false} onClick={refresh}>
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw size={14} />
              <span>Retry</span>
            </span>
          </GradientButton>
        </div>
      ) : enrichedMembers.length === 0 ? (
        <div className="my-auto rounded-[24px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] p-8 text-center space-y-3">
          <p className="font-editorial text-2xl font-semibold">No members match these filters</p>
          <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
            Clear your filters to browse everyone currently in Theophilux Lounge.
          </p>
          {hasActiveFilters && (
            <div className="pt-1">
              <GradientButton variant="secondary" fullWidth={false} onClick={clearFilters}>
                Show Everyone
              </GradientButton>
            </div>
          )}
        </div>
      ) : viewMode === 'deck' ? (
        <LoungeDeckView
          items={enrichedMembers}
          chatBusyId={chatBusyId}
          waveBusyId={waveBusyId}
          wavedIds={wavedIds}
          favoriteIds={favoriteIds}
          onToggleSave={handleToggleSave}
          onOpenDossier={setSelectedMember}
          onChat={handleOpenChat}
          onWave={handleSendWave}
        />
      ) : viewMode === 'gallery' ? (
        <div className="grid grid-cols-2 gap-3">
          {enrichedMembers.map(({ member, presence, affinity }) => (
            <LoungeMemberCard
              key={member.user_id}
              member={member}
              affinity={affinity}
              presence={presence}
              mode="gallery"
              chatBusy={chatBusyId === member.user_id}
              waveBusy={waveBusyId === member.user_id}
              waved={wavedIds.has(member.user_id)}
              saved={favoriteIds.has(member.user_id)}
              onToggleSave={handleToggleSave}
              onOpenDossier={setSelectedMember}
              onChat={handleOpenChat}
              onWave={handleSendWave}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {enrichedMembers.map(({ member, presence, affinity }) => (
            <LoungeMemberCard
              key={member.user_id}
              member={member}
              affinity={affinity}
              presence={presence}
              mode="spotlight"
              chatBusy={chatBusyId === member.user_id}
              waveBusy={waveBusyId === member.user_id}
              waved={wavedIds.has(member.user_id)}
              saved={favoriteIds.has(member.user_id)}
              onToggleSave={handleToggleSave}
              onOpenDossier={setSelectedMember}
              onChat={handleOpenChat}
              onWave={handleSendWave}
            />
          ))}
        </div>
      )}

      {/* Editorial Member Dossier Modal */}
      {selectedMember && selectedMeta && (
        <LoungeMemberDossier
          member={selectedMember}
          affinity={selectedMeta.affinity}
          presence={selectedMeta.presence}
          chatBusy={chatBusyId === selectedMember.user_id}
          waveBusy={waveBusyId === selectedMember.user_id}
          waved={wavedIds.has(selectedMember.user_id)}
          saved={favoriteIds.has(selectedMember.user_id)}
          onToggleSave={handleToggleSave}
          onCopyHandle={handleCopyHandle}
          onClose={() => setSelectedMember(null)}
          onChat={handleOpenChat}
          onSendIntroMessage={handleSendIntroMessage}
          onWave={handleSendWave}
          onViewProfile={(m) => {
            setSelectedMember(null);
            navigate(`/profile/${m.user_id}`);
          }}
          onBlock={handleBlock}
          onReport={setReportTarget}
        />
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Report ${reportTarget.display_name}`}
          onClick={() => setReportTarget(null)}
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-3xl border border-white/12 bg-white dark:bg-[#14141D] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-semibold">
                Report {reportTarget.display_name}
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                aria-label="Close report"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              {DATING_REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReportReason(r)}
                  className={`flex min-h-[44px] w-full items-center rounded-2xl border px-4 text-sm font-medium cursor-pointer ${
                    reportReason === r
                      ? 'border-[#BE123C] bg-[#BE123C]/10 text-[#BE123C] dark:text-rose-300'
                      : 'border-black/10 dark:border-white/10'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setReportTarget(null)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleSubmitReport} loading={reportBusy}>
                Submit report
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
