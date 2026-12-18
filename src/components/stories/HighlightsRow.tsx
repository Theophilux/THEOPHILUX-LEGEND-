import { Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { HighlightGroup, HighlightItem, StoryGroup, StoryItem } from '../../lib/types';
import { GradientButton } from '../GradientButton';
import { StoryViewer } from '../StoryViewer';
import { HighlightEditor } from './HighlightEditor';

interface HighlightsRowProps {
  profileUserId: string;
  profileUsername: string;
  profileDisplayName: string;
  profileAvatarUrl: string | null;
  profileVerified?: boolean;
  isOwnProfile: boolean;
}

export function HighlightsRow({
  profileUserId,
  profileUsername,
  profileDisplayName,
  profileAvatarUrl,
  profileVerified,
  isOwnProfile,
}: HighlightsRowProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [highlights, setHighlights] = useState<HighlightGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingHighlight, setEditingHighlight] = useState<HighlightGroup | null>(null);
  const [actionTarget, setActionTarget] = useState<HighlightGroup | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<HighlightGroup | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [viewerHighlight, setViewerHighlight] = useState<{
    group: StoryGroup;
    title: string;
  } | null>(null);

  const longPressRef = useRef<number | null>(null);

  const loadHighlights = useCallback(async () => {
    if (!profileUserId || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('highlights')
        .select('id, user_id, title, cover_url')
        .eq('user_id', profileUserId)
        .order('id', { ascending: true });

      if (error) throw error;
      setHighlights((data ?? []) as HighlightGroup[]);
    } catch {
      setHighlights([]);
    } finally {
      setLoading(false);
    }
  }, [profileUserId]);

  useEffect(() => {
    loadHighlights();
  }, [loadHighlights]);

  const openHighlight = async (hl: HighlightGroup) => {
    if (!isSupabaseConfigured) return;
    try {
      const { data, error } = await supabase
        .from('highlight_items')
        .select('id, highlight_id, media_url, caption, position')
        .eq('highlight_id', hl.id)
        .order('position', { ascending: true });

      if (error) throw error;
      const items = (data ?? []) as HighlightItem[];
      if (items.length === 0) {
        showToast('This highlight has no stories yet.', 'info');
        return;
      }

      const mappedStories: StoryItem[] = items.map((item) => ({
        id: item.id,
        user_id: profileUserId,
        media_url: item.media_url,
        caption: item.caption,
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 86400000).toISOString(),
      }));

      setViewerHighlight({
        title: hl.title,
        group: {
          user_id: profileUserId,
          username: profileUsername,
          display_name: profileDisplayName,
          avatar_url: profileAvatarUrl,
          is_verified: profileVerified,
          stories: mappedStories,
          hasUnviewed: false,
        },
      });
    } catch {
      showToast('Could not open highlight right now.', 'error');
    }
  };

  const handleDeleteHighlight = async () => {
    if (!confirmDeleteTarget || !user || !isSupabaseConfigured) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from('highlights')
        .delete()
        .eq('id', confirmDeleteTarget.id)
        .eq('user_id', user.id);
      if (error) throw error;

      setHighlights((prev) => prev.filter((h) => h.id !== confirmDeleteTarget.id));
      setConfirmDeleteTarget(null);
      showToast('Highlight deleted', 'info');
    } catch {
      showToast('Could not delete highlight right now.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (!loading && !isOwnProfile && highlights.length === 0) {
    return null;
  }

  return (
    <>
      <section aria-label="Story highlights" className="px-5">
        <div className="no-scrollbar flex items-start gap-3.5 overflow-x-auto pb-1">
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => {
                setEditingHighlight(null);
                setEditorOpen(true);
              }}
              className="flex w-16 shrink-0 flex-col items-center gap-1.5 cursor-pointer group"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-black/20 dark:border-white/25 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7] transition-transform group-active:scale-95">
                <Plus size={22} />
              </div>
              <span className="w-full truncate text-center text-[11px] font-semibold text-[#525266] dark:text-[#B4B4C7]">
                New
              </span>
            </button>
          )}

          {loading
            ? Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
                  <div className="h-16 w-16 animate-pulse rounded-full bg-black/8 dark:bg-white/10" />
                  <div className="h-2.5 w-12 animate-pulse rounded bg-black/8 dark:bg-white/10" />
                </div>
              ))
            : highlights.map((hl) => (
                <button
                  key={hl.id}
                  type="button"
                  onPointerDown={() => {
                    if (!isOwnProfile) return;
                    longPressRef.current = window.setTimeout(() => {
                      longPressRef.current = null;
                      setActionTarget(hl);
                    }, 520);
                  }}
                  onPointerUp={() => {
                    if (longPressRef.current !== null) {
                      window.clearTimeout(longPressRef.current);
                      longPressRef.current = null;
                    }
                  }}
                  onPointerCancel={() => {
                    if (longPressRef.current !== null) {
                      window.clearTimeout(longPressRef.current);
                      longPressRef.current = null;
                    }
                  }}
                  onContextMenu={(e) => {
                    if (!isOwnProfile) return;
                    e.preventDefault();
                    setActionTarget(hl);
                  }}
                  onClick={() => openHighlight(hl)}
                  className="flex w-16 shrink-0 flex-col items-center gap-1.5 cursor-pointer group"
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-black/15 dark:border-white/20 p-0.5 transition-transform group-active:scale-95">
                    <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                      {hl.cover_url ? (
                        <img
                          src={hl.cover_url}
                          alt={hl.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Sparkles size={18} className="text-[#EC4899]" />
                      )}
                    </div>
                  </div>
                  <span className="w-full truncate text-center text-[11px] font-medium text-[#111118] dark:text-[#E8E8F2]">
                    {hl.title}
                  </span>
                </button>
              ))}
        </div>
      </section>

      <HighlightEditor
        open={editorOpen}
        existingHighlight={editingHighlight}
        onClose={() => {
          setEditorOpen(false);
          setEditingHighlight(null);
        }}
        onSaved={loadHighlights}
      />

      {viewerHighlight && (
        <StoryViewer
          groups={[viewerHighlight.group]}
          initialGroupIndex={0}
          highlightTitle={viewerHighlight.title}
          onClose={() => setViewerHighlight(null)}
        />
      )}

      {/* Long-press Highlight Actions Sheet */}
      {actionTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Highlight options"
          onClick={() => setActionTarget(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 pb-safe space-y-2 shadow-2xl"
          >
            <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
            <p className="pb-1 text-center font-display text-sm font-bold">{actionTarget.title}</p>
            <button
              type="button"
              onClick={() => {
                const target = actionTarget;
                setActionTarget(null);
                setEditingHighlight(target);
                setEditorOpen(true);
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
            >
              <Pencil size={17} className="text-[#EC4899]" />
              <span>Edit highlight</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = actionTarget;
                setActionTarget(null);
                setConfirmDeleteTarget(target);
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 size={17} />
              <span>Delete highlight</span>
            </button>
          </div>
        </div>
      )}

      {confirmDeleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete highlight"
          onClick={() => setConfirmDeleteTarget(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 text-center shadow-2xl"
          >
            <h3 className="font-display text-base font-bold">
              Delete &ldquo;{confirmDeleteTarget.title}&rdquo;?
            </h3>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              Your past stories stay safe in your Story Archive.
            </p>
            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setConfirmDeleteTarget(null)}>
                Cancel
              </GradientButton>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteHighlight}
                className="min-h-[48px] flex-1 rounded-full bg-rose-600 px-4 text-sm font-bold text-white cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
