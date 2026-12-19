import {
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import type { AffinityResult } from '../../lib/loungeAffinity';
import { getCleanIntentLabel } from '../../lib/loungeAffinity';
import type { LoungeMember } from '../../lib/types';
import { AffinityRing } from './AffinityRing';

interface LoungeMemberCardProps {
  member: LoungeMember;
  affinity: AffinityResult;
  presence?: { isActiveNow: boolean; label: string } | null;
  mode: 'gallery' | 'spotlight';
  chatBusy?: boolean;
  waveBusy?: boolean;
  waved?: boolean;
  saved?: boolean;
  onToggleSave?: (member: LoungeMember) => void;
  onOpenDossier: (member: LoungeMember) => void;
  onChat: (member: LoungeMember) => void;
  onWave: (member: LoungeMember) => void;
}

export function LoungeMemberCard({
  member,
  affinity,
  presence,
  mode,
  chatBusy = false,
  waveBusy = false,
  waved = false,
  saved = false,
  onToggleSave,
  onOpenDossier,
  onChat,
  onWave,
}: LoungeMemberCardProps) {
  const photos =
    member.photos.length > 0
      ? member.photos
      : member.avatar_url
        ? [member.avatar_url]
        : [];
  const [photoIdx, setPhotoIdx] = useState(0);
  const safeIdx = photos.length > 0 ? photoIdx % photos.length : 0;
  const activePhoto = photos[safeIdx] ?? null;

  const initials = (member.display_name || member.username || 'TC')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const metaParts: string[] = [];
  if (member.county) metaParts.push(member.county);
  if (member.intent) metaParts.push(getCleanIntentLabel(member.intent));
  else if (member.gender === 'woman') metaParts.push('Woman');
  else if (member.gender === 'man') metaParts.push('Man');

  const handlePhotoStep = (e: MouseEvent, delta: number) => {
    e.stopPropagation();
    if (photos.length <= 1) return;
    setPhotoIdx((prev) => (prev + delta + photos.length) % photos.length);
  };

  if (mode === 'gallery') {
    return (
      <article
        onClick={() => onOpenDossier(member)}
        className="group relative flex flex-col overflow-hidden rounded-[22px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] lounge-card-shadow transition-all hover:border-[#D4AF37]/60 cursor-pointer"
      >
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#1D1D29]">
          {activePhoto ? (
            <img
              src={activePhoto}
              alt={member.display_name}
              referrerPolicy="no-referrer"
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2E1065] via-[#4C0519] to-[#1C1917] font-editorial text-4xl font-semibold text-[#F3D98B]">
              {initials}
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/88 via-black/38 to-transparent" />

          <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-1.5">
            {presence?.isActiveNow ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Active
              </span>
            ) : affinity.score !== null ? (
              <div className="rounded-full bg-black/45 p-0.5 backdrop-blur-md">
                <AffinityRing score={affinity.score} size={32} strokeWidth={2.3} darkSurface />
              </div>
            ) : (
              <span />
            )}

            {onToggleSave && (
              <button
                type="button"
                aria-label={saved ? 'Remove from saved' : 'Save profile'}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSave(member);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/70 cursor-pointer"
              >
                <Bookmark
                  size={13}
                  className={saved ? 'fill-[#F3D98B] text-[#F3D98B]' : 'text-white'}
                />
              </button>
            )}
          </div>

          <div className="absolute inset-x-3 bottom-3 space-y-0.5 text-white">
            <div className="flex items-center gap-1">
              <h3 className="font-editorial text-[22px] font-semibold leading-none tracking-tight truncate">
                {member.display_name}
              </h3>
              <span className="font-editorial text-lg font-medium text-white/85 tabular-nums shrink-0">
                {member.age_years}
              </span>
              {member.is_verified && (
                <BadgeCheck size={14} className="shrink-0 text-[#F3D98B]" aria-label="Verified" />
              )}
            </div>
            {metaParts.length > 0 && (
              <p className="truncate text-[11px] font-normal text-white/80">
                {metaParts.join(' · ')}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-black/6 dark:border-white/8 px-2.5 py-2">
          <button
            type="button"
            disabled={waveBusy}
            onClick={(e) => {
              e.stopPropagation();
              onWave(member);
            }}
            className={`min-h-[34px] rounded-full px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
              waved
                ? 'text-[#B8860B] dark:text-[#F3D98B]'
                : 'text-[#525266] dark:text-[#B4B4C7] hover:text-[#111118] dark:hover:text-white'
            }`}
          >
            {waveBusy ? 'Sending…' : waved ? 'Waved ✓' : 'Wave'}
          </button>

          <button
            type="button"
            disabled={chatBusy}
            onClick={(e) => {
              e.stopPropagation();
              onChat(member);
            }}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#111118] dark:bg-white/12 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[#9F1239] dark:hover:bg-[#BE123C] cursor-pointer"
          >
            {chatBusy ? <Loader2 size={12} className="animate-spin" /> : <MessageSquare size={12} />}
            <span>Message</span>
          </button>
        </div>
      </article>
    );
  }

  /* ---------------- EDITORIAL SPOTLIGHT MODE ---------------- */
  const excerpt = member.headline || member.about || member.bio || null;

  return (
    <article
      onClick={() => onOpenDossier(member)}
      className="group overflow-hidden rounded-[26px] border border-black/8 dark:border-white/10 bg-white dark:bg-[#14141D] lounge-card-shadow transition-colors hover:border-[#D4AF37]/50 cursor-pointer"
    >
      <div className="relative aspect-[4/4.6] w-full overflow-hidden bg-[#1D1D29]">
        {activePhoto ? (
          <img
            src={activePhoto}
            alt={member.display_name}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2E1065] via-[#4C0519] to-[#1C1917] font-editorial text-6xl font-semibold text-[#F3D98B]">
            {initials}
          </div>
        )}

        {photos.length > 1 && (
          <div className="pointer-events-none absolute inset-x-3 top-3 mr-12 flex gap-1.5">
            {photos.map((_, idx) => (
              <div
                key={idx}
                className={`h-[2px] flex-1 rounded-full transition-colors ${
                  idx === safeIdx ? 'bg-[#F3D98B]' : 'bg-white/35'
                }`}
              />
            ))}
          </div>
        )}

        {onToggleSave && (
          <button
            type="button"
            aria-label={saved ? 'Remove from saved' : 'Save profile'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(member);
            }}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/48 text-white backdrop-blur-md transition-colors hover:bg-black/70 cursor-pointer"
          >
            <Bookmark
              size={15}
              className={saved ? 'fill-[#F3D98B] text-[#F3D98B]' : 'text-white'}
            />
          </button>
        )}

        {photos.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(e) => handlePhotoStep(e, -1)}
              className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition-colors hover:bg-black/65 cursor-pointer"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={(e) => handlePhotoStep(e, 1)}
              className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition-colors hover:bg-black/65 cursor-pointer"
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

        <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 text-white">
          <div className="min-w-0 space-y-1">
            {presence && (
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/85">
                {presence.isActiveNow && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                )}
                {presence.label}
              </p>
            )}
            <div className="flex items-baseline gap-2">
              <h3 className="font-editorial text-[32px] font-semibold leading-none truncate">
                {member.display_name}
              </h3>
              <span className="font-editorial text-2xl text-white/80 tabular-nums shrink-0">
                {member.age_years}
              </span>
              {member.is_verified && (
                <BadgeCheck size={17} className="shrink-0 text-[#F3D98B] self-center" />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/80">
              {member.county && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} className="text-[#F3D98B]" />
                  {member.county}
                </span>
              )}
              {member.county && member.intent && <span aria-hidden="true">·</span>}
              {member.intent && <span>{getCleanIntentLabel(member.intent)}</span>}
              {!member.has_dating_profile && (
                <>
                  {(member.county || member.intent) && <span aria-hidden="true">·</span>}
                  <span>Community</span>
                </>
              )}
            </div>
          </div>

          {affinity.score !== null && (
            <div className="rounded-full bg-black/45 p-1 backdrop-blur-md">
              <AffinityRing score={affinity.score} size={46} strokeWidth={2.8} darkSurface />
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3.5 px-4 pt-3.5 pb-4">
        {excerpt && (
          <p className="font-editorial text-[19px] italic leading-snug text-[#272736] dark:text-[#E8E8F2]">
            &ldquo;{excerpt}&rdquo;
          </p>
        )}

        {(affinity.reasons.length > 0 || member.interests.length > 0) && (
          <p className="text-xs leading-relaxed text-[#525266] dark:text-[#A8A8C0]">
            {affinity.reasons.length > 0
              ? affinity.reasons.join(' · ')
              : member.interests.slice(0, 4).join(' · ')}
          </p>
        )}

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={waveBusy}
            onClick={(e) => {
              e.stopPropagation();
              onWave(member);
            }}
            className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
              waved
                ? 'border-[#D4AF37]/60 bg-[#D4AF37]/12 text-[#8F6500] dark:text-[#F3D98B]'
                : 'border-black/12 dark:border-white/14 text-[#111118] dark:text-[#F5F5FA] hover:border-[#D4AF37]/60'
            }`}
          >
            <Sparkles size={14} className={waved ? 'text-[#D4AF37]' : 'text-[#B8860B] dark:text-[#F3D98B]'} />
            <span>{waveBusy ? 'Sending…' : waved ? 'Wave sent' : 'Send Wave'}</span>
          </button>

          <button
            type="button"
            disabled={chatBusy}
            onClick={(e) => {
              e.stopPropagation();
              onChat(member);
            }}
            className="inline-flex min-h-[44px] flex-[1.35] items-center justify-center gap-2 rounded-full lounge-cta text-xs font-semibold text-white transition-all active:scale-[0.99] cursor-pointer"
          >
            {chatBusy ? <Loader2 size={14} className="animate-spin" /> : <MessageSquare size={14} />}
            <span>Start Conversation</span>
          </button>
        </div>
      </div>
    </article>
  );
}
