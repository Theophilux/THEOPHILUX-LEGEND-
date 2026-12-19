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
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { useState } from 'react';
import { getCleanIntentLabel, type AffinityResult } from '../../lib/loungeAffinity';
import type { LoungeMember } from '../../lib/types';
import { AffinityRing } from './AffinityRing';

interface EnrichedMember {
  member: LoungeMember;
  affinity: AffinityResult;
  presence: { isActiveNow: boolean; label: string } | null;
}

interface LoungeDeckViewProps {
  items: EnrichedMember[];
  chatBusyId: string | null;
  waveBusyId: string | null;
  wavedIds: Set<string>;
  favoriteIds: Set<string>;
  onToggleSave: (member: LoungeMember) => void;
  onOpenDossier: (member: LoungeMember) => void;
  onChat: (member: LoungeMember) => void;
  onWave: (member: LoungeMember) => void;
}

export function LoungeDeckView({
  items,
  chatBusyId,
  waveBusyId,
  wavedIds,
  favoriteIds,
  onToggleSave,
  onOpenDossier,
  onChat,
  onWave,
}: LoungeDeckViewProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [photoIdx, setPhotoIdx] = useState(0);

  if (items.length === 0) return null;

  const safeIndex = index % items.length;
  const current = items[safeIndex];
  const { member, affinity, presence } = current;
  const photos =
    member.photos.length > 0 ? member.photos : member.avatar_url ? [member.avatar_url] : [];
  const safePhotoIdx = photos.length > 0 ? photoIdx % photos.length : 0;
  const activePhoto = photos[safePhotoIdx] ?? null;

  const saved = favoriteIds.has(member.user_id);
  const waved = wavedIds.has(member.user_id);
  const chatBusy = chatBusyId === member.user_id;
  const waveBusy = waveBusyId === member.user_id;

  const step = (delta: 1 | -1) => {
    setDirection(delta);
    setPhotoIdx(0);
    setIndex((prev) => (prev + delta + items.length) % items.length);
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -75 || info.velocity.x < -420) {
      step(1);
    } else if (info.offset.x > 75 || info.velocity.x > 420) {
      step(-1);
    }
  };

  const initials = (member.display_name || member.username || 'TC')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-[11px] text-[#76768C] dark:text-[#9898B0]">
        <span>Swipe or tap arrows to browse everyone</span>
        <span className="font-semibold text-[#111118] dark:text-[#F5F3EE] tabular-nums">
          {safeIndex + 1} / {items.length}
        </span>
      </div>

      {/* Tactile Editorial Deck */}
      <div className="relative mx-auto aspect-[3/4.05] w-full max-w-[420px]">
        {/* Background depth card */}
        {items.length > 1 && (
          <div
            aria-hidden="true"
            className="absolute inset-0 scale-[0.95] translate-y-2.5 rounded-[28px] border border-black/8 dark:border-white/10 bg-[#EDEBE6] dark:bg-[#191924] opacity-75"
          />
        )}

        <AnimatePresence mode="popLayout" custom={direction}>
          <motion.article
            key={member.user_id}
            custom={direction}
            initial={{ opacity: 0, x: direction * 90, scale: 0.96, rotate: direction * 2 }}
            animate={{ opacity: 1, x: 0, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, x: -direction * 140, scale: 0.95, rotate: -direction * 4 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            drag={items.length > 1 ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.45}
            onDragEnd={handleDragEnd}
            onClick={() => onOpenDossier(member)}
            className="relative h-full w-full overflow-hidden rounded-[28px] border border-black/10 dark:border-white/12 bg-[#14141D] lounge-card-shadow cursor-pointer select-none"
          >
            {activePhoto ? (
              <img
                src={activePhoto}
                alt={member.display_name}
                referrerPolicy="no-referrer"
                draggable={false}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2E1065] via-[#4C0519] to-[#1C1917] font-editorial text-7xl font-semibold text-[#F3D98B]">
                {initials}
              </div>
            )}

            {/* Photo Indicator Bars */}
            {photos.length > 1 && (
              <div className="pointer-events-none absolute inset-x-4 top-3.5 mr-12 flex gap-1.5">
                {photos.map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-[2.5px] flex-1 rounded-full ${
                      idx === safePhotoIdx ? 'bg-[#F3D98B]' : 'bg-white/35'
                    }`}
                  />
                ))}
              </div>
            )}

            {/* Top Tap Zones to flip member's photos */}
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous portrait"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIdx((p) => (p - 1 + photos.length) % photos.length);
                  }}
                  className="absolute inset-y-16 left-0 w-1/4 cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Next portrait"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIdx((p) => (p + 1) % photos.length);
                  }}
                  className="absolute inset-y-16 right-0 w-1/4 cursor-pointer"
                />
              </>
            )}

            {/* Save Button */}
            <button
              type="button"
              aria-label={saved ? 'Remove from saved' : 'Save profile'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(member);
              }}
              className="absolute right-3.5 top-3.5 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md hover:bg-black/70 cursor-pointer"
            >
              <Bookmark
                size={16}
                className={saved ? 'fill-[#F3D98B] text-[#F3D98B]' : 'text-white'}
              />
            </button>

            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/94 via-black/48 to-transparent" />

            <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3 text-white">
              <div className="min-w-0 space-y-1.5">
                {presence && (
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/85">
                    {presence.isActiveNow && (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    )}
                    {presence.label}
                  </p>
                )}
                <div className="flex items-baseline gap-2">
                  <h3 className="font-editorial text-[36px] font-semibold leading-none truncate">
                    {member.display_name}
                  </h3>
                  <span className="font-editorial text-2xl text-white/80 tabular-nums shrink-0">
                    {member.age_years}
                  </span>
                  {member.is_verified && (
                    <BadgeCheck size={17} className="shrink-0 text-[#F3D98B] self-center" />
                  )}
                </div>
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-white/80">
                  {member.county && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} className="text-[#F3D98B]" />
                      {member.county}
                    </span>
                  )}
                  {member.county && member.intent && <span aria-hidden="true">·</span>}
                  {member.intent && <span>{getCleanIntentLabel(member.intent)}</span>}
                </p>
                {(member.headline || member.about || member.bio) && (
                  <p className="line-clamp-2 font-editorial text-[18px] italic leading-snug text-white/90">
                    &ldquo;{member.headline || member.about || member.bio}&rdquo;
                  </p>
                )}
              </div>

              {affinity.score !== null && (
                <div className="rounded-full bg-black/45 p-1 backdrop-blur-md">
                  <AffinityRing score={affinity.score} size={50} strokeWidth={3} darkSurface />
                </div>
              )}
            </div>
          </motion.article>
        </AnimatePresence>
      </div>

      {/* Classic Tactile Controls Bar (No Matching / No Rewind Paywall!) */}
      <div className="flex items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => step(-1)}
          disabled={items.length <= 1}
          aria-label="Previous member"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-black/12 dark:border-white/15 bg-white dark:bg-[#14141D] text-[#525266] dark:text-[#C5C5D8] transition-transform hover:scale-105 active:scale-95 disabled:opacity-35 cursor-pointer"
        >
          <ChevronLeft size={20} />
        </button>

        <button
          type="button"
          disabled={waveBusy}
          onClick={() => onWave(member)}
          aria-label="Send Wave"
          className={`flex h-14 min-w-[104px] items-center justify-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-transform hover:scale-[1.03] active:scale-95 cursor-pointer ${
            waved
              ? 'border-[#D4AF37]/70 bg-[#D4AF37]/14 text-[#8F6500] dark:text-[#F3D98B]'
              : 'border-[#D4AF37]/45 bg-white dark:bg-[#14141D] text-[#111118] dark:text-[#F5F3EE]'
          }`}
        >
          {waveBusy ? (
            <Loader2 size={15} className="animate-spin text-[#D4AF37]" />
          ) : (
            <Sparkles size={15} className="text-[#D4AF37]" />
          )}
          <span>{waved ? 'Waved' : 'Wave'}</span>
        </button>

        <button
          type="button"
          disabled={chatBusy}
          onClick={() => onChat(member)}
          aria-label="Start Conversation"
          className="flex h-14 min-w-[116px] items-center justify-center gap-1.5 rounded-full lounge-cta px-5 text-xs font-semibold text-white transition-transform hover:scale-[1.03] active:scale-95 cursor-pointer"
        >
          {chatBusy ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <MessageSquare size={15} />
          )}
          <span>Message</span>
        </button>

        <button
          type="button"
          onClick={() => step(1)}
          disabled={items.length <= 1}
          aria-label="Next member"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-black/12 dark:border-white/15 bg-white dark:bg-[#14141D] text-[#525266] dark:text-[#C5C5D8] transition-transform hover:scale-105 active:scale-95 disabled:opacity-35 cursor-pointer"
        >
          <ChevronRight size={20} />
        </button>
      </div>
    </div>
  );
}
