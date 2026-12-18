import { Check, Copy, Home, Menu, MessageCircle, Plus, Target, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { buildAppShareUrl, getBadgeCounts, subscribeBadgeCounts } from '../lib/cache';
import { CreateSheet } from './CreateSheet';
import { GradientButton } from './GradientButton';
import { MoreSheet } from './MoreSheet';
import { CloseFriendsManager } from './stories/CloseFriendsManager';
import { StoryCreator } from './stories/StoryCreator';

export function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [badges, setBadges] = useState(() => getBadgeCounts());
  const [createOpen, setCreateOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  // Action modals triggered from CreateSheet / MoreSheet
  const [storyCreatorOpen, setStoryCreatorOpen] = useState(false);
  const [closeFriendsOpen, setCloseFriendsOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteQrUrl, setInviteQrUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    setBadges(getBadgeCounts());
    return subscribeBadgeCounts(setBadges);
  }, []);

  const inviteShareUrl = profile?.username
    ? buildAppShareUrl(`/?ref=${encodeURIComponent(profile.username)}`)
    : user
    ? buildAppShareUrl(`/profile/${user.id}`)
    : '';

  useEffect(() => {
    if (!inviteModalOpen || !inviteShareUrl) return;
    QRCode.toDataURL(inviteShareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#111118', light: '#FFFFFF' },
    })
      .then((url) => setInviteQrUrl(url))
      .catch(() => setInviteQrUrl(null));
  }, [inviteModalOpen, inviteShareUrl]);

  // Hide automatically inside full-screen views (Reels & ChatRoom)
  const isFullScreenRoute =
    location.pathname.startsWith('/reels') || /^\/chats\/[^/]+/.test(location.pathname);

  if (isFullScreenRoute) {
    return null;
  }

  const isHomeActive = location.pathname === '/home';
  const isChallengesActive = location.pathname.startsWith('/challenges');
  const isChatsActive = location.pathname === '/chats';
  const moreBadgeTotal =
    badges.unreadNotifications + badges.pendingDares + badges.pendingFollowRequests;

  const handleCopyInvite = async () => {
    if (!inviteShareUrl) return;
    try {
      await navigator.clipboard.writeText(inviteShareUrl);
      setCopiedInvite(true);
      showToast('Profile link copied!', 'success');
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      showToast('Copy failed. Share manually.', 'error');
    }
  };

  return (
    <>
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-black/8 dark:border-white/8 bg-white/95 dark:bg-[#15151F]/95 backdrop-blur-lg pb-safe sm:rounded-b-[28px]"
      >
        <div className="grid h-14 grid-cols-5 items-center px-1">
          {/* 1. Home */}
          <NavLink
            to="/home"
            className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
          >
            <span
              className={`flex h-6 w-9 items-center justify-center rounded-full transition-all ${
                isHomeActive
                  ? 'bg-brand-gradient text-white shadow-sm'
                  : 'text-[#76768C] dark:text-[#8E8EA8]'
              }`}
            >
              <Home size={18} strokeWidth={isHomeActive ? 2.5 : 1.9} />
            </span>
            <span
              className={`text-[10px] font-semibold tracking-tight whitespace-nowrap ${
                isHomeActive
                  ? 'text-brand-gradient font-bold'
                  : 'text-[#76768C] dark:text-[#8E8EA8]'
              }`}
            >
              Home
            </span>
          </NavLink>

          {/* 2. Challenges */}
          <NavLink
            to="/challenges"
            className="relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
          >
            <span
              className={`relative flex h-6 w-9 items-center justify-center rounded-full transition-all ${
                isChallengesActive
                  ? 'bg-brand-gradient text-white shadow-sm'
                  : 'text-[#76768C] dark:text-[#8E8EA8]'
              }`}
            >
              <Target size={18} strokeWidth={isChallengesActive ? 2.5 : 1.9} />
              {badges.pendingDares > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white shadow-sm tabular-nums">
                  {badges.pendingDares > 99 ? '99+' : badges.pendingDares}
                </span>
              )}
            </span>
            <span
              className={`text-[10px] font-semibold tracking-tight whitespace-nowrap ${
                isChallengesActive
                  ? 'text-brand-gradient font-bold'
                  : 'text-[#76768C] dark:text-[#8E8EA8]'
              }`}
            >
              Challenges
            </span>
          </NavLink>

          {/* 3. Create (+) */}
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            aria-label="Create"
            className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow transition-transform active:scale-95">
              <Plus size={19} strokeWidth={2.8} />
            </span>
            <span className="text-[10px] font-semibold tracking-tight text-[#76768C] dark:text-[#8E8EA8] whitespace-nowrap">
              Create
            </span>
          </button>

          {/* 4. Chats */}
          <NavLink
            to="/chats"
            className="relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
          >
            <span
              className={`relative flex h-6 w-9 items-center justify-center rounded-full transition-all ${
                isChatsActive
                  ? 'bg-brand-gradient text-white shadow-sm'
                  : 'text-[#76768C] dark:text-[#8E8EA8]'
              }`}
            >
              <MessageCircle size={18} strokeWidth={isChatsActive ? 2.5 : 1.9} />
              {badges.unreadChats > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white shadow-sm tabular-nums">
                  {badges.unreadChats > 99 ? '99+' : badges.unreadChats}
                </span>
              )}
            </span>
            <span
              className={`text-[10px] font-semibold tracking-tight whitespace-nowrap ${
                isChatsActive
                  ? 'text-brand-gradient font-bold'
                  : 'text-[#76768C] dark:text-[#8E8EA8]'
              }`}
            >
              Chats
            </span>
          </NavLink>

          {/* 5. More */}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More features"
            className="relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
          >
            <span
              className={`relative flex h-6 w-9 items-center justify-center rounded-full transition-all ${
                moreOpen
                  ? 'bg-brand-gradient text-white shadow-sm'
                  : 'text-[#76768C] dark:text-[#8E8EA8]'
              }`}
            >
              <Menu size={18} strokeWidth={moreOpen ? 2.5 : 1.9} />
              {moreBadgeTotal > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white shadow-sm tabular-nums">
                  {moreBadgeTotal > 99 ? '99+' : moreBadgeTotal}
                </span>
              )}
            </span>
            <span
              className={`text-[10px] font-semibold tracking-tight whitespace-nowrap ${
                moreOpen
                  ? 'text-brand-gradient font-bold'
                  : 'text-[#76768C] dark:text-[#8E8EA8]'
              }`}
            >
              More
            </span>
          </button>
        </div>
      </nav>

      {/* Create (+) Sheet */}
      <CreateSheet
        open={createOpen}
        onClose={useCallback(() => setCreateOpen(false), [])}
        onOpenStoryCreator={useCallback(() => setStoryCreatorOpen(true), [])}
      />

      {/* More Full-Height Menu Sheet */}
      <MoreSheet
        open={moreOpen}
        onClose={useCallback(() => setMoreOpen(false), [])}
        onOpenCloseFriends={useCallback(() => setCloseFriendsOpen(true), [])}
        onOpenInviteFriends={useCallback(() => setInviteModalOpen(true), [])}
      />

      {/* Story Creator triggered from Create (+) */}
      <StoryCreator
        open={storyCreatorOpen}
        onClose={() => setStoryCreatorOpen(false)}
        onPublished={() => {
          if (location.pathname !== '/home') {
            navigate('/home');
          } else {
            window.dispatchEvent(new CustomEvent('tc:stories-refresh'));
          }
        }}
      />

      {/* Close Friends Manager triggered from More */}
      <CloseFriendsManager
        open={closeFriendsOpen}
        onClose={() => setCloseFriendsOpen(false)}
      />

      {/* Invite Friends QR + Link Modal triggered from More */}
      {inviteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Invite friends"
          onClick={() => setInviteModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 text-center shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#111118] dark:text-white">
                Invite friends 🔗
              </h3>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                aria-label="Close invite modal"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {inviteQrUrl ? (
              <div className="mx-auto inline-flex rounded-2xl bg-white p-3 shadow-md">
                <img src={inviteQrUrl} alt="Profile QR code" className="h-44 w-44" />
              </div>
            ) : (
              <div className="mx-auto h-44 w-44 animate-pulse rounded-2xl bg-black/8 dark:bg-white/10" />
            )}

            <p className="text-xs leading-relaxed text-[#76768C] dark:text-[#9898B0]">
              You get <span className="font-bold text-[#F59E0B]">+25 XP</span> and your friend gets{' '}
              <span className="font-bold text-[#EC4899]">+10 XP</span> after your friend completes
              their first approved challenge 🎯 (up to 20 friends).
            </p>

            <GradientButton onClick={handleCopyInvite}>
              <span className="inline-flex items-center gap-1.5">
                {copiedInvite ? <Check size={16} /> : <Copy size={16} />}
                <span>{copiedInvite ? 'Copied!' : 'Copy invite link'}</span>
              </span>
            </GradientButton>
          </div>
        </div>
      )}
    </>
  );
}
