import { Check, Crown, Loader2, Lock, Sparkles, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Avatar } from '../Avatar';
import { useAuth } from '../../hooks/useAuth';
import { equipSuperPerkRpc, isFounderIdentity, refreshSuperProgressForUser } from '../../hooks/useSuperPerks';
import { useToast } from '../../hooks/useToast';
import {
  getNextLockedPerk,
  getPerksBySlot,
  getSuperPerkById,
  type SuperPerkDef,
  type SuperPerkSlot,
  type UserSuperProgress,
} from '../../lib/superPerks';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

interface LeaderRow {
  pos: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  tournament_points: number;
  tournaments_won: number;
  finals_reached: number;
  active_super_badge: string | null;
}

const SLOT_TABS: Array<{ slot: SuperPerkSlot; label: string; emoji: string }> = [
  { slot: 'profile_theme', label: 'Profiles', emoji: '✨' },
  { slot: 'chat_theme', label: 'Chat Themes', emoji: '💬' },
  { slot: 'story_frame', label: 'Stories', emoji: '🌈' },
  { slot: 'super_badge', label: 'Badges', emoji: '👑' },
];

export function SuperVaultTab({
  userId,
  progress,
  onProgressUpdated,
}: {
  userId: string;
  progress: UserSuperProgress | null;
  onProgressUpdated: (next: UserSuperProgress) => void;
}) {
  const { user, isOwner } = useAuth();
  const { showToast } = useToast();
  const isFounder = isFounderIdentity({ email: user?.email, isOwner });
  const [section, setSection] = useState<'perks' | 'leaders'>('perks');
  const [activeSlot, setActiveSlot] = useState<SuperPerkSlot>('profile_theme');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [leaders, setLeaders] = useState<LeaderRow[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  const pts = progress?.tournament_points ?? 0;
  const nextPerk = getNextLockedPerk(pts);
  const nextPct = nextPerk
    ? Math.min(100, Math.round((pts / Math.max(1, nextPerk.pointsRequired)) * 100))
    : 100;

  useEffect(() => {
    if (!userId || !isSupabaseConfigured) return;
    void refreshSuperProgressForUser(userId, { isFounder }).then(onProgressUpdated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, isFounder]);

  useEffect(() => {
    if (section !== 'leaders' || !isSupabaseConfigured) return;
    let cancelled = false;
    setLbLoading(true);
    (async () => {
      try {
        const { data, error } = await supabase.rpc('super_tournament_leaderboard');
        if (error) throw error;
        if (!cancelled && Array.isArray(data)) {
          setLeaders(
            data.map((r: Record<string, unknown>, idx: number) => ({
              pos: Number(r.pos ?? idx + 1),
              user_id: String(r.user_id ?? ''),
              username: String(r.username ?? 'player'),
              display_name: String(r.display_name ?? r.username ?? 'Player'),
              avatar_url: r.avatar_url ? String(r.avatar_url) : null,
              tournament_points: Number(r.tournament_points ?? 0),
              tournaments_won: Number(r.tournaments_won ?? 0),
              finals_reached: Number(r.finals_reached ?? 0),
              active_super_badge: r.active_super_badge ? String(r.active_super_badge) : null,
            }))
          );
        }
      } catch {
        if (!cancelled) setLeaders([]);
      } finally {
        if (!cancelled) setLbLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [section]);

  const getEquippedForSlot = (slot: SuperPerkSlot): string | null => {
    if (!progress) return null;
    if (slot === 'chat_theme') return progress.active_chat_theme;
    if (slot === 'profile_theme') return progress.active_profile_theme;
    if (slot === 'story_frame') return progress.active_story_frame;
    return progress.active_super_badge;
  };

  const handleEquip = async (perk: SuperPerkDef) => {
    if (!isSupabaseConfigured) return;
    const isEquipped = getEquippedForSlot(perk.slot) === perk.id;
    setBusyId(perk.id);
    try {
      const updated = await equipSuperPerkRpc(userId, perk.slot, isEquipped ? null : perk.id, {
        isFounder,
      });
      onProgressUpdated(updated);
      showToast(
        isEquipped ? `Removed ${perk.name}` : `Equipped ${perk.emoji} ${perk.name}!`,
        'success'
      );
    } catch {
      showToast(
        `Earn ${perk.pointsRequired.toLocaleString()} Tournament Points to unlock ${perk.name}.`,
        'info'
      );
    } finally {
      setBusyId(null);
    }
  };

  const perksInSlot = getPerksBySlot(activeSlot);

  return (
    <div className="space-y-4 pb-6">
      {/* Permanent Tournament Points Prestige Card */}
      <div className="rounded-3xl super-profile-nebula-elite p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-amber-300">
              <Sparkles size={11} />
              <span>Super Vault</span>
            </p>
            <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums">
              {pts.toLocaleString()} <span className="text-sm font-bold text-white/80">pts</span>
            </p>
          </div>
          <div className="text-right text-[11px] font-semibold text-white/85 space-y-0.5 tabular-nums">
            <p>🏆 {progress?.tournaments_won ?? 0} won</p>
            <p>🥈 {progress?.finals_reached ?? 0} finals</p>
            <p>⚔️ {progress?.tournaments_played ?? 0} played</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-white/90">
            <span>
              {nextPerk
                ? `Next unlock: ${nextPerk.emoji} ${nextPerk.name}`
                : 'All Super Perks unlocked!'}
            </span>
            <span className="tabular-nums">
              {nextPerk ? `${pts} / ${nextPerk.pointsRequired}` : 'MAX'}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/30">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 via-pink-400 to-cyan-300 transition-all duration-300"
              style={{ width: `${Math.max(4, nextPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Perks vs Champions toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-1">
        <button
          type="button"
          onClick={() => setSection('perks')}
          className={`min-h-[42px] rounded-xl text-xs font-bold cursor-pointer transition-all ${
            section === 'perks'
              ? 'bg-brand-gradient text-white shadow-sm'
              : 'text-[#525266] dark:text-[#9898B0]'
          }`}
        >
          ✨ Super Unlocks
        </button>
        <button
          type="button"
          onClick={() => setSection('leaders')}
          className={`min-h-[42px] rounded-xl text-xs font-bold cursor-pointer transition-all ${
            section === 'leaders'
              ? 'bg-brand-gradient text-white shadow-sm'
              : 'text-[#525266] dark:text-[#9898B0]'
          }`}
        >
          🏆 Top Champions
        </button>
      </div>

      {section === 'perks' ? (
        <div className="space-y-3">
          {/* Slot selector */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {SLOT_TABS.map((t) => {
              const active = activeSlot === t.slot;
              return (
                <button
                  key={t.slot}
                  type="button"
                  onClick={() => setActiveSlot(t.slot)}
                  className={`shrink-0 min-h-[40px] rounded-full px-3.5 text-xs font-bold border transition-all cursor-pointer ${
                    active
                      ? 'border-[#EC4899] bg-[#EC4899]/12 text-[#EC4899]'
                      : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#9898B0]'
                  }`}
                >
                  {t.emoji} {t.label}
                </button>
              );
            })}
          </div>

          {/* Perk cards */}
          <div className="space-y-3">
            {perksInSlot.map((perk) => {
              const unlocked = pts >= perk.pointsRequired;
              const equipped = getEquippedForSlot(perk.slot) === perk.id;
              const isBusy = busyId === perk.id;

              return (
                <div
                  key={perk.id}
                  className={`overflow-hidden rounded-3xl border bg-white dark:bg-[#15151F] transition-all ${
                    equipped
                      ? 'border-[#EC4899] shadow-brand-glow'
                      : 'border-black/8 dark:border-white/10'
                  }`}
                >
                  {/* Visual preview strip */}
                  <div
                    className="relative flex h-20 items-center justify-between px-4 text-white"
                    style={{ backgroundImage: perk.previewGradient }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-black/25 text-2xl backdrop-blur-md">
                        {perk.emoji}
                      </span>
                      <div>
                        <p className="font-display text-sm font-extrabold">{perk.name}</p>
                        <p className="text-[11px] text-white/85">{perk.tagline}</p>
                      </div>
                    </div>

                    {!unlocked && (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/45 backdrop-blur-md">
                        <Lock size={14} />
                      </span>
                    )}
                    {equipped && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-extrabold text-white">
                        <Check size={11} />
                        Active
                      </span>
                    )}
                  </div>

                  {/* Action footer */}
                  <div className="flex items-center justify-between gap-2 px-4 py-3">
                    <span className="text-xs font-bold text-[#76768C] dark:text-[#9898B0] tabular-nums">
                      {unlocked
                        ? `Unlocked at ${perk.pointsRequired.toLocaleString()} pts`
                        : `${perk.pointsRequired.toLocaleString()} pts needed`}
                    </span>

                    <button
                      type="button"
                      disabled={!unlocked || isBusy}
                      onClick={() => void handleEquip(perk)}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        equipped
                          ? 'border border-black/12 dark:border-white/15 bg-black/5 dark:bg-white/10 text-[#111118] dark:text-white'
                          : unlocked
                            ? 'bg-brand-gradient text-white shadow-sm'
                            : 'bg-black/8 dark:bg-white/8 text-[#76768C]'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : equipped ? (
                        <span>Remove</span>
                      ) : unlocked ? (
                        <span>Equip</span>
                      ) : (
                        <>
                          <Lock size={12} />
                          <span>Locked</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : lbLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 size={24} className="animate-spin text-[#EC4899]" />
        </div>
      ) : leaders.length === 0 ? (
        <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-2">
          <Trophy size={28} className="mx-auto text-[#F59E0B]" />
          <p className="font-display text-sm font-bold">No champions yet</p>
          <p className="text-xs text-[#76768C]">
            Finish a Super Tournament to claim the #1 spot!
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {leaders.map((row) => {
            const badge = getSuperPerkById(row.active_super_badge);
            return (
              <div
                key={row.user_id}
                className="flex items-center gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3"
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${
                    row.pos === 1
                      ? 'bg-amber-400 text-black'
                      : row.pos === 2
                        ? 'bg-slate-300 text-black'
                        : row.pos === 3
                          ? 'bg-orange-400 text-black'
                          : 'bg-black/6 dark:bg-white/8 text-[#76768C]'
                  }`}
                >
                  {row.pos}
                </span>
                <Avatar src={row.avatar_url} name={row.display_name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-sm font-bold">
                    <span className="truncate">{row.display_name}</span>
                    {row.pos === 1 && <Crown size={13} className="text-amber-400 shrink-0" />}
                    {badge && <span className="text-xs">{badge.emoji}</span>}
                  </p>
                  <p className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    @{row.username} · {row.tournaments_won} wins · {row.finals_reached} finals
                  </p>
                </div>
                <span className="shrink-0 font-display text-sm font-extrabold text-[#F59E0B] tabular-nums">
                  {row.tournament_points.toLocaleString()}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
