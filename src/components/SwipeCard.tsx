import { Ban, Flag, Info, MapPin, MoreVertical, Star, X } from 'lucide-react';
import { motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { useState, type MouseEvent } from 'react';
import { getIntentLabel } from '../lib/datingConstants';
import type { DatingCandidate } from '../lib/types';

interface SwipeCardProps {
  candidate: DatingCandidate;
  isTop: boolean;
  onSwipe: (act: 'like' | 'pass' | 'super') => void;
  onReport?: (candidate: DatingCandidate) => void;
  onBlock?: (candidate: DatingCandidate) => void;
  readOnly?: boolean;
}

export function SwipeCard({
  candidate,
  isTop,
  onSwipe,
  onReport,
  onBlock,
  readOnly = false,
}: SwipeCardProps) {
  const photos = candidate.photos.length > 0 ? candidate.photos : candidate.avatar_url ? [candidate.avatar_url] : [];
  const [photoIdx, setPhotoIdx] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const rotate = useTransform(x, [-220, 220], [-14, 14]);
  const likeOpacity = useTransform(x, [35, 120], [0, 1]);
  const nopeOpacity = useTransform(x, [-120, -35], [1, 0]);
  const superOpacity = useTransform(y, [-130, -40], [1, 0]);

  const currentPhoto = photos[photoIdx] ?? null;

  const handlePhotoTap = (e: MouseEvent<HTMLDivElement>) => {
    if (photos.length <= 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.38) {
      setImgError(false);
      setImgLoaded(false);
      setPhotoIdx((prev) => (prev > 0 ? prev - 1 : photos.length - 1));
    } else if (relX > 0.62) {
      setImgError(false);
      setImgLoaded(false);
      setPhotoIdx((prev) => (prev + 1 < photos.length ? prev + 1 : 0));
    } else {
      setExpanded(true);
    }
  };

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (!isTop || readOnly) return;
    const { offset, velocity } = info;
    if (offset.x > 105 || (offset.x > 65 && velocity.x > 400)) {
      onSwipe('like');
    } else if (offset.x < -105 || (offset.x < -65 && velocity.x < -400)) {
      onSwipe('pass');
    } else if (offset.y < -105 && Math.abs(offset.x) < 90) {
      onSwipe('super');
    }
  };

  return (
    <>
      <motion.article
        style={isTop && !readOnly ? { x, y, rotate } : undefined}
        drag={isTop && !readOnly && !expanded}
        dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
        dragElastic={0.85}
        onDragEnd={handleDragEnd}
        whileDrag={{ scale: 1.02 }}
        className={`relative h-full w-full overflow-hidden rounded-3xl border border-black/10 dark:border-white/12 bg-[#15151F] shadow-2xl select-none ${
          isTop && !readOnly ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {/* Photo + Tap Flip Zone */}
        <div onClick={handlePhotoTap} className="relative h-full w-full bg-[#15151F]">
          {currentPhoto && !imgError ? (
            <>
              {!imgLoaded && (
                <div className="absolute inset-0 animate-pulse bg-white/10" />
              )}
              <img
                src={currentPhoto}
                alt={`${candidate.display_name} photo ${photoIdx + 1}`}
                referrerPolicy="no-referrer"
                onLoad={() => setImgLoaded(true)}
                onError={() => setImgError(true)}
                className="h-full w-full object-cover pointer-events-none"
              />
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#7C3AED]/40 via-[#EC4899]/30 to-[#F59E0B]/30 text-white">
              <span className="font-display text-5xl font-extrabold">
                {(candidate.display_name || '?').slice(0, 2).toUpperCase()}
              </span>
            </div>
          )}

          {/* Top photo progress bars */}
          {photos.length > 1 && (
            <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex gap-1.5">
              {photos.map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    idx === photoIdx ? 'bg-white shadow' : 'bg-white/35'
                  }`}
                />
              ))}
            </div>
          )}

          {/* Drag Stamp Overlays */}
          {isTop && !readOnly && (
            <>
              <motion.div
                style={{ opacity: likeOpacity }}
                className="pointer-events-none absolute left-5 top-10 z-20 -rotate-12 rounded-xl border-4 border-emerald-400 px-3 py-1 font-display text-2xl font-black tracking-wider text-emerald-400"
              >
                LIKE
              </motion.div>
              <motion.div
                style={{ opacity: nopeOpacity }}
                className="pointer-events-none absolute right-5 top-10 z-20 rotate-12 rounded-xl border-4 border-rose-500 px-3 py-1 font-display text-2xl font-black tracking-wider text-rose-500"
              >
                NOPE
              </motion.div>
              <motion.div
                style={{ opacity: superOpacity }}
                className="pointer-events-none absolute bottom-32 left-1/2 z-20 -translate-x-1/2 rounded-xl border-4 border-amber-400 px-4 py-1 font-display text-2xl font-black tracking-wider text-amber-400"
              >
                SUPER
              </motion.div>
            </>
          )}

          {/* Super Liked Me Badge */}
          {candidate.super_liked_me && (
            <div className="pointer-events-none absolute left-3.5 top-7 z-20 inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-[#111118] shadow-md">
              <Star size={12} className="fill-[#111118]" />
              <span>Super liked you</span>
            </div>
          )}

          {/* Three-dot Menu (Report / Block) */}
          {!readOnly && (onReport || onBlock) && (
            <div
              className="absolute right-3 top-7 z-30"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setMenuOpen((p) => !p)}
                aria-label="Profile safety options"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm hover:bg-black/70 cursor-pointer"
              >
                <MoreVertical size={19} />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 top-12 z-30 w-44 overflow-hidden rounded-2xl border border-white/15 bg-[#15151F] shadow-2xl py-1 text-white">
                    {onReport && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onReport(candidate);
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-white/10 cursor-pointer"
                      >
                        <Flag size={15} className="text-amber-400" />
                        <span>Report</span>
                      </button>
                    )}
                    {onBlock && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onBlock(candidate);
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Ban size={15} />
                        <span>Block</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Bottom Scrim & Candidate Details */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(true);
            }}
            className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pt-16 pb-4 text-white cursor-pointer"
          >
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-baseline gap-2">
                  <h2 className="font-display text-2xl font-extrabold truncate">
                    {candidate.display_name}
                  </h2>
                  <span className="font-display text-xl font-semibold text-white/90 tabular-nums shrink-0">
                    {candidate.age_years}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/85">
                  {candidate.county && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} className="text-[#F59E0B]" />
                      {candidate.county}
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#EC4899]">
                    {getIntentLabel(candidate.intent)}
                  </span>
                </div>

                {candidate.headline && (
                  <p className="text-sm text-white/90 line-clamp-2 pt-0.5">
                    {candidate.headline}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded(true);
                }}
                aria-label="Expand full profile"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm hover:bg-white/25 cursor-pointer"
              >
                <Info size={19} />
              </button>
            </div>
          </div>
        </div>
      </motion.article>

      {/* Expanded Full Profile Modal */}
      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${candidate.display_name} full dating profile`}
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold truncate">
                  {candidate.display_name}, {candidate.age_years}
                </h3>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                  {candidate.county ? `${candidate.county} · ` : ''}
                  {getIntentLabel(candidate.intent)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close expanded profile"
                className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={19} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {candidate.headline && (
                <p className="font-display text-base font-bold">{candidate.headline}</p>
              )}

              {candidate.about && (
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                    About me
                  </p>
                  <p className="text-sm leading-relaxed text-[#111118] dark:text-[#E8E8F2]">
                    {candidate.about}
                  </p>
                </div>
              )}

              {candidate.interests.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                    Interests
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {candidate.interests.map((interest) => (
                      <span
                        key={interest}
                        className="rounded-full border border-[#EC4899]/30 bg-[#EC4899]/10 px-3 py-1 text-xs font-semibold text-[#111118] dark:text-[#F5F5FA]"
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {photos.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                    Photos
                  </p>
                  <div className="space-y-2.5">
                    {photos.map((url, idx) => (
                      <img
                        key={`${url}-${idx}`}
                        src={url}
                        alt={`${candidate.display_name} photo ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full rounded-2xl object-cover aspect-[3/4] bg-black/10"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
