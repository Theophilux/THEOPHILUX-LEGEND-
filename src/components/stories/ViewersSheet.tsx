import { Eye, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { formatTimeAgo } from '../../lib/timeUtils';
import type { StoryViewerItem } from '../../lib/types';
import { Avatar } from '../Avatar';

interface ViewersSheetProps {
  storyId: string;
  open: boolean;
  onClose: () => void;
}

export function ViewersSheet({ storyId, open, onClose }: ViewersSheetProps) {
  const navigate = useNavigate();
  const [viewers, setViewers] = useState<StoryViewerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !storyId || !isSupabaseConfigured) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const { data, error: rpcErr } = await supabase.rpc('story_viewers', { sid: storyId });
        if (rpcErr) throw rpcErr;
        if (!cancelled) {
          setViewers((data ?? []) as StoryViewerItem[]);
        }
      } catch {
        if (!cancelled) {
          setError('Could not load viewers right now.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, storyId]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Story viewers"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/65 backdrop-blur-sm"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[68dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="border-b border-black/6 dark:border-white/8 px-4 pt-2.5 pb-3">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Eye size={18} className="text-[#EC4899]" />
              <h2 className="font-display text-base font-bold">
                Viewers{' '}
                {!loading && (
                  <span className="text-sm font-semibold text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    ({viewers.length})
                  </span>
                )}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close viewers"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2 pb-safe">
          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-14 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8"
                />
              ))}
            </div>
          ) : error ? (
            <p className="py-10 text-center text-sm text-rose-500">{error}</p>
          ) : viewers.length === 0 ? (
            <div className="py-14 text-center space-y-1.5">
              <p className="font-display text-base font-bold">No views yet 👀</p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                When friends watch your story, they&apos;ll show up here.
              </p>
            </div>
          ) : (
            viewers.map((v) => (
              <button
                key={v.viewer_id}
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/profile/${v.viewer_id}`);
                }}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-black/6 dark:border-white/8 px-3 py-2 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    src={v.avatar_url}
                    name={v.display_name || v.username}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{v.display_name || v.username}</p>
                    <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                      @{v.username} · {formatTimeAgo(v.viewed_at)}
                    </p>
                  </div>
                </div>

                {v.emoji && (
                  <span className="shrink-0 text-xl leading-none" aria-label={`Reacted ${v.emoji}`}>
                    {v.emoji}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
}
