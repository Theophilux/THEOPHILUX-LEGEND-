import { RefreshCw, ScrollText } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { formatTimeAgo } from '../../lib/timeUtils';
import type { AdminLogEntry } from '../../lib/types';

export function AdminLog() {
  const { showToast } = useToast();
  const [entries, setEntries] = useState<AdminLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLog = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_log_list', { lim: 60 });
      if (error) throw error;
      const rows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;
      setEntries(
        rows.map((r) => ({
          id: String(r.id ?? `${r.created_at}-${Math.random()}`),
          admin_id: String(r.admin_id ?? ''),
          admin_username: r.admin_username ? String(r.admin_username) : null,
          action: String(r.action ?? 'action'),
          target_id: r.target_id ? String(r.target_id) : null,
          target_username: r.target_username ? String(r.target_username) : null,
          note: r.note ? String(r.note) : null,
          created_at: String(r.created_at ?? new Date().toISOString()),
        }))
      );
    } catch {
      showToast('Could not load moderation log.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadLog();
  }, [loadLog]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
          Recent moderation actions
        </p>
        <button
          type="button"
          onClick={() => void loadLog()}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 text-xs font-bold cursor-pointer"
        >
          <RefreshCw size={12} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-10 text-center space-y-2">
          <ScrollText size={24} className="mx-auto text-[#7C3AED]" />
          <p className="font-display text-sm font-bold">No moderation actions yet</p>
        </div>
      ) : (
        <div className="divide-y divide-black/6 dark:divide-white/8 overflow-hidden rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]">
          {entries.map((item) => (
            <div key={item.id} className="px-4 py-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#111118] dark:text-white">
                  {item.action}
                </span>
                <span className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                  {formatTimeAgo(item.created_at)}
                </span>
              </div>
              <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
                By @{item.admin_username || item.admin_id.slice(0, 6)}
                {item.target_username
                  ? ` → @${item.target_username}`
                  : item.target_id
                  ? ` → #${item.target_id.slice(0, 6)}`
                  : ''}
              </p>
              {item.note && (
                <p className="text-[11px] italic text-[#76768C] dark:text-[#9898B0]">
                  “{item.note}”
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
