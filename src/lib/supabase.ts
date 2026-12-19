import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Paste your Supabase Project URL and publishable key below (never use sb_secret or service_role keys).
// Cloudflare/local VITE_ env variables automatically override these values if provided.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://ifzhzahchbssmqzkkclp.supabase.co';
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_42p6GjkF2uiDWcRHtU2a2A_MGj_qTrM';

const trimmedUrl = String(url ?? '').trim();
const trimmedKey = String(key ?? '').trim();

const isSecretKey =
  /^sb_secret/i.test(trimmedKey) || /service_role/i.test(trimmedKey);

export const isSupabaseConfigured =
  trimmedUrl.length > 0 &&
  trimmedKey.length > 0 &&
  !trimmedUrl.toUpperCase().includes('PASTE') &&
  !trimmedKey.toUpperCase().includes('PASTE') &&
  !isSecretKey &&
  /^https?:\/\//i.test(trimmedUrl);

// Syntactically valid placeholders prevent startup crashes until real credentials are pasted.
const safeUrl = isSupabaseConfigured ? trimmedUrl : 'https://placeholder-project.supabase.co';
const safeKey = isSupabaseConfigured ? trimmedKey : 'placeholder-publishable-key';

export const supabase: SupabaseClient = createClient(safeUrl, safeKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
