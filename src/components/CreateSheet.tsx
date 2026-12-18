import { Camera, Clapperboard, GraduationCap, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';
import { useNavigate } from 'react-router-dom';

interface CreateSheetProps {
  open: boolean;
  onClose: () => void;
  onOpenStoryCreator: () => void;
}

interface CreateOption {
  id: string;
  label: string;
  subtitle: string;
  emoji: string;
  Icon: typeof Camera;
  accentClass: string;
  onSelect: () => void;
}

export function CreateSheet({ open, onClose, onOpenStoryCreator }: CreateSheetProps) {
  const navigate = useNavigate();
  const pushedHistoryRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const touchStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const dismiss = useCallback((popHistory = true) => {
    setDragOffsetY(0);
    if (popHistory && pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
    } else {
      pushedHistoryRef.current = false;
    }
    onCloseRef.current();
  }, []);

  const navigateFromSheet = useCallback(
    (to: string) => {
      const replaceCurrent = pushedHistoryRef.current;
      pushedHistoryRef.current = false;
      setDragOffsetY(0);
      onCloseRef.current();
      navigate(to, { replace: replaceCurrent });
    },
    [navigate]
  );

  useEffect(() => {
    if (!open) return;
    window.history.pushState({ tcSheet: 'create' }, '');
    pushedHistoryRef.current = true;

    const handlePopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        setDragOffsetY(0);
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [open]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy > 0) {
      setDragOffsetY(dy);
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetY > 80) {
      dismiss(true);
    } else {
      setDragOffsetY(0);
    }
    touchStartYRef.current = null;
  };

  const options: CreateOption[] = [
    {
      id: 'new_post',
      label: 'New post',
      subtitle: 'Photos, videos & music',
      emoji: '📷',
      Icon: Camera,
      accentClass: 'bg-[#EC4899]/12 text-[#EC4899]',
      onSelect: () => navigateFromSheet('/add'),
    },
    {
      id: 'new_reel',
      label: 'New reel',
      subtitle: 'Short vertical video with sound',
      emoji: '🎬',
      Icon: Clapperboard,
      accentClass: 'bg-[#7C3AED]/12 text-[#7C3AED]',
      onSelect: () => navigateFromSheet('/add?type=reel'),
    },
    {
      id: 'new_story',
      label: 'New story',
      subtitle: '24h photo, text or poll',
      emoji: '✨',
      Icon: Sparkles,
      accentClass: 'bg-[#F59E0B]/15 text-[#F59E0B]',
      onSelect: () => {
        dismiss(true);
        window.setTimeout(() => onOpenStoryCreator(), 80);
      },
    },
    {
      id: 'new_class',
      label: 'New class',
      subtitle: 'Start a campus or study circle',
      emoji: '🏫',
      Icon: GraduationCap,
      accentClass: 'bg-emerald-500/12 text-emerald-500',
      onSelect: () => navigateFromSheet('/classes?create=1'),
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => dismiss(true)}
          role="dialog"
          aria-modal="true"
          aria-label="Create new content"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: dragOffsetY }}
            exit={{ y: '100%' }}
            transition={{ duration: dragOffsetY > 0 ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className="w-full max-w-[480px] rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] pb-safe shadow-2xl"
          >
            {/* Drag handle */}
            <div className="flex justify-center pt-3 pb-1">
              <span className="h-1.5 w-11 rounded-full bg-black/15 dark:bg-white/20" />
            </div>

            <div className="flex items-center justify-between px-5 pb-3 pt-1">
              <h2 className="font-display text-base font-bold text-[#111118] dark:text-white">
                Create
              </h2>
              <button
                type="button"
                onClick={() => dismiss(true)}
                aria-label="Close create menu"
                className="flex h-11 w-11 -mr-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={19} />
              </button>
            </div>

            <div className="px-4 pb-5 space-y-2">
              {options.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onSelect}
                  className="flex min-h-[56px] w-full items-center gap-3.5 rounded-2xl border border-black/6 dark:border-white/8 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 py-2.5 text-left transition-transform active:scale-[0.98] hover:border-[#EC4899]/40 cursor-pointer"
                >
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg ${item.accentClass}`}
                  >
                    <span aria-hidden="true">{item.emoji}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#111118] dark:text-white leading-tight">
                      {item.label}
                    </p>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0] truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
