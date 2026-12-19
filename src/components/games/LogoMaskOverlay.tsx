import type { LogoMaskMode } from '../../lib/guessData';

interface LogoMaskOverlayProps {
  mode: LogoMaskMode;
  revealed?: boolean;
}

/**
 * Shared opaque logo/crest text masker used in both Super Tournament and Guess Arena.
 * Covers printed club names, banners, and wordmarks solidly (zero translucent bleed-through)
 * while keeping the iconic emblem shape, colors, and mascot clear.
 * Smoothly dissolves out once `revealed` becomes true.
 */
export function LogoMaskOverlay({ mode, revealed = false }: LogoMaskOverlayProps) {
  if (mode === 'none' || mode === 'zoom-center') return null;

  const baseTransition =
    'pointer-events-none transition-opacity duration-300 ' + (revealed ? 'opacity-0' : 'opacity-100');

  if (mode === 'crest-ring') {
    return (
      <div
        aria-hidden="true"
        className={`absolute inset-0 z-10 flex items-center justify-center p-2 ${baseTransition}`}
      >
        {/* Solid opaque ring covering outer circular club names (e.g. Chelsea, Man Utd, Bayern, PSG, Celtic) */}
        <div
          className="aspect-square w-[92%] rounded-full border-[46px] border-[#0F172A] shadow-inner"
          style={{
            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08), 0 0 0 18px #0F172A',
          }}
        />
      </div>
    );
  }

  if (mode === 'top-band') {
    return (
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 z-10 h-[36%] bg-[#0F172A] shadow-md flex items-end justify-center pb-2 ${baseTransition}`}
      >
        <div className="h-[3px] w-12 rounded-full bg-white/15" />
      </div>
    );
  }

  if (mode === 'bottom-band') {
    return (
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-0 z-10 h-[36%] bg-[#0F172A] shadow-md flex items-start justify-center pt-2 ${baseTransition}`}
      >
        <div className="h-[3px] w-12 rounded-full bg-white/15" />
      </div>
    );
  }

  if (mode === 'top-bottom') {
    return (
      <>
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 z-10 h-[30%] bg-[#0F172A] shadow-sm flex items-end justify-center pb-1.5 ${baseTransition}`}
        >
          <div className="h-[2px] w-10 rounded-full bg-white/15" />
        </div>
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 bottom-0 z-10 h-[30%] bg-[#0F172A] shadow-sm flex items-start justify-center pt-1.5 ${baseTransition}`}
        >
          <div className="h-[2px] w-10 rounded-full bg-white/15" />
        </div>
      </>
    );
  }

  if (mode === 'wordmark-blur') {
    return (
      <div
        aria-hidden="true"
        className={`absolute inset-0 z-10 flex items-center justify-center bg-slate-950/35 backdrop-blur-[11px] ${baseTransition}`}
      >
        <div className="rounded-xl bg-[#0F172A]/80 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/75 border border-white/10">
          Wordmark Hidden
        </div>
      </div>
    );
  }

  // center-band: solid opaque band obscuring middle ribbons (FCB, BVB 09, Bayer 04, CARP, CABJ, etc.)
  return (
    <div
      aria-hidden="true"
      className={`absolute inset-x-0 top-1/2 z-10 h-[28%] -translate-y-1/2 bg-[#0F172A] shadow-md flex items-center justify-center ${baseTransition}`}
    >
      <div className="h-[2px] w-16 rounded-full bg-white/15" />
    </div>
  );
}
