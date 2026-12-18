import { isSupabaseConfigured, supabase } from './supabase';

const NON_R2_HOST_MARKERS = [
  '/storage/v1/object/',
  '.supabase.co/storage/',
  '.supabase.in/storage/',
  'randomuser.me',
  'unsplash.com',
  'pexels.com',
  'pixabay.com',
  'dicebear.com',
  'soundstripe',
  'coverr.co',
  'mixkit.co',
  'instagram.com',
  'tiktok.com',
];

export function isR2MediaUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  if (NON_R2_HOST_MARKERS.some((marker) => lower.includes(marker))) {
    return false;
  }
  return true;
}

/**
 * Best-effort cleanup of R2 media files after a DB row (post or chat message) has been deleted.
 * Never throws or blocks UI flow. Skips URLs that are not R2 URLs.
 */
export async function deleteMedia(urls: Array<string | null | undefined>): Promise<{ deleted: number }> {
  if (!isSupabaseConfigured || !Array.isArray(urls) || urls.length === 0) {
    return { deleted: 0 };
  }

  const r2Urls = Array.from(new Set(urls.filter(isR2MediaUrl)));
  if (r2Urls.length === 0) {
    return { deleted: 0 };
  }

  try {
    const { data, error } = await supabase.functions.invoke('r2-media', {
      body: { action: 'delete', urls: r2Urls },
    });
    if (error) {
      return { deleted: 0 };
    }
    const parsed =
      typeof data === 'string'
        ? (JSON.parse(data) as { deleted?: number })
        : (data as { deleted?: number } | null);
    return { deleted: Math.max(0, Number(parsed?.deleted ?? 0)) };
  } catch {
    return { deleted: 0 };
  }
}
