import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Film,
  Loader2,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useIsAdmin } from '../../hooks/useIsAdmin';
import { useToast } from '../../hooks/useToast';
import { ensureFreshSessionUserId } from '../../lib/mediaUpload';
import {
  CURATED_SOCIAL_REELS,
  SKIPPED_GENERIC_SOCIAL_ITEMS,
  formatEmbedCaption,
  parseSocialEmbed,
} from '../../lib/socialEmbeds';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

interface SocialReelImporterProps {
  onImported?: () => void;
}

export function SocialReelImporter({ onImported }: SocialReelImporterProps) {
  const { isAdmin, checking } = useIsAdmin();
  const { showToast } = useToast();

  const [expanded, setExpanded] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchSummary, setBatchSummary] = useState<{ added: number; skipped: number } | null>(null);
  const [singleUrl, setSingleUrl] = useState('');
  const [singleTitle, setSingleTitle] = useState('');
  const [singleBusy, setSingleBusy] = useState(false);

  if (checking || !isAdmin) {
    return null;
  }

  const handleImportBatch = async () => {
    if (batchBusy || !isSupabaseConfigured) return;
    setBatchBusy(true);
    setBatchSummary(null);
    try {
      const userId = await ensureFreshSessionUserId(false);
      const urls = CURATED_SOCIAL_REELS.map((item) => item.url);

      // Avoid duplicate imports if tapped again
      const { data: existingRows, error: fetchErr } = await supabase
        .from('posts')
        .select('media_url')
        .in('media_url', urls);
      if (fetchErr) throw fetchErr;

      const existingSet = new Set(
        (existingRows ?? []).map((r) => String(r.media_url ?? '').trim().replace(/\/+$/, ''))
      );

      let added = 0;
      let skipped = 0;

      for (const item of CURATED_SOCIAL_REELS) {
        const normalizedKey = item.url.trim().replace(/\/+$/, '');
        if (existingSet.has(normalizedKey)) {
          skipped += 1;
          continue;
        }
        const parsed = parseSocialEmbed(item.url);
        if (!parsed) {
          skipped += 1;
          continue;
        }
        const { error: insertErr } = await supabase.from('posts').insert({
          user_id: userId,
          media_url: item.url,
          caption: formatEmbedCaption(item.title, parsed),
          is_reel: true,
        });
        if (insertErr) throw insertErr;
        added += 1;
      }

      setBatchSummary({ added, skipped });
      if (added > 0) {
        showToast(
          `Published ${added} embedded ${added === 1 ? 'reel' : 'reels'}${skipped > 0 ? ` (${skipped} already added)` : ''}.`,
          'success'
        );
        onImported?.();
      } else {
        showToast('All 9 specific reels are already published.', 'info');
      }
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Could not import reels right now.';
      showToast(msg, 'error');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleAddSingle = async (e: FormEvent) => {
    e.preventDefault();
    if (singleBusy || !isSupabaseConfigured) return;
    const parsed = parseSocialEmbed(singleUrl);
    if (!parsed) {
      showToast('Paste a specific Instagram post/reel link (/p/ or /reel/) or TikTok /video/ link.', 'error');
      return;
    }
    setSingleBusy(true);
    try {
      const userId = await ensureFreshSessionUserId(false);
      const cleanUrl = parsed.sourceUrl.replace(/\/+$/, '');
      const { data: dupRows } = await supabase
        .from('posts')
        .select('id')
        .or(`media_url.eq.${cleanUrl},media_url.eq.${cleanUrl}/`)
        .limit(1);
      if (dupRows && dupRows.length > 0) {
        showToast('That reel link is already published.', 'info');
        return;
      }
      const { error: insertErr } = await supabase.from('posts').insert({
        user_id: userId,
        media_url: parsed.sourceUrl,
        caption: formatEmbedCaption(singleTitle, parsed),
        is_reel: true,
      });
      if (insertErr) throw insertErr;
      setSingleUrl('');
      setSingleTitle('');
      showToast(`Published ${parsed.label} reel embed!`, 'success');
      onImported?.();
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Could not publish embedded reel.';
      showToast(msg, 'error');
    } finally {
      setSingleBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#7C3AED]/25 bg-white dark:bg-[#15151F] p-3.5 space-y-2.5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white">
            <Film size={15} />
          </span>
          <div className="min-w-0">
            <p className="font-display text-xs font-bold text-[#111118] dark:text-[#F5F5FA]">
              Publish Social Reels (Official Embeds)
            </p>
            <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0]">
              9 ready Instagram &amp; TikTok video links · no re-uploading needed
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp size={16} className="shrink-0 text-[#76768C]" />
        ) : (
          <ChevronDown size={16} className="shrink-0 text-[#76768C]" />
        )}
      </button>

      {expanded && (
        <div className="space-y-3 pt-1 border-t border-black/6 dark:border-white/8">
          <p className="text-[11px] leading-snug text-[#525266] dark:text-[#B4B4C7]">
            Videos play via Instagram &amp; TikTok&apos;s official embedded players with credit links
            preserved (no copyrighted files are downloaded or copied to R2).
          </p>

          <button
            type="button"
            disabled={batchBusy}
            onClick={() => void handleImportBatch()}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient px-4 text-xs font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {batchBusy ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Sparkles size={15} />
            )}
            <span>{batchBusy ? 'Publishing…' : 'Publish 9 Specific Reels'}</span>
          </button>

          {batchSummary && (
            <div className="flex items-center gap-1.5 rounded-xl bg-emerald-500/12 px-3 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 size={14} className="shrink-0" />
              <span>
                Added {batchSummary.added}, skipped {batchSummary.skipped} existing.
              </span>
            </div>
          )}

          <ul className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
            {CURATED_SOCIAL_REELS.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F6FA] dark:bg-[#0B0B12] px-2.5 py-1.5 text-[11px]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[#111118] dark:text-[#F5F5FA]">
                    {item.title}
                  </p>
                  <p className="text-[10px] text-[#76768C] dark:text-[#9898B0]">
                    {item.platform === 'instagram' ? 'Instagram' : 'TikTok'}
                    {item.durationNote ? ` · ${item.durationNote}` : ''}
                  </p>
                </div>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${item.title}`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-black/10 dark:border-white/12 text-[#76768C] hover:text-[#111118] dark:hover:text-white"
                >
                  <ExternalLink size={11} />
                </a>
              </li>
            ))}
          </ul>

          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5 text-[10.5px] text-amber-800 dark:text-amber-200 space-y-1">
            <p className="font-bold flex items-center gap-1">
              <AlertTriangle size={12} className="shrink-0 text-amber-500" />
              <span>Skipped 5 links (no specific video ID):</span>
            </p>
            <ul className="list-disc list-inside space-y-0.5 opacity-90">
              {SKIPPED_GENERIC_SOCIAL_ITEMS.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>

          <form onSubmit={handleAddSingle} className="space-y-2 pt-1 border-t border-black/6 dark:border-white/8">
            <p className="text-[11px] font-bold text-[#111118] dark:text-[#F5F5FA]">
              Add another Instagram / TikTok video link
            </p>
            <input
              type="url"
              value={singleUrl}
              onChange={(e) => setSingleUrl(e.target.value)}
              placeholder="https://www.instagram.com/reel/... or tiktok.com/@user/video/..."
              className="w-full min-h-[38px] rounded-xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3 text-xs text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={singleTitle}
                onChange={(e) => setSingleTitle(e.target.value)}
                placeholder="Caption / title (optional)"
                className="min-w-0 flex-1 min-h-[38px] rounded-xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3 text-xs text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none"
              />
              <button
                type="submit"
                disabled={singleBusy || !singleUrl.trim()}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-[#7C3AED] px-3 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                {singleBusy ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                <span>Add</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
