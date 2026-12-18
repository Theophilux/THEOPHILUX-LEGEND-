import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useIsAdmin } from '../../hooks/useIsAdmin';
import { useMediaStatus } from '../../hooks/useMediaStatus';
import { useToast } from '../../hooks/useToast';
import {
  sweepUnfinishedUploads,
  testR2Connection,
  type R2ConnectionTestResult,
} from '../../lib/mediaUpload';
import { supabase } from '../../lib/supabase';

interface RecentPostStorageRow {
  id: string;
  media_url: string;
  is_reel: boolean;
  created_at: string;
  storage: 'R2' | 'Supabase' | 'Other' | 'None';
  host: string;
}

function classifyMediaStorage(url: string): { storage: RecentPostStorageRow['storage']; host: string } {
  const trimmed = url.trim();
  if (!trimmed) return { storage: 'None', host: 'No media' };
  try {
    const parsed = new URL(trimmed);
    const host = parsed.host.toLowerCase();
    if (host.includes('.supabase.co') || host.includes('supabase.in')) {
      return { storage: 'Supabase', host: parsed.host };
    }
    if (host.includes('.r2.dev') || host.includes('.workers.dev') || host.includes('r2.cloudflarestorage.com')) {
      return { storage: 'R2', host: parsed.host };
    }
    return { storage: 'Other', host: parsed.host };
  } catch {
    return { storage: 'Other', host: trimmed.slice(0, 32) };
  }
}

function formatShortTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const diffMin = Math.floor((Date.now() - t) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

interface StorageCardProps {
  compactHeading?: boolean;
}

const R2_FUNCTION_ASSET = '/assets/aistudio/r2_media_edge_function.ts';

const R2_CORS_SNIPPET = JSON.stringify(
  [
    {
      AllowedOrigins: [
        'https://ais-dev-ykx2fkpn3ijour7csm3x4f-263595499385.europe-west2.run.app',
        'https://ais-pre-ykx2fkpn3ijour7csm3x4f-263595499385.europe-west2.run.app',
      ],
      AllowedMethods: ['PUT', 'GET', 'HEAD'],
      AllowedHeaders: ['Content-Type'],
      ExposeHeaders: ['ETag'],
      MaxAgeSeconds: 3600,
    },
  ],
  null,
  2
);

const R2_WORKER_SNIPPET = `export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, If-None-Match, If-Match',
      'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, ETag',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405, headers: cors });
    }
    const url = new URL(request.url);
    const key = decodeURIComponent(url.pathname.slice(1));
    if (!key) return new Response('Not found', { status: 404, headers: cors });

    // Make sure binding name (MEDIA_BUCKET) points to the EXACT SAME bucket as R2_BUCKET in Supabase
    const bucket = env.MEDIA_BUCKET || env.BUCKET || env.R2_BUCKET || env.THEOPHILUX_MEDIA;
    if (!bucket) return new Response('Bucket binding missing', { status: 500, headers: cors });

    const range = request.headers.get('range');
    const obj = await bucket.get(key, range ? { range: request.headers } : undefined);
    if (!obj) return new Response('Not found', { status: 404, headers: cors });

    const headers = new Headers(cors);
    obj.writeHttpMetadata(headers);
    headers.set('etag', obj.httpEtag);
    headers.set('accept-ranges', 'bytes');
    headers.set('cache-control', 'public, max-age=31536000, immutable');

    let status = 200;
    if (obj.range && 'offset' in obj.range) {
      const start = obj.range.offset ?? 0;
      const length = obj.range.length ?? obj.size - start;
      headers.set('content-range', \`bytes \${start}-\${start + length - 1}/\${obj.size}\`);
      headers.set('content-length', String(length));
      status = 206;
    } else {
      headers.set('content-length', String(obj.size));
    }

    return new Response(request.method === 'HEAD' ? null : obj.body, { status, headers });
  },
};`;

export function StorageCard({ compactHeading = false }: StorageCardProps) {
  const { isAdmin, checking } = useIsAdmin();
  const { status: mediaStatus, backend, limits, diagnostic, loading, refreshStatus } = useMediaStatus();
  const { showToast } = useToast();

  const [sweeping, setSweeping] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [fnBusy, setFnBusy] = useState<'copy' | 'download' | null>(null);
  const [testResult, setTestResult] = useState<R2ConnectionTestResult | null>(null);
  const [showSetupHelp, setShowSetupHelp] = useState(false);
  const [lastSwept, setLastSwept] = useState<number | null>(null);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [recentPosts, setRecentPosts] = useState<RecentPostStorageRow[] | null>(null);
  const [postCheckStatus, setPostCheckStatus] = useState<Record<string, string>>({});

  if (checking || !isAdmin) {
    return null;
  }

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refreshStatus();
    } catch {
      showToast('Could not refresh storage status right now.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleTestR2 = async () => {
    if (testing) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testR2Connection();
      setTestResult(res);
      if (res.ok) {
        showToast('Cloudflare R2 connected & tested successfully!', 'success');
      } else {
        setShowSetupHelp(true);
        showToast('R2 connection check found an issue — see details below.', 'error');
      }
    } catch {
      showToast('Could not run R2 connection test.', 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleSweep = async () => {
    if (sweeping) return;
    setSweeping(true);
    try {
      const { swept } = await sweepUnfinishedUploads();
      setLastSwept(swept);
      showToast(
        swept === 0
          ? 'No unfinished uploads to remove.'
          : `Removed ${swept} unfinished ${swept === 1 ? 'upload' : 'uploads'}.`,
        'success'
      );
    } catch {
      showToast('Could not clean up unfinished uploads right now.', 'error');
    } finally {
      setSweeping(false);
    }
  };

  const handleCopyFunction = async () => {
    if (fnBusy) return;
    setFnBusy('copy');
    try {
      const res = await fetch(R2_FUNCTION_ASSET);
      if (!res.ok) throw new Error('missing');
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      showToast('r2-media function copied! Paste in Supabase → Edge Functions → r2-media.', 'success');
    } catch {
      showToast('Could not copy function code — use Download instead.', 'error');
    } finally {
      setFnBusy(null);
    }
  };

  const handleDownloadFunction = async () => {
    if (fnBusy) return;
    setFnBusy('download');
    try {
      const res = await fetch(R2_FUNCTION_ASSET);
      if (!res.ok) throw new Error('missing');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'index.ts';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Downloaded r2-media/index.ts', 'success');
    } catch {
      showToast('Could not download function file.', 'error');
    } finally {
      setFnBusy(null);
    }
  };

  const handleCopyCors = async () => {
    try {
      await navigator.clipboard.writeText(R2_CORS_SNIPPET);
      showToast('R2 CORS JSON copied!', 'success');
    } catch {
      showToast('Could not copy CORS JSON.', 'error');
    }
  };

  const handleCopyWorker = async () => {
    try {
      await navigator.clipboard.writeText(R2_WORKER_SNIPPET);
      showToast('Cloudflare Worker code copied!', 'success');
    } catch {
      showToast('Could not copy Worker code.', 'error');
    }
  };

  const handleCopyErrorReport = async () => {
    const lines = [
      `Backend: ${backend}`,
      diagnostic
        ? `Diagnostic: [${diagnostic.step}${diagnostic.statusCode ? ` · ${diagnostic.statusCode}` : ''}] ${diagnostic.code} — ${diagnostic.message}`
        : 'Diagnostic: none',
      ...(testResult
        ? testResult.steps.map((s) => `- ${s.label}: ${s.status.toUpperCase()} (${s.detail})`)
        : []),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Error report copied! Paste it in chat to get exact fix.', 'success');
    } catch {
      showToast('Could not copy error report.', 'error');
    }
  };

  const handleCheckRecentPosts = async () => {
    if (loadingPosts) return;
    setLoadingPosts(true);
    setPostCheckStatus({});
    try {
      const { data, error } = await supabase
        .from('posts')
        .select('id, media_url, is_reel, created_at')
        .order('created_at', { ascending: false })
        .limit(5);
      if (error) throw error;
      const rows: RecentPostStorageRow[] = (data ?? []).map((row) => {
        const url = String(row.media_url ?? '');
        const info = classifyMediaStorage(url);
        return {
          id: String(row.id),
          media_url: url,
          is_reel: Boolean(row.is_reel),
          created_at: String(row.created_at ?? ''),
          storage: info.storage,
          host: info.host,
        };
      });
      setRecentPosts(rows);
    } catch {
      showToast('Could not load recent posts right now.', 'error');
    } finally {
      setLoadingPosts(false);
    }
  };

  const handleCheckPostUrl = async (post: RecentPostStorageRow) => {
    if (!post.media_url) return;
    setPostCheckStatus((prev) => ({ ...prev, [post.id]: '…' }));
    try {
      const res = await fetch(post.media_url, { method: 'HEAD', cache: 'no-store' });
      setPostCheckStatus((prev) => ({
        ...prev,
        [post.id]: res.ok ? `${res.status} OK` : `${res.status}`,
      }));
    } catch {
      setPostCheckStatus((prev) => ({ ...prev, [post.id]: 'ERR' }));
    }
  };

  const handleCopyPostUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Media URL copied!', 'success');
    } catch {
      showToast('Could not copy URL.', 'error');
    }
  };

  const backendLabel = backend === 'r2' ? 'R2' : 'Supabase';

  return (
    <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED]/12 text-[#7C3AED] dark:text-[#A78BFA]">
            <HardDrive size={18} />
          </span>
          <div>
            <h3 className={compactHeading ? 'font-display text-sm font-bold' : 'font-display text-base font-bold'}>
              Storage
            </h3>
            <p className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
              Photos {limits.imageMB}MB · Videos {limits.videoMB}MB · Voice {limits.audioMB}MB
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
              backend === 'r2'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
            }`}
          >
            <Sparkles size={11} />
            <span>{loading ? 'Checking…' : `Backend: ${backendLabel}`}</span>
          </span>
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={handleRefresh}
            aria-label="Refresh storage status"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-black/10 dark:border-white/12 text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Show which public URL secret the deployed r2-media Edge Function is actively using */}
      {backend === 'r2' && mediaStatus.publicUrlHost && (
        <div
          className={`rounded-2xl border px-3 py-2 text-[11px] leading-snug ${
            mediaStatus.publicUrlMismatch
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              : 'border-black/6 dark:border-white/8 bg-[#F6F6FA] dark:bg-[#0B0B12] text-[#525266] dark:text-[#B4B4C7]'
          }`}
        >
          <p className="truncate">
            Active public URL:{' '}
            <code className="font-mono font-semibold text-[#111118] dark:text-white">
              {mediaStatus.publicUrlHost}
            </code>
            {mediaStatus.publicUrlSource && (
              <span className="opacity-80"> (from {mediaStatus.publicUrlSource})</span>
            )}
          </p>
          {mediaStatus.publicUrlMismatch && (
            <p className="mt-1 font-medium">
              Both <code className="font-mono">R2_PUBLIC_BASE_URL</code> and{' '}
              <code className="font-mono">R2_PUBLIC_URL</code> are set to different values in
              Supabase Secrets. Delete the old one or make both match, then redeploy{' '}
              <code className="font-mono">r2-media</code>.
            </p>
          )}
        </div>
      )}

      {/* Diagnostic alert when R2 isn't active or last upload fell back to Supabase */}
      {diagnostic && !diagnostic.ok && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11.5px] leading-snug text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-500" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-bold">
              Using Supabase fallback ({diagnostic.step}
              {diagnostic.statusCode ? ` · ${diagnostic.statusCode}` : ''})
            </p>
            <p className="break-words opacity-90">{diagnostic.message}</p>
            {diagnostic.step === 'confirm' && Number(diagnostic.statusCode) >= 400 && (
              <p className="text-[10.5px] opacity-90">
                Because that public URL returned HTTP {diagnostic.statusCode}, the app auto-deleted the unreachable R2 copy and saved the post to Supabase instead (so R2 stays empty while posts still show).
              </p>
            )}
            <button
              type="button"
              onClick={handleCopyErrorReport}
              className="inline-flex items-center gap-1 text-[10.5px] font-bold underline hover:opacity-80 cursor-pointer"
            >
              <Copy size={11} />
              <span>Copy error report</span>
            </button>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          disabled={testing}
          onClick={handleTestR2}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-gradient px-4 text-xs font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50"
        >
          {testing ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <Activity size={15} />
          )}
          <span>{testing ? 'Testing R2…' : 'Test R2 Connection'}</span>
        </button>

        <button
          type="button"
          disabled={sweeping}
          onClick={handleSweep}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-black/12 dark:border-white/15 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-xs font-bold text-[#111118] dark:text-[#F5F5FA] hover:border-[#EC4899]/50 transition-colors cursor-pointer disabled:opacity-50"
        >
          {sweeping ? (
            <Loader2 size={15} className="animate-spin text-[#EC4899]" />
          ) : (
            <Trash2 size={15} className="text-[#EC4899]" />
          )}
          <span>{sweeping ? 'Cleaning…' : 'Clean up unfinished uploads'}</span>
        </button>
      </div>

      <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0] leading-snug">
        Note: <strong>Test R2 Connection</strong> auto-deletes its tiny 1×1 test image after verifying, so test files won&apos;t remain in your bucket.
      </p>

      {/* Admin check: verify where the latest 5 posts actually landed */}
      <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#76768C] dark:text-[#9898B0]">
              Recent Post Storage
            </p>
            <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0]">
              See whether the last 5 posts were saved to R2 or Supabase.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingPosts}
            onClick={handleCheckRecentPosts}
            className="shrink-0 inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#15151F] px-3 text-[11px] font-bold text-[#111118] dark:text-[#F5F5FA] hover:border-[#7C3AED]/50 cursor-pointer disabled:opacity-50"
          >
            {loadingPosts ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <RefreshCw size={12} />
            )}
            <span>{recentPosts ? 'Refresh' : 'Check recent posts'}</span>
          </button>
        </div>

        {recentPosts && (
          recentPosts.length === 0 ? (
            <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">No posts found yet.</p>
          ) : (
            <ul className="space-y-1.5 pt-1">
              {recentPosts.map((post) => {
                const statusLabel = postCheckStatus[post.id];
                const badgeClass =
                  post.storage === 'R2'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    : post.storage === 'Supabase'
                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                      : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300';
                const statusClass = statusLabel?.endsWith('OK')
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : statusLabel && statusLabel !== '…'
                    ? 'text-rose-500'
                    : 'text-[#76768C] dark:text-[#9898B0]';
                return (
                  <li
                    key={post.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] px-2.5 py-2 text-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${badgeClass}`}>
                          {post.storage}
                        </span>
                        <span className="font-semibold text-[#111118] dark:text-[#F5F5FA]">
                          {post.is_reel ? 'Reel' : 'Post'}
                        </span>
                        <span className="text-[10px] text-[#76768C] dark:text-[#9898B0]">
                          {formatShortTime(post.created_at)}
                        </span>
                      </div>
                      <p className="truncate font-mono text-[10px] text-[#525266] dark:text-[#9898B0] mt-0.5">
                        {post.host}
                      </p>
                    </div>
                    {post.media_url && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCheckPostUrl(post)}
                          className={`rounded-lg border border-black/10 dark:border-white/12 px-2 py-1 text-[10px] font-bold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer ${statusClass}`}
                        >
                          {statusLabel ?? 'Test'}
                        </button>
                        <button
                          type="button"
                          aria-label="Copy media URL"
                          onClick={() => handleCopyPostUrl(post.media_url)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg border border-black/10 dark:border-white/12 text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <Copy size={11} />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )
        )}
      </div>

      {/* Step-by-step live R2 test output */}
      {testResult && (
        <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#76768C] dark:text-[#9898B0]">
              R2 Diagnostic Result
            </span>
            <div className="flex items-center gap-2">
              <span
                className={`text-[11px] font-bold ${
                  testResult.ok ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {testResult.ok ? 'All checks passed' : 'Connection blocked'}
              </span>
              {!testResult.ok && (
                <button
                  type="button"
                  onClick={handleCopyErrorReport}
                  className="inline-flex items-center gap-1 rounded-full border border-black/12 dark:border-white/15 bg-white dark:bg-[#15151F] px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                >
                  <Copy size={10} />
                  <span>Copy</span>
                </button>
              )}
            </div>
          </div>

          <ul className="space-y-1.5">
            {testResult.steps.map((step) => (
              <li key={step.key} className="flex items-start gap-2 text-[11.5px]">
                {step.status === 'ok' ? (
                  <CheckCircle2 size={14} className="shrink-0 mt-0.5 text-emerald-500" />
                ) : step.status === 'fail' ? (
                  <XCircle size={14} className="shrink-0 mt-0.5 text-rose-500" />
                ) : (
                  <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-500" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-[#111118] dark:text-[#F5F5FA]">
                    {step.label}
                  </p>
                  <p className="text-[#525266] dark:text-[#9898B0] break-all">{step.detail}</p>
                  {step.hint && (
                    <p className="mt-0.5 text-amber-700 dark:text-amber-300 font-medium">
                      Fix: {step.hint}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Collapsible R2 Edge Function Deploy, Secrets & CORS Checklist */}
      <button
        type="button"
        onClick={() => setShowSetupHelp((v) => !v)}
        className="flex w-full items-center justify-between text-[11px] font-bold text-[#76768C] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white cursor-pointer pt-1"
      >
        <span>Setup R2 Edge Function, Secrets &amp; CORS</span>
        {showSetupHelp ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {showSetupHelp && (
        <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 space-y-3 text-[11px] text-[#525266] dark:text-[#B4B4C7]">
          <div className="space-y-1.5">
            <p className="font-bold text-[#111118] dark:text-white">
              1. Deploy the <code className="font-mono">r2-media</code> Edge Function in Supabase
            </p>
            <p>
              Go to <strong>Supabase Dashboard → Edge Functions → Deploy a new function</strong>,
              name it <code className="font-mono">r2-media</code>, and paste this code (zero
              external imports):
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={fnBusy !== null}
                onClick={handleCopyFunction}
                className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 text-[11px] font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                <Copy size={12} />
                <span>{fnBusy === 'copy' ? 'Copying…' : 'Copy r2-media Code'}</span>
              </button>
              <button
                type="button"
                disabled={fnBusy !== null}
                onClick={handleDownloadFunction}
                className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#15151F] px-3 text-[11px] font-bold text-[#111118] dark:text-white cursor-pointer disabled:opacity-50"
              >
                <Download size={12} />
                <span>{fnBusy === 'download' ? 'Downloading…' : 'Download index.ts'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <p className="font-bold text-[#111118] dark:text-white">
              2. Add these 5 Secrets in Supabase → Edge Functions → Secrets
            </p>
            <ul className="list-disc list-inside space-y-0.5 font-mono text-[10.5px]">
              <li>R2_ACCOUNT_ID</li>
              <li>R2_ACCESS_KEY_ID</li>
              <li>R2_SECRET_ACCESS_KEY</li>
              <li>R2_BUCKET</li>
              <li>R2_PUBLIC_BASE_URL (or R2_PUBLIC_URL)</li>
            </ul>
            <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
              Important: Set <code className="font-mono">R2_PUBLIC_BASE_URL</code> to your{' '}
              <code className="font-mono">https://pub-xxxx.r2.dev</code> Public Development URL
              (do NOT use <code className="font-mono">r2.cloudflarestorage.com</code> and do NOT add
              the bucket name at the end). If you have <strong>both</strong>{' '}
              <code className="font-mono">R2_PUBLIC_BASE_URL</code> and{' '}
              <code className="font-mono">R2_PUBLIC_URL</code>, make sure the old one is updated or
              deleted, then redeploy <code className="font-mono">r2-media</code>.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="font-bold text-[#111118] dark:text-white">
              3. Paste CORS Policy in Cloudflare → R2 → Bucket → Settings
            </p>
            <pre className="overflow-x-auto rounded-xl bg-black/85 p-2.5 text-[10px] font-mono text-emerald-300">
              {R2_CORS_SNIPPET}
            </pre>
            <button
              type="button"
              onClick={handleCopyCors}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#15151F] px-3 text-[11px] font-bold text-[#111118] dark:text-white hover:border-[#EC4899]/40 cursor-pointer"
            >
              <Copy size={12} />
              <span>Copy CORS JSON</span>
            </button>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-black/8 dark:border-white/8">
            <p className="font-bold text-[#111118] dark:text-white">
              4. If using a Cloudflare Worker (<code className="font-mono">workers.dev</code>) and seeing 404
            </p>
            <p className="text-[10.5px]">
              Check that your Worker&apos;s <strong>R2 Bucket Binding</strong> points to the{' '}
              <strong>exact same bucket</strong> as <code className="font-mono">R2_BUCKET</code>{' '}
              in Supabase Secrets, and that it strips the leading slash (
              <code className="font-mono">url.pathname.slice(1)</code>).
            </p>
            <button
              type="button"
              onClick={handleCopyWorker}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/10 px-3 text-[11px] font-bold text-[#7C3AED] dark:text-[#A78BFA] hover:bg-[#7C3AED]/15 cursor-pointer"
            >
              <Copy size={12} />
              <span>Copy Worker Code (with Range)</span>
            </button>
          </div>
        </div>
      )}

      {lastSwept !== null && (
        <p className="text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
          {lastSwept === 0
            ? 'All clean — 0 unfinished uploads removed.'
            : `Cleaned up ${lastSwept} unfinished ${lastSwept === 1 ? 'upload' : 'uploads'}.`}
        </p>
      )}
    </div>
  );
}


