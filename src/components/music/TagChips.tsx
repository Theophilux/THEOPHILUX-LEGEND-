import { Loader2, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  fetchMusicTags,
  MusicApiError,
  type SoundstripeTag,
  type SoundstripeTagCategory,
} from '../../lib/music';

interface TagChipsProps {
  category: SoundstripeTagCategory;
  selectedNames: string[];
  onToggleTag: (category: SoundstripeTagCategory, tagName: string) => void;
}

const tagListCache = new Map<
  SoundstripeTagCategory,
  { tags: SoundstripeTag[]; page: number; hasNext: boolean }
>();

export function TagChips({ category, selectedNames, onToggleTag }: TagChipsProps) {
  const cached = tagListCache.get(category);
  const [tags, setTags] = useState<SoundstripeTag[]>(cached?.tags ?? []);
  const [page, setPage] = useState<number>(cached?.page ?? 1);
  const [hasNext, setHasNext] = useState<boolean>(cached?.hasNext ?? false);
  const [loading, setLoading] = useState<boolean>(!cached);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const existing = tagListCache.get(category);
    if (existing) {
      setTags(existing.tags);
      setPage(existing.page);
      setHasNext(existing.hasNext);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchMusicTags(category, 1)
      .then((res) => {
        if (cancelled) return;
        tagListCache.set(category, { tags: res.tags, page: 1, hasNext: res.hasNext });
        setTags(res.tags);
        setPage(1);
        setHasNext(res.hasNext);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof MusicApiError ? err.message : 'Could not load tags right now.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [category]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasNext) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    try {
      const res = await fetchMusicTags(category, nextPage);
      const merged = [...tags];
      const seen = new Set(merged.map((t) => t.id));
      for (const t of res.tags) {
        if (!seen.has(t.id)) {
          seen.add(t.id);
          merged.push(t);
        }
      }
      tagListCache.set(category, { tags: merged, page: nextPage, hasNext: res.hasNext });
      setTags(merged);
      setPage(nextPage);
      setHasNext(res.hasNext);
    } catch {
      // keep existing tags
    } finally {
      setLoadingMore(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-wrap gap-2 py-1">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="h-8 w-20 animate-pulse rounded-full bg-black/8 dark:bg-white/10"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return <p className="py-2 text-xs text-rose-500">{error}</p>;
  }

  if (tags.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => {
        const active = selectedNames.includes(tag.name);
        return (
          <button
            key={tag.id}
            type="button"
            onClick={() => onToggleTag(category, tag.name)}
            className={`min-h-[34px] rounded-full px-3 text-xs font-semibold transition-all cursor-pointer ${
              active
                ? 'bg-brand-gradient text-white shadow-sm'
                : 'border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.05] text-[#111118] dark:text-[#E8E8F2] hover:border-[#EC4899]/50'
            }`}
          >
            {tag.name}
          </button>
        );
      })}

      {hasNext && (
        <button
          type="button"
          onClick={handleLoadMore}
          disabled={loadingMore}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-dashed border-[#EC4899]/50 px-3 text-xs font-bold text-[#EC4899] hover:bg-[#EC4899]/10 cursor-pointer"
        >
          {loadingMore ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
          <span>More</span>
        </button>
      )}
    </div>
  );
}

interface ActiveFilterPill {
  id: string;
  label: string;
  onRemove: () => void;
}

export function ActiveFilterChips({
  items,
  onClearAll,
}: {
  items: ActiveFilterPill[];
  onClearAll: () => void;
}) {
  if (items.length === 0) return null;

  return (
    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onRemove}
          className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full bg-[#EC4899]/14 px-2.5 text-[11px] font-bold text-[#EC4899] cursor-pointer"
        >
          <span>{item.label}</span>
          <X size={11} />
        </button>
      ))}
      <button
        type="button"
        onClick={onClearAll}
        className="min-h-[30px] shrink-0 rounded-full px-2.5 text-[11px] font-bold text-[#76768C] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white cursor-pointer"
      >
        Clear
      </button>
    </div>
  );
}
