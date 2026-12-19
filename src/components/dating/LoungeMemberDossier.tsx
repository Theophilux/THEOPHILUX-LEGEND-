import {
  BadgeCheck,
  Ban,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  Loader2,
  MapPin,
  MessageSquare,
  Send,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  buildOpeningLines,
  getCleanIntentLabel,
  type AffinityResult,
} from '../../lib/loungeAffinity';
import type { LoungeMember } from '../../lib/types';
import { AffinityRing } from './AffinityRing';

interface LoungeMemberDossierProps {
  member: LoungeMember;
  affinity: AffinityResult;
  presence?: { isActiveNow: boolean; label: string } | null;
  chatBusy?: boolean;
  waveBusy?: boolean;
  waved?: boolean;
  saved?: boolean;
  onToggleSave?: (member: LoungeMember) => void;
  onCopyHandle?: (member: LoungeMember) => void;
  onClose: () => void;
  onChat: (member: LoungeMember) => void;
  onSendIntroMessage?: (member: LoungeMember, text: string) => void;
  onWave: (member: LoungeMember, note?: string) => void;
  onViewProfile: (member: LoungeMember) => void;
  onBlock: (member: LoungeMember) => void;
  onReport: (member: LoungeMember) => void;
}

export function LoungeMemberDossier({
  member,
  affinity,
  presence,
  chatBusy = false,
  waveBusy = false,
  waved = false,
  saved = false,
  onToggleSave,
  onCopyHandle,
  onClose,
  onChat,
  onSendIntroMessage,
  onWave,
  onViewProfile,
  onBlock,
  onReport,
}: LoungeMemberDossierProps) {
  const photos =
    member.photos.length > 0
      ? member.photos
      : member.avatar_url
        ? [member.avatar_url]
        : [];
  const [photoIdx, setPhotoIdx] = useState(0);
  const [customNote, setCustomNote] = useState('');
  const safeIdx = photos.length > 0 ? photoIdx % photos.length : 0;
  const activePhoto = photos[safeIdx] ?? null;

  const openingLines = buildOpeningLines(member, affinity);
  const sharedNorm = new Set(
    affinity.sharedInterests.map((s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim())
  );

  const initials = (member.display_name || member.username || 'TC')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const trimmedNote = customNote.trim();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${member.display_name} profile`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/78 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] border border-black/10 dark:border-white/12 bg-[#FAF9F7] dark:bg-[#111118] shadow-2xl"
      >
        <div className="flex-1 overflow-y-auto">
          {/* Editorial Hero Gallery */}
          <div className="relative aspect-[4/4.4] w-full bg-[#1B1B26]">
            {activePhoto ? (
              <img
                src={activePhoto}
                alt={member.display_name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2E1065] via-[#4C0519] to-[#1C1917] font-editorial text-6xl font-semibold text-[#F3D98B]">
                {initials}
              </div>
            )}

            <div className="absolute right-3 top-3 flex items-center gap-2">
              {onToggleSave && (
                <button
                  type="button"
                  onClick={() => onToggleSave(member)}
                  aria-label={saved ? 'Remove from saved' : 'Save profile'}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md hover:bg-black/70 cursor-pointer"
                >
                  <Bookmark
                    size={16}
                    className={saved ? 'fill-[#F3D98B] text-[#F3D98B]' : 'text-white'}
                  />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close profile"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md hover:bg-black/70 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {photos.length > 1 && (
              <>
                <div className="pointer-events-none absolute inset-x-4 top-4 mr-24 flex gap-1.5">
                  {photos.map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-[2.5px] flex-1 rounded-full ${
                        idx === safeIdx ? 'bg-[#F3D98B]' : 'bg-white/35'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() => setPhotoIdx((p) => (p - 1 + photos.length) % photos.length)}
                  className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm cursor-pointer"
                >
                  <ChevronLeft size={19} />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() => setPhotoIdx((p) => (p + 1) % photos.length)}
                  className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm cursor-pointer"
                >
                  <ChevronRight size={19} />
                </button>
              </>
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/92 via-black/45 to-transparent" />
            <div className="absolute inset-x-5 bottom-4 flex items-end justify-between gap-3 text-white">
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
                  <h2 className="font-editorial text-[34px] font-semibold leading-none truncate">
                    {member.display_name}
                  </h2>
                  <span className="font-editorial text-2xl text-white/80 tabular-nums shrink-0">
                    {member.age_years}
                  </span>
                  {member.is_verified && (
                    <BadgeCheck size={17} className="shrink-0 text-[#F3D98B] self-center" />
                  )}
                </div>
                <p className="text-xs text-white/80 flex flex-wrap items-center gap-x-2">
                  <span>@{member.username}</span>
                  {member.county && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={11} className="text-[#F3D98B]" />
                        {member.county}
                      </span>
                    </>
                  )}
                  {member.intent && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{getCleanIntentLabel(member.intent)}</span>
                    </>
                  )}
                </p>
              </div>
              {affinity.score !== null && (
                <div className="rounded-full bg-black/45 p-1 backdrop-blur-md">
                  <AffinityRing score={affinity.score} size={50} strokeWidth={3} darkSurface />
                </div>
              )}
            </div>
          </div>

          {/* Dossier Body */}
          <div className="space-y-5 px-5 py-5">
            {/* Quick Actions Row */}
            <div className="flex items-center justify-between gap-2 border-b border-black/8 dark:border-white/8 pb-4">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B8860B] dark:text-[#F3D98B]">
                  {affinity.label}
                </p>
                <p className="text-xs text-[#525266] dark:text-[#A8A8C0]">
                  {affinity.reasons.length > 0
                    ? affinity.reasons.join(' · ')
                    : member.has_dating_profile
                      ? 'Open to genuine introductions and conversation.'
                      : 'Active member on Theophilux Connect.'}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {onCopyHandle && (
                  <button
                    type="button"
                    onClick={() => onCopyHandle(member)}
                    aria-label="Copy username"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-black/12 dark:border-white/14 text-[#525266] dark:text-[#B4B4C7] hover:border-[#D4AF37]/60 cursor-pointer"
                  >
                    <Copy size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onViewProfile(member)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-black/12 dark:border-white/14 px-3 text-xs font-medium text-[#111118] dark:text-[#F5F5FA] hover:border-[#D4AF37]/60 cursor-pointer"
                >
                  <UserRound size={13} />
                  <span>Profile</span>
                </button>
              </div>
            </div>

            {/* Real Compatibility Breakdown Bars */}
            {affinity.breakdown.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#76768C]">
                  Affinity Breakdown
                </h3>
                <div className="space-y-2.5">
                  {affinity.breakdown.map((item) => (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#272736] dark:text-[#E8E8F2]">
                          {item.label}
                        </span>
                        <span className="text-[11px] text-[#76768C] dark:text-[#A8A8C0]">
                          {item.detail}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#BE123C] transition-all duration-500"
                          style={{ width: `${item.value}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {member.headline && (
              <p className="font-editorial text-[22px] italic leading-snug text-[#1F1F2E] dark:text-[#F0EFEA]">
                &ldquo;{member.headline}&rdquo;
              </p>
            )}

            {(member.about || member.bio) && (
              <section className="space-y-1.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#76768C]">
                  About
                </h3>
                <p className="text-sm leading-relaxed text-[#343446] dark:text-[#C9C9DB] whitespace-pre-line">
                  {member.about || member.bio}
                </p>
              </section>
            )}

            {member.interests.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#76768C]">
                  Interests
                </h3>
                <div className="flex flex-wrap gap-2">
                  {member.interests.map((interest) => {
                    const key = interest.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim();
                    const isShared = sharedNorm.has(key);
                    return (
                      <span
                        key={interest}
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          isShared
                            ? 'border border-[#D4AF37]/55 bg-[#D4AF37]/12 text-[#8F6500] dark:text-[#F3D98B]'
                            : 'border border-black/8 dark:border-white/10 text-[#525266] dark:text-[#B4B4C7]'
                        }`}
                      >
                        {interest}
                      </span>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Personal Note & Curated Opening Line Composer */}
            <section className="space-y-2.5 border-t border-black/8 dark:border-white/8 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#76768C]">
                  Write a Personal Intro
                </h3>
                <span className="text-[11px] text-[#76768C] tabular-nums">
                  {customNote.length}/180
                </span>
              </div>

              <textarea
                rows={2}
                maxLength={180}
                placeholder={`Say hello to ${member.display_name.split(' ')[0]}…`}
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#171722] px-3.5 py-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#D4AF37] focus:outline-none resize-none"
              />

              {trimmedNote && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={waveBusy}
                    onClick={() => {
                      onWave(member, trimmedNote);
                      setCustomNote('');
                    }}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#D4AF37]/55 bg-[#D4AF37]/10 text-xs font-semibold text-[#8F6500] dark:text-[#F3D98B] cursor-pointer"
                  >
                    <Sparkles size={13} />
                    <span>Send as Wave</span>
                  </button>
                  {onSendIntroMessage && (
                    <button
                      type="button"
                      disabled={chatBusy}
                      onClick={() => {
                        onSendIntroMessage(member, trimmedNote);
                        setCustomNote('');
                      }}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full lounge-cta text-xs font-semibold text-white cursor-pointer"
                    >
                      <Send size={13} />
                      <span>Send in Chat</span>
                    </button>
                  )}
                </div>
              )}

              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] text-[#76768C]">Or tap a suggested line:</p>
                {openingLines.map((line) => (
                  <button
                    key={line}
                    type="button"
                    onClick={() => setCustomNote(line)}
                    className="flex min-h-[42px] w-full items-center justify-between gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#171722] px-3.5 py-2 text-left text-xs leading-relaxed text-[#272736] dark:text-[#E4E4F0] transition-colors hover:border-[#D4AF37]/60 cursor-pointer"
                  >
                    <span>{line}</span>
                    <Send size={12} className="shrink-0 text-[#B8860B] dark:text-[#F3D98B]" />
                  </button>
                ))}
              </div>
            </section>

            {/* Safety Actions */}
            <div className="flex items-center justify-center gap-6 border-t border-black/6 dark:border-white/8 pt-3 text-xs text-[#76768C]">
              <button
                type="button"
                onClick={() => onReport(member)}
                className="inline-flex min-h-[36px] items-center gap-1.5 hover:text-amber-500 cursor-pointer"
              >
                <Flag size={13} />
                <span>Report</span>
              </button>
              <button
                type="button"
                onClick={() => onBlock(member)}
                className="inline-flex min-h-[36px] items-center gap-1.5 hover:text-rose-500 cursor-pointer"
              >
                <Ban size={13} />
                <span>Block</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sticky Primary Actions */}
        <div className="flex items-center gap-2.5 border-t border-black/8 dark:border-white/10 bg-[#FAF9F7]/95 dark:bg-[#111118]/95 px-5 py-3.5 pb-safe backdrop-blur-md">
          <button
            type="button"
            disabled={waveBusy}
            onClick={() => onWave(member, trimmedNote || undefined)}
            className={`inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full border text-xs font-semibold cursor-pointer ${
              waved
                ? 'border-[#D4AF37]/60 bg-[#D4AF37]/12 text-[#8F6500] dark:text-[#F3D98B]'
                : 'border-black/14 dark:border-white/16 text-[#111118] dark:text-[#F5F5FA]'
            }`}
          >
            <Sparkles size={14} className="text-[#D4AF37]" />
            <span>{waved ? 'Wave Sent' : 'Wave'}</span>
          </button>

          <button
            type="button"
            disabled={chatBusy}
            onClick={() =>
              trimmedNote && onSendIntroMessage
                ? onSendIntroMessage(member, trimmedNote)
                : onChat(member)
            }
            className="inline-flex min-h-[46px] flex-[1.5] items-center justify-center gap-2 rounded-full lounge-cta text-xs font-semibold text-white cursor-pointer"
          >
            {chatBusy ? <Loader2 size={15} className="animate-spin" /> : <MessageSquare size={15} />}
            <span>{trimmedNote ? 'Send Message' : 'Start Conversation'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
