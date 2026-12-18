import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Bookmark,
  ChevronRight,
  Download,
  HelpCircle,
  History,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Shield,
  Smartphone,
  Star,
  Sun,
  Trash2,
  User as UserIcon,
  UserX,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { PushPermissionCard } from '../components/PushPermissionCard';
import { StorageCard } from '../components/admin/StorageCard';
import { CloseFriendsManager } from '../components/stories/CloseFriendsManager';
import { useAuth } from '../hooks/useAuth';
import { useDataSaver } from '../hooks/useDataSaver';
import { useIsAdultUser } from '../hooks/useDating';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { useMusicStatus } from '../hooks/useMusicStatus';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { useWallet } from '../hooks/useWallet';
import { APP_VERSION } from '../lib/config';
import { exportMyData } from '../lib/exportMyData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { BlockedUserItem, ThemePreference, UserSettings, WhatsappVisibility } from '../lib/types';

export function Settings() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile, refreshProfile, signOut } = useAuth();
  const userId = user?.id ?? null;
  const { ready: adultReady, isAdult } = useIsAdultUser();
  const { isAdmin } = useIsAdmin();
  const { enabled: musicEnabled, environment: musicEnv } = useMusicStatus();
  const { dataSaver, setDataSaver } = useDataSaver();
  const { theme, setThemeMode } = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const setThemeModeRef = useRef(setThemeMode);
  setThemeModeRef.current = setThemeMode;
  const { showToast } = useToast();
  const { refreshWallet } = useWallet();
  const [devRefreshingWallet, setDevRefreshingWallet] = useState(false);
  const [isPrivateAccount, setIsPrivateAccount] = useState(Boolean(profile?.is_private));
  const [togglingPrivate, setTogglingPrivate] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<UserSettings>({
    user_id: user?.id ?? '',
    theme,
    notify_likes: true,
    notify_comments: true,
    notify_follows: true,
    notify_mentions: true,
    notify_dares: true,
    notify_messages: true,
    notify_matches: true,
    notify_tournaments: true,
    show_activity_status: true,
  });

  const [whatsappVisibility, setWhatsappVisibility] = useState<WhatsappVisibility>('friends');
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);
  const [blockedModalOpen, setBlockedModalOpen] = useState(false);
  const [closeFriendsOpen, setCloseFriendsOpen] = useState(false);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  // Change password modal
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Report a problem modal
  const [problemModalOpen, setProblemModalOpen] = useState(false);
  const [problemText, setProblemText] = useState('');
  const [sendingProblem, setSendingProblem] = useState(false);

  // Danger zone delete account
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    setIsPrivateAccount(Boolean(profile?.is_private));
  }, [profile?.is_private]);

  useEffect(() => {
    if (loading) return;
    const openParam = searchParams.get('open');
    const sectionParam = searchParams.get('section');
    if (openParam === 'blocked') {
      setBlockedModalOpen(true);
    } else if (sectionParam === 'privacy') {
      document.getElementById('privacy-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (sectionParam === 'help') {
      document.getElementById('help-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading, searchParams]);

  useEffect(() => {
    if (!userId || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        // Load settings with upsert if missing (try extended push columns first, fall back cleanly)
        let sData: Record<string, unknown> | null = null;
        const extRes = await supabase
          .from('user_settings')
          .select(
            'user_id, theme, notify_likes, notify_comments, notify_follows, notify_mentions, notify_dares, notify_messages, notify_matches, notify_tournaments, show_activity_status'
          )
          .eq('user_id', userId)
          .maybeSingle();

        if (!extRes.error && extRes.data) {
          sData = extRes.data as Record<string, unknown>;
        } else {
          const baseRes = await supabase
            .from('user_settings')
            .select(
              'user_id, theme, notify_likes, notify_comments, notify_follows, notify_mentions, notify_dares, show_activity_status'
            )
            .eq('user_id', userId)
            .maybeSingle();
          sData = (baseRes.data as Record<string, unknown> | null) ?? null;
        }

        if (!sData) {
          const { data: inserted } = await supabase
            .from('user_settings')
            .upsert(
              {
                user_id: userId,
                theme: themeRef.current,
                notify_likes: true,
                notify_comments: true,
                notify_follows: true,
                notify_mentions: true,
                notify_dares: true,
                show_activity_status: true,
              },
              { onConflict: 'user_id' }
            )
            .select()
            .single();
          sData = (inserted as Record<string, unknown> | null) ?? null;
        }

        const [contactRes, blocksRes] = await Promise.all([
          supabase
            .from('contacts')
            .select('whatsapp_visibility')
            .eq('user_id', userId)
            .maybeSingle(),
          supabase.from('blocks').select('blocked_id').eq('blocker_id', userId),
        ]);

        if (cancelled) return;

        if (sData) {
          const loaded = sData as unknown as UserSettings;
          setSettings({
            ...loaded,
            notify_messages: loaded.notify_messages ?? true,
            notify_matches: loaded.notify_matches ?? true,
            notify_tournaments: loaded.notify_tournaments ?? true,
          });
          if (loaded.theme === 'dark' || loaded.theme === 'light' || loaded.theme === 'system') {
            setThemeModeRef.current(loaded.theme);
          }
        }

        if (contactRes.data?.whatsapp_visibility) {
          setWhatsappVisibility(contactRes.data.whatsapp_visibility as WhatsappVisibility);
        }

        const blockedIds = (blocksRes.data ?? []).map((b) => String(b.blocked_id));
        if (blockedIds.length > 0) {
          const { data: profs } = await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url')
            .in('id', blockedIds);
          if (!cancelled && profs) {
            setBlockedUsers(
              profs.map((p) => ({
                blocked_id: String(p.id),
                username: String(p.username),
                display_name: String(p.display_name),
                avatar_url: p.avatar_url ? String(p.avatar_url) : null,
              }))
            );
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const updateSettingsPatch = async (patch: Partial<UserSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);

    if (!user || !isSupabaseConfigured) return;
    try {
      const { error } = await supabase
        .from('user_settings')
        .upsert({ ...next, user_id: user.id }, { onConflict: 'user_id' });
      if (error) {
        // Fallback if push preference columns migration hasn't been executed yet
        const basePayload = {
          user_id: user.id,
          theme: next.theme,
          notify_likes: next.notify_likes,
          notify_comments: next.notify_comments,
          notify_follows: next.notify_follows,
          notify_mentions: next.notify_mentions,
          notify_dares: next.notify_dares,
          show_activity_status: next.show_activity_status,
        };
        const { error: baseErr } = await supabase
          .from('user_settings')
          .upsert(basePayload, { onConflict: 'user_id' });
        if (baseErr) throw baseErr;
      }
    } catch {
      showToast('Could not save setting right now.', 'error');
    }
  };

  const handleThemeChange = async (mode: ThemePreference) => {
    setThemeMode(mode);
    await updateSettingsPatch({ theme: mode });
  };

  const handleWhatsappVisibilityChange = async (vis: WhatsappVisibility) => {
    setWhatsappVisibility(vis);
    if (!user || !isSupabaseConfigured) return;
    try {
      const { error } = await supabase
        .from('contacts')
        .upsert({ user_id: user.id, whatsapp_visibility: vis }, { onConflict: 'user_id' });
      if (error) throw error;
      showToast('WhatsApp visibility updated', 'success');
    } catch {
      showToast('Could not update WhatsApp visibility.', 'error');
    }
  };

  const handleTogglePrivateAccount = async (nextPrivate: boolean) => {
    if (!user || !isSupabaseConfigured || togglingPrivate) return;
    const prev = isPrivateAccount;
    setIsPrivateAccount(nextPrivate);
    setTogglingPrivate(true);
    try {
      const { error } = await supabase.rpc('set_account_private', { p: nextPrivate });
      if (error) throw error;
      await refreshProfile();
      showToast(
        nextPrivate
          ? 'Your account is now private 🔒'
          : 'Your account is now public 🌍',
        'success'
      );
    } catch {
      setIsPrivateAccount(prev);
      showToast('Could not update private account setting right now.', 'error');
    } finally {
      setTogglingPrivate(false);
    }
  };

  const handleDownloadMyData = async () => {
    if (!user || exportingData || !isSupabaseConfigured) return;
    setExportingData(true);
    try {
      await exportMyData(user.id, user.email);
      showToast('Your data export downloaded 📥', 'success');
    } catch {
      showToast('Could not export your data right now.', 'error');
    } finally {
      setExportingData(false);
    }
  };

  const handleUnblock = async (blockedId: string) => {
    if (!user || !isSupabaseConfigured) return;
    setUnblockingId(blockedId);
    try {
      const { error } = await supabase
        .from('blocks')
        .delete()
        .eq('blocker_id', user.id)
        .eq('blocked_id', blockedId);
      if (error) throw error;
      setBlockedUsers((prev) => prev.filter((b) => b.blocked_id !== blockedId));
      showToast('Account unblocked', 'info');
    } catch {
      showToast('Could not unblock account right now.', 'error');
    } finally {
      setUnblockingId(null);
    }
  };

  const handleUpdatePassword = async () => {
    if (newPassword.length < 8) {
      showToast('Password must be at least 8 characters.', 'warning');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match.', 'warning');
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setPasswordModalOpen(false);
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated! 🔐', 'success');
    } catch {
      showToast('Could not change password right now. Please try again.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendProblem = async () => {
    if (!problemText.trim() || !user || !isSupabaseConfigured) return;
    setSendingProblem(true);
    try {
      const { error } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: user.id,
        reason: `App Feedback: ${problemText.trim()}`,
      });
      if (error) throw error;
      setProblemModalOpen(false);
      setProblemText('');
      showToast('Thanks for letting us know! We are on it.', 'success');
    } catch {
      showToast('Could not submit report right now.', 'error');
    } finally {
      setSendingProblem(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE' || deletingAccount) return;
    setDeletingAccount(true);
    try {
      if (isSupabaseConfigured) {
        const { error } = await supabase.rpc('delete_my_account');
        if (error) throw error;
      }
      await signOut();
      showToast('Account deleted. Take care!', 'info');
      navigate('/', { replace: true });
    } catch {
      showToast('Could not delete account right now. Please try again.', 'error');
      setDeletingAccount(false);
    }
  };

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col pb-8">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-base font-bold">Settings</h1>
          <div className="w-11" aria-hidden="true" />
        </header>

        {loading ? (
          <div className="p-4 space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-3xl bg-black/6 dark:bg-white/8" />
            ))}
          </div>
        ) : (
          <main className="p-4 space-y-5">
            {/* ACCOUNT */}
            <section className="space-y-2">
              <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                Account
              </h2>
              <div className="overflow-hidden rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] divide-y divide-black/6 dark:divide-white/8">
                <button
                  type="button"
                  onClick={() => navigate('/profile?edit=1')}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <UserIcon size={18} className="text-[#EC4899]" />
                    <span>Edit profile</span>
                  </span>
                  <ChevronRight size={17} className="text-[#76768C]" />
                </button>

                <button
                  type="button"
                  onClick={() => setPasswordModalOpen(true)}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <KeyRound size={18} className="text-[#7C3AED]" />
                    <span>Change password</span>
                  </span>
                  <ChevronRight size={17} className="text-[#76768C]" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/profile?tab=saved')}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Bookmark size={18} className="text-[#F59E0B]" />
                    <span>Saved posts</span>
                  </span>
                  <ChevronRight size={17} className="text-[#76768C]" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/story-archive')}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <History size={18} className="text-[#EC4899]" />
                    <span>Story archive</span>
                  </span>
                  <ChevronRight size={17} className="text-[#76768C]" />
                </button>

                <button
                  type="button"
                  disabled={exportingData}
                  onClick={handleDownloadMyData}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer disabled:opacity-60"
                >
                  <span className="flex items-center gap-3">
                    <Download size={18} className="text-emerald-500" />
                    <span>{exportingData ? 'Preparing your data...' : 'Download my data 📥'}</span>
                  </span>
                  <ChevronRight size={17} className="text-[#76768C]" />
                </button>

                {!isStandalone && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('tc:open-install-prompt'))}
                    className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Smartphone size={18} className="text-[#7C3AED]" />
                      <span>Install app</span>
                    </span>
                    <ChevronRight size={17} className="text-[#76768C]" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                    navigate('/', { replace: true });
                  }}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/5 cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <LogOut size={18} />
                    <span>Log out</span>
                  </span>
                </button>
              </div>
            </section>

            {/* APPEARANCE */}
            <section className="space-y-2">
              <h2 className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                <Palette size={13} />
                <span>Appearance</span>
              </h2>
              <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-2 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'dark', label: 'Dark', Icon: Moon },
                    { id: 'light', label: 'Light', Icon: Sun },
                    { id: 'system', label: 'System', Icon: Monitor },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = theme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleThemeChange(id)}
                      className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-brand-gradient text-white shadow-brand-glow'
                          : 'text-[#525266] dark:text-[#9898B0] hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <Icon size={15} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* PRIVACY */}
            <section id="privacy-section" className="space-y-2 scroll-mt-16">
              <h2 className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                <Shield size={13} />
                <span>Privacy</span>
              </h2>
              <div className="overflow-hidden rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] divide-y divide-black/6 dark:divide-white/8">
                <label className="flex items-start justify-between gap-3 px-4 py-3.5 cursor-pointer">
                  <div className="space-y-0.5 pr-2">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Lock size={15} className="text-[#EC4899]" />
                      <span>Private account 🔒</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#76768C] dark:text-[#9898B0]">
                      Only people you approve can see your posts and stories. Anyone can still see
                      your name, photo and bio.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={togglingPrivate}
                    checked={isPrivateAccount}
                    onChange={(e) => handleTogglePrivateAccount(e.target.checked)}
                    className="mt-1 h-5 w-5 shrink-0 accent-[#EC4899] cursor-pointer"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 px-4 py-3.5 cursor-pointer">
                  <div className="space-y-0.5 pr-2">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Wifi size={15} className="text-[#7C3AED]" />
                      <span>Data Saver</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#76768C] dark:text-[#9898B0]">
                      Pauses video autoplay until tapped and shrinks uploaded photos to save bundles.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={dataSaver}
                    onChange={(e) => {
                      setDataSaver(e.target.checked);
                      showToast(
                        e.target.checked ? 'Data Saver enabled 📶' : 'Data Saver turned off',
                        'info'
                      );
                    }}
                    className="mt-1 h-5 w-5 shrink-0 accent-[#EC4899] cursor-pointer"
                  />
                </label>

                <div className="p-4 space-y-2">
                  <p className="text-sm font-semibold">WhatsApp visibility</p>
                  <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#F6F6FA] dark:bg-[#0B0B12] p-1">
                    {(
                      [
                        { id: 'private', label: 'Private' },
                        { id: 'friends', label: 'Friends' },
                        { id: 'everyone', label: 'Everyone' },
                      ] as const
                    ).map((opt) => {
                      const active = whatsappVisibility === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleWhatsappVisibilityChange(opt.id)}
                          className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-brand-gradient text-white shadow-sm'
                              : 'text-[#525266] dark:text-[#9898B0]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex min-h-[54px] items-center justify-between px-4 py-2 cursor-pointer">
                  <span className="text-sm font-semibold">Show activity status</span>
                  <input
                    type="checkbox"
                    checked={settings.show_activity_status}
                    onChange={(e) =>
                      updateSettingsPatch({ show_activity_status: e.target.checked })
                    }
                    className="h-5 w-5 accent-[#EC4899] cursor-pointer"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setCloseFriendsOpen(true)}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Star size={18} className="text-[#10B981] fill-[#10B981]" />
                    <span>Close Friends</span>
                  </span>
                  <ChevronRight size={17} className="text-[#76768C]" />
                </button>

                <button
                  type="button"
                  onClick={() => setBlockedModalOpen(true)}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <UserX size={18} className="text-rose-500" />
                    <span>Blocked accounts</span>
                  </span>
                  <span className="flex items-center gap-1 text-xs text-[#76768C]">
                    <span className="tabular-nums">{blockedUsers.length}</span>
                    <ChevronRight size={16} />
                  </span>
                </button>
              </div>
            </section>

            {/* NOTIFICATIONS */}
            <section className="space-y-2.5">
              <h2 className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                <Bell size={13} />
                <span>Notifications</span>
              </h2>
              <PushPermissionCard variant="settings" />
              <div className="overflow-hidden rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] divide-y divide-black/6 dark:divide-white/8">
                {(
                  [
                    { key: 'notify_messages', label: 'Texts & voice messages' },
                    { key: 'notify_likes', label: 'Likes' },
                    { key: 'notify_comments', label: 'Comments & replies' },
                    { key: 'notify_follows', label: 'New followers & requests' },
                    { key: 'notify_mentions', label: 'Mentions & tags' },
                    { key: 'notify_dares', label: 'Dares & challenges' },
                    { key: 'notify_matches', label: 'Dating matches' },
                    { key: 'notify_tournaments', label: 'Super Tournaments' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex min-h-[52px] items-center justify-between px-4 py-2 cursor-pointer"
                  >
                    <span className="text-sm font-semibold">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings[item.key] ?? true)}
                      onChange={(e) =>
                        updateSettingsPatch({ [item.key]: e.target.checked })
                      }
                      className="h-5 w-5 accent-[#EC4899] cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </section>

            {/* HELP & SAFETY */}
            <section id="help-section" className="space-y-2 scroll-mt-16">
              <h2 className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                <HelpCircle size={13} />
                <span>Help &amp; Safety</span>
              </h2>
              <div className="overflow-hidden rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] divide-y divide-black/6 dark:divide-white/8">
                <div className="px-4 py-3 text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                  Stay safe on Theophilux Connect: never share banking PINs or M-Pesa codes, use
                  Report or Block anytime, and meet new connections in public spaces.
                </div>
                <button
                  type="button"
                  onClick={() => setProblemModalOpen(true)}
                  className="flex min-h-[50px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <span>Report a problem</span>
                  <ChevronRight size={16} className="text-[#76768C]" />
                </button>
                <Link
                  to="/terms"
                  className="flex min-h-[50px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                >
                  <span>Terms of Service</span>
                  <ChevronRight size={16} className="text-[#76768C]" />
                </Link>
                <Link
                  to="/privacy"
                  className="flex min-h-[50px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                >
                  <span>Privacy Policy</span>
                  <ChevronRight size={16} className="text-[#76768C]" />
                </Link>
                <Link
                  to="/guidelines"
                  className="flex min-h-[50px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                >
                  <span>Community Guidelines</span>
                  <ChevronRight size={16} className="text-[#76768C]" />
                </Link>
                <Link
                  to="/safety-tips"
                  className="flex min-h-[50px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                >
                  <span>Safety Tips</span>
                  <ChevronRight size={16} className="text-[#76768C]" />
                </Link>
                <Link
                  to="/support"
                  className="flex min-h-[50px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                >
                  <span>Support &amp; Help</span>
                  <ChevronRight size={16} className="text-[#76768C]" />
                </Link>
                <Link
                  to="/music-terms"
                  className="flex min-h-[50px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                >
                  <span>Music terms</span>
                  <ChevronRight size={16} className="text-[#76768C]" />
                </Link>
                {isAdmin && musicEnabled && musicEnv === 'trial' && (
                  <div className="flex min-h-[44px] items-center justify-between px-4 text-xs">
                    <span className="font-semibold text-[#76768C] dark:text-[#9898B0]">
                      Music status
                    </span>
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-600 dark:text-amber-300">
                      Music: TRIAL mode
                    </span>
                  </div>
                )}
                {adultReady && isAdult && (
                  <Link
                    to="/dating-rules"
                    className="flex min-h-[50px] w-full items-center justify-between px-4 text-sm font-semibold hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                  >
                    <span>Dating Rules &amp; Safety</span>
                    <ChevronRight size={16} className="text-[#76768C]" />
                  </Link>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    disabled={devRefreshingWallet}
                    onClick={async () => {
                      setDevRefreshingWallet(true);
                      try {
                        await refreshWallet();
                        showToast('Developer: wallet refreshed 💎', 'success');
                      } catch {
                        showToast('Could not refresh wallet.', 'error');
                      } finally {
                        setDevRefreshingWallet(false);
                      }
                    }}
                    className="flex min-h-[50px] w-full items-center justify-between px-4 text-sm font-semibold text-[#7C3AED] dark:text-[#F59E0B] hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                  >
                    <span>
                      {devRefreshingWallet
                        ? 'Developer: refreshing wallet...'
                        : 'Developer: refresh wallet'}
                    </span>
                    <span className="text-xs">💎</span>
                  </button>
                )}
              </div>
            </section>

            {/* ADMIN PANEL & STORAGE */}
            {isAdmin && (
              <section className="space-y-2.5">
                <h2 className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                  <Shield size={13} />
                  <span>Founder Admin</span>
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="flex min-h-[54px] w-full items-center justify-between rounded-3xl border border-[#EC4899]/35 bg-white dark:bg-[#15151F] px-4 text-sm font-bold hover:border-[#EC4899] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-sm">
                      <Shield size={17} />
                    </span>
                    <span className="text-left">
                      <span className="block text-sm font-bold">Open Admin Panel</span>
                      <span className="block text-[11px] font-normal text-[#76768C] dark:text-[#9898B0]">
                        Users, Posts, Stories, Classes, Broadcasts &amp; Logs
                      </span>
                    </span>
                  </span>
                  <ChevronRight size={17} className="text-[#EC4899]" />
                </button>
                <StorageCard />
              </section>
            )}

            {/* DANGER ZONE */}
            <section className="space-y-2 pt-1">
              <h2 className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-rose-500">
                <AlertTriangle size={13} />
                <span>Danger zone</span>
              </h2>
              <div className="rounded-3xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-3">
                <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
                  Permanently delete your account, posts, chats, and profile data. This cannot be
                  undone.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmText('');
                    setDeleteModalOpen(true);
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-500 cursor-pointer"
                >
                  <Trash2 size={16} />
                  <span>Delete my account</span>
                </button>
              </div>
            </section>

            <footer className="pt-2 pb-2 text-center text-xs font-medium text-[#76768C] dark:text-[#8E8EA8] tabular-nums">
              Theophilux Connect v{APP_VERSION} · Made in Kenya 🇰🇪 with 💜
            </footer>
          </main>
        )}
      </div>

      <BottomNav />

      {/* Blocked Accounts Modal */}
      {blockedModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Blocked accounts"
          onClick={() => setBlockedModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[75dvh] w-full max-w-[420px] flex-col rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 pb-safe space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Blocked accounts</h3>
              <button
                type="button"
                onClick={() => setBlockedModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {blockedUsers.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
                  You have not blocked anyone.
                </p>
              ) : (
                blockedUsers.map((b) => (
                  <div
                    key={b.blocked_id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-black/8 dark:border-white/10 p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar src={b.avatar_url} name={b.display_name || b.username} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{b.display_name}</p>
                        <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                          @{b.username}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={unblockingId === b.blocked_id}
                      onClick={() => handleUnblock(b.blocked_id)}
                      className="min-h-[36px] rounded-full border border-black/15 dark:border-white/20 px-3.5 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      {unblockingId === b.blocked_id ? '...' : 'Unblock'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {passwordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Change password"
          onClick={() => setPasswordModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Change password</h3>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="password"
                minLength={8}
                placeholder="New password (min 8 characters)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
              />
              <input
                type="password"
                minLength={8}
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
              />
            </div>

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setPasswordModalOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleUpdatePassword} loading={savingPassword}>
                Update password
              </GradientButton>
            </div>
          </div>
        </div>
      )}

      {/* Report Problem Modal */}
      {problemModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report a problem"
          onClick={() => setProblemModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Report a problem</h3>
              <button
                type="button"
                onClick={() => setProblemModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <textarea
              rows={4}
              maxLength={400}
              placeholder="Tell us what went wrong or how we can improve..."
              value={problemText}
              onChange={(e) => setProblemText(e.target.value)}
              className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3.5 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
            />

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setProblemModalOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton
                disabled={!problemText.trim()}
                loading={sendingProblem}
                onClick={handleSendProblem}
              >
                Send report
              </GradientButton>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {deleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete my account"
          onClick={() => setDeleteModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-3xl border border-rose-500/35 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-rose-500">
                Delete account forever?
              </h3>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              Type <span className="font-extrabold text-[#111118] dark:text-white">DELETE</span> below
              to permanently remove your account and all data.
            </p>

            <input
              type="text"
              placeholder="Type DELETE to confirm"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              className="w-full min-h-[46px] rounded-2xl border border-rose-500/40 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm font-bold tracking-wider focus:border-rose-500 focus:outline-none"
            />

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setDeleteModalOpen(false)}>
                Cancel
              </GradientButton>
              <button
                type="button"
                disabled={deleteConfirmText.trim().toUpperCase() !== 'DELETE' || deletingAccount}
                onClick={handleDeleteAccount}
                className="min-h-[48px] flex-1 rounded-full bg-rose-600 px-4 text-sm font-bold text-white disabled:opacity-40 cursor-pointer"
              >
                {deletingAccount ? 'Deleting...' : 'Delete account'}
              </button>
            </div>
          </div>
        </div>
      )}
      <CloseFriendsManager
        open={closeFriendsOpen}
        onClose={() => setCloseFriendsOpen(false)}
      />
    </MobileShell>
  );
}
