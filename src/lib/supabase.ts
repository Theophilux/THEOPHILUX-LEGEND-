import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Paste your Supabase Project URL and anon public key below (or set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'PASTE_URL_HERE';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'PASTE_ANON_KEY_HERE';

export const isSupabaseConfigured =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_ANON_KEY) &&
  SUPABASE_URL !== 'PASTE_URL_HERE' &&
  SUPABASE_ANON_KEY !== 'PASTE_ANON_KEY_HERE' &&
  /^https?:\/\//i.test(SUPABASE_URL);

// Use a syntactically valid fallback URL when unconfigured so the app renders gracefully instead of throwing at startup.
const safeUrl = isSupabaseConfigured ? SUPABASE_URL : 'https://placeholder-project.supabase.co';
const safeKey = isSupabaseConfigured ? SUPABASE_ANON_KEY : 'placeholder-anon-key';

export const supabase: SupabaseClient = createClient(safeUrl, safeKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
