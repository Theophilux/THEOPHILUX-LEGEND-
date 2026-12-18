import { ArrowLeft, BookmarkPlus, History, RefreshCw, Star } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { HighlightEditor } from '../components/stories/HighlightEditor';
import { StoryViewer } from '../components/StoryViewer';
import { useAuth } from '../hooks/useAuth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { StoryAudience, StoryGroup, StoryItem } from '../lib/types';

export function StoryArchive() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [stories, setStories] = useState<StoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [highlightStory, setHighlightStory] = useState<StoryItem | null>(null);

  const loadArchive = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('stories')
        .select('id, user_id, media_url, caption, created_at, expires_at, audience, poll_question, poll_a, poll_b')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (fetchErr) throw fetchErr;
      setStories(
        (data ?? []).map((r) => ({
          id: String(r.id),
          user_id: String(r.user_id),
          media_url: String(r.media_url),
          caption: r.caption ? String(r.caption) : null,
          created_at: String(r.created_at),
          expires_at: String(r.expires_at),
          audience: (r.audience === 'close_friends' ? 'close_friends' : 'everyone') as StoryAudience,
          poll_question: r.poll_question ? String(r.poll_question) : null,
          poll_a: r.poll_a ? String(r.poll_a) : null,
          poll_b: r.poll_b ? String(r.poll_b) : null,
        }))
      );
    } catch {
      setError('Could not load your story archive right now.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadArchive();
  }, [loadArchive]);

  const openViewerAt = (index: number) => {
    setViewerIndex(index);
  };

  const viewerGroup: StoryGroup | null =
    viewerIndex !== null && user && stories[viewerIndex]
      ? {
          user_id: user.id,
          username: profile?.username || 'you',
          display_name: profile?.display_name || 'Your archive',
          avatar_url: profile?.avatar_url ?? null,
          is_verified: Boolean(profile?.is_verified),
          stories: [stories[viewerIndex]],
          hasUnviewed: false,
        }
      : null;

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col pb-8">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-base font-bold">Story Archive</h1>
          <div className="w-11" aria-hidden="true" />
        </header>

        <main className="flex-1 p-3">
          {loading ? (
            <div className="grid grid-cols-3 gap-1.5">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  className="aspect-[9/14] animate-pulse rounded-xl bg-black/8 dark:bg-white/10"
                />
              ))}
            </div>
          ) : error ? (
            <div className="m-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={loadArchive}>
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw size={15} />
                  <span>Retry</span>
                </span>
              </GradientButton>
            </div>
          ) : stories.length === 0 ? (
            <div className="m-4 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
                <History size={24} />
              </div>
              <p className="font-display text-lg font-bold">No archived stories yet</p>
              <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
                Every story you post is saved here automatically so you can rewatch or pin them to Highlights anytime.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {stories.map((st, idx) => {
                const dateLabel = new Date(st.created_at).toLocaleDateString('en-KE', {
                  month: 'short',
                  day: 'numeric',
                });
                return (
                  <div
                    key={st.id}
                    className="group relative aspect-[9/14] overflow-hidden rounded-xl bg-[#15151F]"
                  >
                    <button
                      type="button"
                      onClick={() => openViewerAt(idx)}
                      className="h-full w-full cursor-pointer"
                    >
                      <img
                        src={st.media_url}
                        alt={st.caption || `Story from ${dateLabel}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    </button>

                    <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/65 to-transparent p-1.5 flex items-center justify-between">
                      <span className="rounded-md bg-black/50 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                        {dateLabel}
                      </span>
                      {st.audience === 'close_friends' && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
                          <Star size={10} className="fill-white" />
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setHighlightStory(st)}
                      aria-label="Add to Highlights"
                      className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm hover:bg-[#EC4899] cursor-pointer"
                    >
                      <BookmarkPlus size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      <BottomNav />

      {viewerGroup && (
        <StoryViewer
          groups={[viewerGroup]}
          initialGroupIndex={0}
          onClose={() => setViewerIndex(null)}
          onStoryDeleted={loadArchive}
        />
      )}

      {highlightStory && (
        <HighlightEditor
          open={Boolean(highlightStory)}
          preselectedStory={highlightStory}
          onClose={() => setHighlightStory(null)}
        />
      )}
    </MobileShell>
  );
}
