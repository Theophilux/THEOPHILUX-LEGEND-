import { Check, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { HighlightGroup, HighlightItem, StoryItem } from '../../lib/types';
import { GradientButton } from '../GradientButton';
import { TextInput } from '../TextInput';

interface HighlightEditorProps {
  open: boolean;
  onClose: () => void;
  existingHighlight?: HighlightGroup | null;
  preselectedStory?: StoryItem | null;
  onSaved?: () => void;
}

export function HighlightEditor({
  open,
  onClose,
  existingHighlight = null,
  preselectedStory = null,
  onSaved,
}: HighlightEditorProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [title, setTitle] = useState('');
  const [archiveStories, setArchiveStories] = useState<StoryItem[]>([]);
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !user || !isSupabaseConfigured) return;

    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const { data: storiesData, error } = await supabase
          .from('stories')
          .select('id, user_id, media_url, caption, created_at, expires_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        if (error) throw error;
        const loadedStories = (storiesData ?? []) as StoryItem[];

        let initialSelected: string[] = [];
        let initialCover: string | null = null;
        let initialTitle = '';

        if (existingHighlight) {
          initialTitle = existingHighlight.title || '';
          initialCover = existingHighlight.cover_url;
          const { data: itemsData } = await supabase
            .from('highlight_items')
            .select('id, highlight_id, media_url, caption, position')
            .eq('highlight_id', existingHighlight.id)
            .order('position', { ascending: true });
          initialSelected = ((itemsData ?? []) as HighlightItem[]).map((i) => i.media_url);
        } else if (preselectedStory) {
          initialSelected = [preselectedStory.media_url];
          initialCover = preselectedStory.media_url;
        }

        if (!cancelled) {
          setArchiveStories(loadedStories);
          setTitle(initialTitle);
          setSelectedUrls(initialSelected);
          setCoverUrl(initialCover ?? initialSelected[0] ?? null);
        }
      } catch {
        if (!cancelled) {
          showToast('Could not load your story archive right now.', 'error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [existingHighlight, open, preselectedStory, showToast, user]);

  if (!open) return null;

  const toggleStoryUrl = (url: string) => {
    setSelectedUrls((prev) => {
      const exists = prev.includes(url);
      const next = exists ? prev.filter((u) => u !== url) : [...prev, url];
      if (!exists && !coverUrl) {
        setCoverUrl(url);
      } else if (exists && coverUrl === url) {
        setCoverUrl(next[0] ?? null);
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!user || !isSupabaseConfigured || saving) return;
    const cleanTitle = title.trim().slice(0, 20);
    if (!cleanTitle) {
      showToast('Give your highlight a short title (max 20 chars).', 'warning');
      return;
    }
    if (selectedUrls.length === 0) {
      showToast('Pick at least one story for this highlight.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const finalCover = coverUrl || selectedUrls[0];
      const storyByUrl = new Map(archiveStories.map((s) => [s.media_url, s]));

      let highlightId = existingHighlight?.id;
      if (highlightId) {
        const { error: updErr } = await supabase
          .from('highlights')
          .update({ title: cleanTitle, cover_url: finalCover })
          .eq('id', highlightId)
          .eq('user_id', user.id);
        if (updErr) throw updErr;

        await supabase.from('highlight_items').delete().eq('highlight_id', highlightId);
      } else {
        const { data: created, error: insErr } = await supabase
          .from('highlights')
          .insert({
            user_id: user.id,
            title: cleanTitle,
            cover_url: finalCover,
          })
          .select('id')
          .single();
        if (insErr) throw insErr;
        highlightId = String(created.id);
      }

      const itemRows = selectedUrls.map((url, idx) => ({
        highlight_id: highlightId!,
        media_url: url,
        caption: storyByUrl.get(url)?.caption ?? null,
        position: idx,
      }));

      const { error: itemsErr } = await supabase.from('highlight_items').insert(itemRows);
      if (itemsErr) throw itemsErr;

      showToast(existingHighlight ? 'Highlight updated ✨' : 'Highlight saved! ✨', 'success');
      onSaved?.();
      onClose();
    } catch {
      showToast('Could not save highlight right now.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={existingHighlight ? 'Edit highlight' : 'New highlight'}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[84dvh] w-full max-w-[460px] flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles size={17} className="text-[#EC4899]" />
            <h2 className="font-display text-base font-bold">
              {existingHighlight ? 'Edit highlight' : 'New highlight'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close highlight editor"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-[#EC4899] bg-black/10 dark:bg-white/10 flex items-center justify-center">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt="Highlight cover"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Sparkles size={20} className="text-[#76768C]" />
              )}
            </div>
            <div className="flex-1">
              <TextInput
                label="Title (max 20 chars)"
                placeholder="e.g. Weekend Vibes"
                maxLength={20}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
          </div>

          {selectedUrls.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#76768C] dark:text-[#9898B0]">
                Tap a selected story to set as cover
              </p>
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {selectedUrls.map((url) => {
                  const isCover = coverUrl === url;
                  return (
                    <button
                      key={`cover-${url}`}
                      type="button"
                      onClick={() => setCoverUrl(url)}
                      className={`relative h-14 w-11 shrink-0 overflow-hidden rounded-xl border-2 cursor-pointer ${
                        isCover ? 'border-[#EC4899] ring-2 ring-[#EC4899]/40' : 'border-transparent'
                      }`}
                    >
                      <img
                        src={url}
                        alt="Cover option"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-bold text-[#76768C] dark:text-[#9898B0]">
              Select from your story archive ({selectedUrls.length} selected)
            </p>

            {loading ? (
              <div className="grid grid-cols-3 gap-1.5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[9/14] animate-pulse rounded-xl bg-black/8 dark:bg-white/10"
                  />
                ))}
              </div>
            ) : archiveStories.length === 0 ? (
              <div className="rounded-2xl border border-black/8 dark:border-white/10 p-8 text-center">
                <p className="text-sm font-semibold">No stories in your archive yet</p>
                <p className="mt-1 text-xs text-[#76768C] dark:text-[#9898B0]">
                  Post a story first, then save your favourites as profile highlights.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {archiveStories.map((st) => {
                  const checked = selectedUrls.includes(st.media_url);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleStoryUrl(st.media_url)}
                      className={`relative aspect-[9/14] overflow-hidden rounded-xl bg-black/20 cursor-pointer ${
                        checked ? 'ring-2 ring-[#EC4899]' : ''
                      }`}
                    >
                      <img
                        src={st.media_url}
                        alt={st.caption || 'Archived story'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <span
                        className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                          checked
                            ? 'border-white bg-[#EC4899] text-white'
                            : 'border-white/80 bg-black/40'
                        }`}
                      >
                        {checked && <Check size={13} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-black/8 dark:border-white/10 p-4 pb-safe flex gap-2.5">
          <GradientButton variant="secondary" onClick={onClose}>
            Cancel
          </GradientButton>
          <GradientButton
            onClick={handleSave}
            loading={saving}
            disabled={!title.trim() || selectedUrls.length === 0}
          >
            {existingHighlight ? 'Save changes' : 'Create highlight'}
          </GradientButton>
        </div>
      </div>
    </div>
  );
}
