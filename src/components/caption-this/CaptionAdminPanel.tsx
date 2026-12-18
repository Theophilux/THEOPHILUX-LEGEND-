import {
  Ban,
  CheckCircle2,
  Crown,
  Edit3,
  Eye,
  FileText,
  Flag,
  ImagePlus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trash2,
  Trophy,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  adjustCaptionPoints,
  CAPTION_MODE_LABELS,
  deleteCaptionChallenge,
  fetchCaptionAdminDashboard,
  fetchCaptionChallengeDetail,
  finalizeCaptionChallenge,
  getChallengeLifecyclePhase,
  manageCaptionAdmin,
  mapCaptionError,
  moderateCaptionSubmission,
  resolveCaptionReport,
  setCaptionChallengeStatus,
  uploadCaptionChallengeImage,
  upsertCaptionChallenge,
} from '../../lib/captionThis';
import type {
  CaptionAdminDashboardData,
  CaptionChallenge,
  CaptionChallengeDetail,
  CaptionMode,
  CaptionPermissions,
} from '../../lib/captionTypes';
import { supabase } from '../../lib/supabase';

interface CaptionAdminPanelProps {
  permissions: CaptionPermissions;
  challenges: CaptionChallenge[];
  onChallengesChanged: () => Promise<void>;
}

type AdminSection = 'competitions' | 'moderation' | 'points' | 'roles';

function toLocalInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CaptionAdminPanel({
  permissions,
  challenges,
  onChallengesChanged,
}: CaptionAdminPanelProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [section, setSection] = useState<AdminSection>('competitions');
  const [dashboard, setDashboard] = useState<CaptionAdminDashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(true);

  // Create/Edit Challenge Form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [mode, setMode] = useState<CaptionMode>(
    permissions.is_global_admin ? 'daily' : 'community'
  );
  const [communityId, setCommunityId] = useState<string>(
    permissions.manageable_communities[0]?.id ?? ''
  );
  const [startsAt, setStartsAt] = useState(() => toLocalInputValue(new Date().toISOString()));
  const [submissionDeadline, setSubmissionDeadline] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 12 * 3600 * 1000).toISOString())
  );
  const [votingDeadline, setVotingDeadline] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 24 * 3600 * 1000).toISOString())
  );
  const [publishNow, setPublishNow] = useState(true);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [savingChallenge, setSavingChallenge] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Inspect & Moderate a Specific Competition
  const [inspectDetail, setInspectDetail] = useState<CaptionChallengeDetail | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Points Adjustment State
  const [pointUsername, setPointUsername] = useState('');
  const [pointDelta, setPointDelta] = useState('10');
  const [pointReason, setPointReason] = useState('');
  const [pointChallengeId, setPointChallengeId] = useState('');
  const [adjustingPoints, setAdjustingPoints] = useState(false);

  // Founder Role Management State
  const [adminUsername, setAdminUsername] = useState('');
  const [adminRole, setAdminRole] = useState<'global_admin' | 'community_admin'>('community_admin');
  const [adminCommunityId, setAdminCommunityId] = useState(
    permissions.manageable_communities[0]?.id ?? ''
  );
  const [adminBroader, setAdminBroader] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoadingDash(true);
    try {
      const data = await fetchCaptionAdminDashboard();
      setDashboard(data);
    } catch {
      setDashboard(null);
    } finally {
      setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const manageableChallenges = challenges.filter((c) => c.can_manage);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setImageUrl('');
    setMode(permissions.is_global_admin ? 'daily' : 'community');
    setCommunityId(permissions.manageable_communities[0]?.id ?? '');
    setStartsAt(toLocalInputValue(new Date().toISOString()));
    setSubmissionDeadline(toLocalInputValue(new Date(Date.now() + 12 * 3600 * 1000).toISOString()));
    setVotingDeadline(toLocalInputValue(new Date(Date.now() + 24 * 3600 * 1000).toISOString()));
    setPublishNow(true);
  };

  const handleLoadForEdit = (ch: CaptionChallenge) => {
    setEditingId(ch.id);
    setTitle(ch.title);
    setDescription(ch.description);
    setImageUrl(ch.image_url);
    setMode(ch.mode);
    setCommunityId(ch.community_id ?? '');
    setStartsAt(toLocalInputValue(ch.starts_at));
    setSubmissionDeadline(toLocalInputValue(ch.submission_deadline));
    setVotingDeadline(toLocalInputValue(ch.voting_deadline));
    setPublishNow(ch.status === 'published');
    setSection('competitions');
  };

  const handleUploadPicture = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please choose a JPG, PNG, or WebP picture.', 'error');
      return;
    }

    setUploadingImg(true);
    try {
      const publicUrl = await uploadCaptionChallengeImage(user.id, file);
      setImageUrl(publicUrl);
      showToast('Picture uploaded!', 'success');
    } catch {
      showToast('Could not upload picture right now.', 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveChallenge = async (e: FormEvent) => {
    e.preventDefault();
    if (savingChallenge) return;

    const startIso = new Date(startsAt).toISOString();
    const subIso = new Date(submissionDeadline).toISOString();
    const voteIso = new Date(votingDeadline).toISOString();

    setSavingChallenge(true);
    try {
      await upsertCaptionChallenge({
        challengeId: editingId,
        title,
        description,
        imageUrl,
        mode,
        communityId: mode === 'community' || !permissions.is_global_admin ? communityId || null : null,
        startsAt: startIso,
        submissionDeadline: subIso,
        votingDeadline: voteIso,
        status: publishNow ? 'published' : 'draft',
      });
      showToast(editingId ? 'Competition updated!' : 'Competition created!', 'success');
      resetForm();
      await Promise.all([onChallengesChanged(), loadDashboard()]);
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setSavingChallenge(false);
    }
  };

  const handleStatusChange = async (
    challengeId: string,
    status: 'published' | 'paused' | 'closed'
  ) => {
    setBusyActionId(challengeId);
    try {
      await setCaptionChallengeStatus(challengeId, status);
      showToast(`Competition marked as ${status}.`, 'success');
      await Promise.all([onChallengesChanged(), loadDashboard()]);
      if (inspectDetail?.challenge.id === challengeId) {
        const refreshed = await fetchCaptionChallengeDetail(challengeId);
        setInspectDetail(refreshed);
      }
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleAnnounceWinners = async (challengeId: string) => {
    setBusyActionId(challengeId);
    try {
      await finalizeCaptionChallenge(challengeId, true);
      showToast('Winners announced and bonus points awarded!', 'success');
      await Promise.all([onChallengesChanged(), loadDashboard()]);
      if (inspectDetail?.challenge.id === challengeId) {
        const refreshed = await fetchCaptionChallengeDetail(challengeId);
        setInspectDetail(refreshed);
      }
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteChallenge = async (challengeId: string) => {
    setBusyActionId(challengeId);
    try {
      await deleteCaptionChallenge(challengeId);
      setConfirmDeleteId(null);
      if (inspectDetail?.challenge.id === challengeId) {
        setInspectDetail(null);
      }
      if (editingId === challengeId) {
        resetForm();
      }
      showToast('Competition deleted.', 'info');
      await Promise.all([onChallengesChanged(), loadDashboard()]);
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleInspect = async (challengeId: string) => {
    setInspectLoading(true);
    try {
      const data = await fetchCaptionChallengeDetail(challengeId);
      setInspectDetail(data);
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleModerate = async (
    submissionId: string,
    action: 'disqualify' | 'reinstate' | 'delete',
    reason: string
  ) => {
    setBusyActionId(submissionId);
    try {
      await moderateCaptionSubmission(submissionId, action, reason);
      showToast(
        action === 'delete'
          ? 'Submission deleted.'
          : action === 'disqualify'
            ? 'Entry disqualified.'
            : 'Entry reinstated.',
        'info'
      );
      await Promise.all([onChallengesChanged(), loadDashboard()]);
      if (inspectDetail) {
        const refreshed = await fetchCaptionChallengeDetail(inspectDetail.challenge.id);
        setInspectDetail(refreshed);
      }
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleResolveReport = async (reportId: string, status: 'dismissed' | 'actioned') => {
    setBusyActionId(reportId);
    try {
      await resolveCaptionReport(reportId, status, status === 'dismissed' ? 'No violation' : 'Resolved');
      showToast('Report updated.', 'success');
      await loadDashboard();
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleAdjustPoints = async (e: FormEvent) => {
    e.preventDefault();
    if (adjustingPoints) return;

    const cleanUsername = pointUsername.trim().replace(/^@/, '');
    const delta = Number(pointDelta);
    if (!cleanUsername || !Number.isInteger(delta) || delta === 0) {
      showToast('Enter a valid username and non-zero whole number of points.', 'warning');
      return;
    }

    setAdjustingPoints(true);
    try {
      const { data: userRow, error: uErr } = await supabase
        .from('profiles')
        .select('id, username')
        .ilike('username', cleanUsername)
        .maybeSingle();
      if (uErr || !userRow) {
        showToast(`Could not find member @${cleanUsername}.`, 'error');
        return;
      }

      await adjustCaptionPoints({
        targetUserId: String(userRow.id),
        deltaPoints: delta,
        reason: pointReason,
        challengeId: pointChallengeId || null,
      });

      showToast(`Adjusted ${delta > 0 ? `+${delta}` : delta} pts for @${userRow.username}.`, 'success');
      setPointUsername('');
      setPointReason('');
      await Promise.all([onChallengesChanged(), loadDashboard()]);
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setAdjustingPoints(false);
    }
  };

  const handleGrantAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (savingAdmin) return;
    const cleanUsername = adminUsername.trim().replace(/^@/, '');
    if (!cleanUsername) {
      showToast('Enter a member username.', 'warning');
      return;
    }

    setSavingAdmin(true);
    try {
      const { data: userRow, error: uErr } = await supabase
        .from('profiles')
        .select('id, username')
        .ilike('username', cleanUsername)
        .maybeSingle();
      if (uErr || !userRow) {
        showToast(`Member @${cleanUsername} not found.`, 'error');
        return;
      }

      await manageCaptionAdmin({
        targetUserId: String(userRow.id),
        role: adminRole,
        communityId: adminRole === 'community_admin' ? adminCommunityId || null : null,
        canManageAll: adminRole === 'global_admin' || adminBroader,
      });

      showToast(`Permissions updated for @${userRow.username}.`, 'success');
      setAdminUsername('');
      await loadDashboard();
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleRevokeAdmin = async (userId: string) => {
    setBusyActionId(userId);
    try {
      await manageCaptionAdmin({ targetUserId: userId, role: 'revoke' });
      showToast('Administrator permission revoked.', 'info');
      await loadDashboard();
    } catch (err) {
      showToast(mapCaptionError(err), 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const pendingReportsCount =
    dashboard?.reports.filter((r) => r.status === 'pending').length ?? 0;

  return (
    <div className="space-y-5">
      {/* Role Header */}
      <div className="rounded-2xl border border-[#FBBF24]/30 bg-[#0D1B38] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F59E0B] text-[#061024]">
            {permissions.is_founder ? <Crown size={20} /> : <Shield size={20} />}
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-white">
              {permissions.is_founder
                ? 'Founder Control Center'
                : permissions.is_global_admin
                  ? 'Global Administrator Dashboard'
                  : 'Community Administrator Dashboard'}
            </h2>
            <p className="text-xs text-slate-300">
              {permissions.is_founder
                ? 'Full competition, moderation, points audit, and admin permission control.'
                : permissions.is_global_admin
                  ? 'Broad competition & moderation permissions granted by the founder.'
                  : `Scoped to your assigned communities (${permissions.manageable_communities.length}).`}
            </p>
          </div>
        </div>
      </div>

      {/* Admin Sub-Navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-[#09142B] p-1">
        {(
          [
            { id: 'competitions', label: 'Competitions', icon: Plus },
            {
              id: 'moderation',
              label: pendingReportsCount > 0 ? `Reports (${pendingReportsCount})` : 'Moderation',
              icon: Flag,
            },
            { id: 'points', label: 'Points & Audit', icon: SlidersHorizontal },
            ...(permissions.is_founder
              ? [{ id: 'roles' as const, label: 'Admin Roles', icon: UserCheck }]
              : []),
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`flex min-h-[42px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#F59E0B] text-[#061024]'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Section 1: Create/Edit & Manage Competitions */}
      {section === 'competitions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Create / Edit Competition Form */}
          <form
            onSubmit={handleSaveChallenge}
            className="lg:col-span-6 rounded-3xl border border-white/10 bg-[#0D1B38] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {editingId ? 'Edit Competition' : 'Create New Competition'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-[#FBBF24] hover:underline cursor-pointer"
                >
                  New instead
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadPicture}
              className="hidden"
            />

            {/* Picture Upload & Preview */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-200">
                Challenge Picture
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={uploadingImg}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#112247] px-4 text-xs font-bold text-[#FBBF24] hover:bg-[#172B57] cursor-pointer"
                >
                  <ImagePlus size={15} />
                  <span>{uploadingImg ? 'Uploading...' : 'Upload Picture'}</span>
                </button>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Or paste image URL (https://...)"
                  className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#061024] px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FBBF24] focus:outline-none"
                />
              </div>

              {imageUrl && (
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#061024]">
                  <img
                    src={imageUrl}
                    alt="Challenge preview"
                    referrerPolicy="no-referrer"
                    className="max-h-48 w-full object-cover"
                  />
                </div>
              )}

              {dashboard && dashboard.pictures.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-slate-400">Or pick from uploaded library</p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {dashboard.pictures.slice(0, 8).map((pic) => (
                      <button
                        key={pic.id}
                        type="button"
                        onClick={() => setImageUrl(pic.image_url)}
                        className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border cursor-pointer ${
                          imageUrl === pic.image_url ? 'border-[#FBBF24]' : 'border-white/15'
                        }`}
                      >
                        <img
                          src={pic.image_url}
                          alt={pic.title || 'Library'}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-ch-title" className="block text-xs font-semibold text-slate-200">
                Challenge Title
              </label>
              <input
                id="admin-ch-title"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Monday Matatu Rush Hour Mood"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-3.5 text-sm text-white placeholder:text-slate-400 focus:border-[#FBBF24] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-ch-desc" className="block text-xs font-semibold text-slate-200">
                Instructions / Description
              </label>
              <textarea
                id="admin-ch-desc"
                rows={3}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell members what makes a winning caption..."
                className="w-full rounded-xl border border-white/15 bg-[#061024] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#FBBF24] focus:outline-none resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="admin-ch-mode" className="block text-xs font-semibold text-slate-200">
                  Game Mode
                </label>
                <select
                  id="admin-ch-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as CaptionMode)}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-3 text-sm text-white focus:border-[#FBBF24] focus:outline-none"
                >
                  {(Object.keys(CAPTION_MODE_LABELS) as CaptionMode[])
                    .filter((m) => permissions.is_global_admin || m === 'community')
                    .map((m) => (
                      <option key={m} value={m}>
                        {CAPTION_MODE_LABELS[m]}
                      </option>
                    ))}
                </select>
              </div>

              {(mode === 'community' || !permissions.is_global_admin) && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-ch-comm"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    Assigned Community
                  </label>
                  <select
                    id="admin-ch-comm"
                    value={communityId}
                    onChange={(e) => setCommunityId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-3 text-sm text-white focus:border-[#FBBF24] focus:outline-none"
                  >
                    <option value="">Select community...</option>
                    {permissions.manageable_communities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="admin-start" className="block text-[11px] font-semibold text-slate-300">
                  Opens At
                </label>
                <input
                  id="admin-start"
                  type="datetime-local"
                  required
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-2.5 text-xs text-white focus:border-[#FBBF24] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-sub-dl" className="block text-[11px] font-semibold text-slate-300">
                  Submission Deadline
                </label>
                <input
                  id="admin-sub-dl"
                  type="datetime-local"
                  required
                  value={submissionDeadline}
                  onChange={(e) => setSubmissionDeadline(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-2.5 text-xs text-white focus:border-[#FBBF24] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-vote-dl" className="block text-[11px] font-semibold text-slate-300">
                  Voting Deadline
                </label>
                <input
                  id="admin-vote-dl"
                  type="datetime-local"
                  required
                  value={votingDeadline}
                  onChange={(e) => setVotingDeadline(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-2.5 text-xs text-white focus:border-[#FBBF24] focus:outline-none"
                />
              </div>
            </div>

            <label className="flex min-h-[44px] items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
                className="h-4 w-4 accent-[#F59E0B]"
              />
              <span>Publish immediately so members can enter</span>
            </label>

            <button
              type="submit"
              disabled={savingChallenge}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] text-sm font-bold text-[#061024] hover:bg-[#FBBF24] disabled:opacity-50 cursor-pointer"
            >
              <span>
                {savingChallenge
                  ? 'Saving...'
                  : editingId
                    ? 'Save Competition Changes'
                    : 'Launch Competition'}
              </span>
            </button>
          </form>

          {/* Existing Manageable Competitions */}
          <div className="lg:col-span-6 space-y-3">
            <h3 className="font-display text-base font-bold text-white">
              Manage Competitions ({manageableChallenges.length})
            </h3>

            {manageableChallenges.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0D1B38] p-6 text-center text-sm text-slate-300">
                No competitions created yet. Use the form to launch your first one!
              </div>
            ) : (
              <div className="space-y-3">
                {manageableChallenges.map((ch) => {
                  const phase = getChallengeLifecyclePhase(ch);
                  return (
                    <div
                      key={ch.id}
                      className="rounded-2xl border border-white/10 bg-[#0D1B38] p-4 space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <img
                          src={ch.image_url}
                          alt={ch.title}
                          referrerPolicy="no-referrer"
                          className="h-16 w-20 shrink-0 rounded-xl object-cover bg-[#061024]"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="truncate font-display text-sm font-bold text-white">
                            {ch.title}
                          </p>
                          <p className="text-xs text-slate-300 tabular-nums">
                            {CAPTION_MODE_LABELS[ch.mode]} · {phase.replace('_', ' ')}
                          </p>
                          <p className="text-xs text-[#FBBF24] tabular-nums">
                            {ch.submissions_count ?? 0} captions · {ch.votes_count ?? 0} votes
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleInspect(ch.id)}
                          className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-semibold text-white hover:bg-white/5 cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>Entries &amp; Stats</span>
                        </button>

                        {ch.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => handleLoadForEdit(ch)}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-semibold text-white hover:bg-white/5 cursor-pointer"
                          >
                            <Edit3 size={13} />
                            <span>Edit</span>
                          </button>
                        )}

                        {(ch.status === 'draft' || ch.status === 'paused') && (
                          <button
                            type="button"
                            disabled={busyActionId === ch.id}
                            onClick={() => handleStatusChange(ch.id, 'published')}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                          >
                            <Play size={13} />
                            <span>Publish</span>
                          </button>
                        )}

                        {ch.status === 'published' && (
                          <button
                            type="button"
                            disabled={busyActionId === ch.id}
                            onClick={() => handleStatusChange(ch.id, 'paused')}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                          >
                            <Pause size={13} />
                            <span>Pause</span>
                          </button>
                        )}

                        {ch.status !== 'closed' && ch.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={busyActionId === ch.id}
                            onClick={() => handleStatusChange(ch.id, 'closed')}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                          >
                            <XCircle size={13} />
                            <span>Close</span>
                          </button>
                        )}

                        {ch.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={busyActionId === ch.id}
                            onClick={() => handleAnnounceWinners(ch.id)}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F59E0B] px-3 text-xs font-bold text-[#061024] hover:bg-[#FBBF24] cursor-pointer"
                          >
                            <Trophy size={13} />
                            <span>Announce Winners</span>
                          </button>
                        )}

                        {confirmDeleteId === ch.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyActionId === ch.id}
                              onClick={() => handleDeleteChallenge(ch.id)}
                              className="flex min-h-[40px] items-center gap-1 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                            >
                              <Trash2 size={13} />
                              <span>Confirm Delete</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[40px] rounded-xl border border-white/15 px-2.5 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busyActionId === ch.id}
                            onClick={() => setConfirmDeleteId(ch.id)}
                            className="flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-400/30 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/15 cursor-pointer"
                          >
                            <Trash2 size={13} />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Inspect Competition Entries & Moderation */}
      {inspectLoading && (
        <div className="rounded-2xl border border-white/10 bg-[#0D1B38] p-6 text-center text-sm text-slate-300">
          Loading competition entries...
        </div>
      )}

      {inspectDetail && !inspectLoading && section === 'competitions' && (
        <div className="rounded-3xl border border-[#FBBF24]/30 bg-[#0D1B38] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-base font-bold text-white">
                Entries for {inspectDetail.challenge.title}
              </h4>
              <p className="text-xs text-slate-300 tabular-nums">
                {inspectDetail.submissions.length} total submissions
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInspectDetail(null)}
              className="min-h-[40px] rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:bg-white/5 cursor-pointer"
            >
              Close Inspector
            </button>
          </div>

          {inspectDetail.submissions.length === 0 ? (
            <p className="text-sm text-slate-300">No entries yet.</p>
          ) : (
            <div className="space-y-2.5">
              {inspectDetail.submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-2xl border border-white/10 bg-[#09142B] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[#FBBF24] tabular-nums">
                      @{sub.username} · {sub.votes_count} votes
                      {sub.is_disqualified ? ' · DISQUALIFIED' : ''}
                    </p>
                    <p className="text-sm font-medium text-white">&ldquo;{sub.caption_text}&rdquo;</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {sub.is_disqualified ? (
                      <button
                        type="button"
                        disabled={busyActionId === sub.id}
                        onClick={() => handleModerate(sub.id, 'reinstate', 'Reinstated by admin')}
                        className="flex min-h-[40px] items-center gap-1 rounded-xl border border-emerald-400/35 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
                      >
                        <RotateCcw size={13} />
                        <span>Reinstate</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyActionId === sub.id}
                        onClick={() =>
                          handleModerate(sub.id, 'disqualify', 'Violated competition guidelines')
                        }
                        className="flex min-h-[40px] items-center gap-1 rounded-xl border border-amber-400/35 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/15 cursor-pointer"
                      >
                        <Ban size={13} />
                        <span>Disqualify</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyActionId === sub.id}
                      onClick={() => handleModerate(sub.id, 'delete', 'Removed inappropriate entry')}
                      className="flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-400/35 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Section 2: Reported Captions Moderation */}
      {section === 'moderation' && (
        <div className="rounded-3xl border border-white/10 bg-[#0D1B38] p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white">Reported Captions</h3>
          {loadingDash ? (
            <p className="text-sm text-slate-300">Loading reports...</p>
          ) : !dashboard || dashboard.reports.length === 0 ? (
            <p className="text-sm text-slate-300">No reported captions to review.</p>
          ) : (
            <div className="space-y-3">
              {dashboard.reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-2xl border border-white/10 bg-[#09142B] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#FBBF24]">
                      {rep.challenge_title || 'Challenge'} · {rep.status.toUpperCase()}
                    </span>
                    <span className="text-slate-400">
                      Author @{rep.author_username} · Reported by @{rep.reporter_username}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white">&ldquo;{rep.caption_text}&rdquo;</p>
                  <p className="text-xs text-rose-300">Reason: {rep.reason}</p>

                  {rep.status === 'pending' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyActionId === rep.id}
                        onClick={() => handleResolveReport(rep.id, 'dismissed')}
                        className="flex min-h-[40px] items-center gap-1 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:bg-white/5 cursor-pointer"
                      >
                        <CheckCircle2 size={13} />
                        <span>Dismiss</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyActionId === rep.submission_id}
                        onClick={() =>
                          handleModerate(rep.submission_id, 'disqualify', rep.reason)
                        }
                        className="flex min-h-[40px] items-center gap-1 rounded-xl bg-amber-500/20 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                      >
                        <Ban size={13} />
                        <span>Disqualify Entry</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyActionId === rep.submission_id}
                        onClick={() =>
                          handleModerate(rep.submission_id, 'delete', rep.reason)
                        }
                        className="flex min-h-[40px] items-center gap-1 rounded-xl bg-rose-500/20 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                      >
                        <Trash2 size={13} />
                        <span>Delete Entry</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Section 3: Points Correction & Audit Log */}
      {section === 'points' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleAdjustPoints}
            className="lg:col-span-5 rounded-3xl border border-white/10 bg-[#0D1B38] p-5 space-y-4"
          >
            <h3 className="font-display text-base font-bold text-white">
              Adjust Points (Audited)
            </h3>
            <p className="text-xs text-slate-300">
              Every point adjustment is permanently recorded in the audit log.
            </p>

            <div className="space-y-1.5">
              <label htmlFor="adj-user" className="block text-xs font-semibold text-slate-200">
                Member Username
              </label>
              <input
                id="adj-user"
                required
                value={pointUsername}
                onChange={(e) => setPointUsername(e.target.value)}
                placeholder="@username"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-3.5 text-sm text-white placeholder:text-slate-400 focus:border-[#FBBF24] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="adj-delta" className="block text-xs font-semibold text-slate-200">
                  Points (+/-)
                </label>
                <input
                  id="adj-delta"
                  type="number"
                  required
                  value={pointDelta}
                  onChange={(e) => setPointDelta(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-3.5 text-sm text-white focus:border-[#FBBF24] focus:outline-none tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="adj-ch" className="block text-xs font-semibold text-slate-200">
                  Competition (Optional)
                </label>
                <select
                  id="adj-ch"
                  value={pointChallengeId}
                  onChange={(e) => setPointChallengeId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-2.5 text-xs text-white focus:border-[#FBBF24] focus:outline-none"
                >
                  <option value="">General</option>
                  {manageableChallenges.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="adj-reason" className="block text-xs font-semibold text-slate-200">
                Audit Reason
              </label>
              <input
                id="adj-reason"
                required
                value={pointReason}
                onChange={(e) => setPointReason(e.target.value)}
                placeholder="e.g. Tie-breaker correction"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-3.5 text-sm text-white placeholder:text-slate-400 focus:border-[#FBBF24] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={adjustingPoints}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#F59E0B] text-sm font-bold text-[#061024] hover:bg-[#FBBF24] disabled:opacity-50 cursor-pointer"
            >
              {adjustingPoints ? 'Recording...' : 'Apply Point Adjustment'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-3xl border border-white/10 bg-[#0D1B38] p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <FileText size={16} className="text-[#FBBF24]" />
              <span>Moderation &amp; Score Audit Log</span>
            </h3>

            {!dashboard || dashboard.audit_logs.length === 0 ? (
              <p className="text-sm text-slate-300">No audit records yet.</p>
            ) : (
              <div className="max-h-[420px] overflow-y-auto divide-y divide-white/8">
                {dashboard.audit_logs.map((log) => (
                  <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white">
                        @{log.actor_username} · {log.action.replace(/_/g, ' ')}
                        {log.target_username ? ` → @${log.target_username}` : ''}
                      </span>
                      {typeof log.delta_points === 'number' && (
                        <span className="font-bold text-[#FBBF24] tabular-nums">
                          {log.delta_points > 0 ? `+${log.delta_points}` : log.delta_points} pts
                        </span>
                      )}
                    </div>
                    <p className="text-slate-300">
                      {log.reason}
                      {log.challenge_title ? ` (${log.challenge_title})` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Section 4: Founder-Only Admin Permissions */}
      {section === 'roles' && permissions.is_founder && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleGrantAdmin}
            className="lg:col-span-5 rounded-3xl border border-white/10 bg-[#0D1B38] p-5 space-y-4"
          >
            <h3 className="font-display text-base font-bold text-white">
              Assign Administrator Role
            </h3>
            <p className="text-xs text-slate-300">
              Community administrators can only manage their assigned community unless granted broader
              permission by you.
            </p>

            <div className="space-y-1.5">
              <label htmlFor="adm-user" className="block text-xs font-semibold text-slate-200">
                Member Username
              </label>
              <input
                id="adm-user"
                required
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
                placeholder="@username"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-3.5 text-sm text-white placeholder:text-slate-400 focus:border-[#FBBF24] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="adm-role" className="block text-xs font-semibold text-slate-200">
                Role Level
              </label>
              <select
                id="adm-role"
                value={adminRole}
                onChange={(e) =>
                  setAdminRole(e.target.value as 'global_admin' | 'community_admin')
                }
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-3 text-sm text-white focus:border-[#FBBF24] focus:outline-none"
              >
                <option value="community_admin">Community Admin</option>
                <option value="global_admin">Global Admin (All Competitions)</option>
              </select>
            </div>

            {adminRole === 'community_admin' && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="adm-comm" className="block text-xs font-semibold text-slate-200">
                    Assigned Community
                  </label>
                  <select
                    id="adm-comm"
                    value={adminCommunityId}
                    onChange={(e) => setAdminCommunityId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#061024] px-3 text-sm text-white focus:border-[#FBBF24] focus:outline-none"
                  >
                    <option value="">Select community...</option>
                    {permissions.manageable_communities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex min-h-[44px] items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adminBroader}
                    onChange={(e) => setAdminBroader(e.target.checked)}
                    className="h-4 w-4 accent-[#F59E0B]"
                  />
                  <span>Grant broader permission across all communities</span>
                </label>
              </>
            )}

            <button
              type="submit"
              disabled={savingAdmin}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#F59E0B] text-sm font-bold text-[#061024] hover:bg-[#FBBF24] disabled:opacity-50 cursor-pointer"
            >
              {savingAdmin ? 'Saving...' : 'Save Admin Permission'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-3xl border border-white/10 bg-[#0D1B38] p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white">Authorized Admins</h3>
            {!dashboard || dashboard.admins.length === 0 ? (
              <p className="text-sm text-slate-300">No extra admins assigned yet.</p>
            ) : (
              <div className="divide-y divide-white/8">
                {dashboard.admins.map((adm) => (
                  <div
                    key={adm.user_id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-bold text-white">
                        {adm.display_name} (@{adm.username})
                      </p>
                      <p className="text-xs text-[#FBBF24]">
                        {adm.role === 'founder'
                          ? 'Founder (Overall Control)'
                          : adm.can_manage_all || adm.role === 'global_admin'
                            ? 'Global Admin (Broader Permission)'
                            : `Community Admin · ${adm.community_name || 'Assigned Community'}`}
                      </p>
                    </div>

                    {adm.role !== 'founder' && (
                      <button
                        type="button"
                        disabled={busyActionId === adm.user_id}
                        onClick={() => handleRevokeAdmin(adm.user_id)}
                        className="min-h-[40px] rounded-xl border border-rose-400/35 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/15 cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
