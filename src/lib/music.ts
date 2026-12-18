import { isSupabaseConfigured, supabase } from './supabase';

export type SoundstripeEnergy = 'very_low' | 'low' | 'medium' | 'high';
export type SoundstripeTagCategory = 'mood' | 'genre' | 'characteristic' | 'instrument';

export interface SoundstripeTag {
  id: string;
  name: string;
}

export interface SoundstripeTrack {
  id: string;
  title: string;
  artist: string;
  artistId?: string | null;
  artwork: string | null;
  durationSec: number;
  bpm: number | null;
  energy: SoundstripeEnergy | null;
  explicit: boolean;
  tags: {
    mood: SoundstripeTag[];
    genre: SoundstripeTag[];
    characteristic: SoundstripeTag[];
    instrument: SoundstripeTag[];
  };
  instrumental: boolean;
  previewUrl: string | null;
}

export interface SoundstripePlaylist {
  id: string;
  name: string;
  description: string | null;
  image: string | null;
  durationSec: number;
}

export interface MusicStatusAttribution {
  showCredit: boolean;
  creditText: string;
}

export interface MusicStatus {
  enabled: boolean;
  environment: 'trial' | 'production';
  termsVersion: string;
  termsAccepted: boolean;
  attribution: MusicStatusAttribution;
}

export interface MusicSearchFilters {
  mood?: string[];
  genre?: string[];
  characteristic?: string[];
  instrument?: string[];
  energy?: SoundstripeEnergy | '';
  instrumental?: boolean;
  vocals?: boolean;
  bpmMin?: number;
  bpmMax?: number;
  durationMin?: number;
  durationMax?: number;
}

export interface ContentMusicAttachment {
  contentId: string;
  song_id: string;
  title: string;
  artist_name: string;
  duration_sec: number;
  explicit: boolean;
  unavailable: boolean;
  blocked: boolean;
  start_sec: number;
  clip_sec: number;
  music_volume: number;
  original_volume: number;
  artwork?: string | null;
}

export interface MusicSelectionDraft {
  track: SoundstripeTrack;
  start_sec: number;
  clip_sec: number;
  music_volume: number;
  original_volume: number;
}

export type MusicErrorCode =
  | 'music_disabled'
  | 'slow_down'
  | 'busy'
  | 'unavailable'
  | 'provider_unavailable'
  | 'setup_incomplete'
  | 'not_configured'
  | 'server_error'
  | 'bad_request'
  | 'unauthorized'
  | 'unknown';

export class MusicApiError extends Error {
  code: MusicErrorCode;

  constructor(code: MusicErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const DISABLED_STATUS: MusicStatus = {
  enabled: false,
  environment: 'production',
  termsVersion: '1',
  termsAccepted: false,
  attribution: { showCredit: false, creditText: '' },
};

let cachedStatus: MusicStatus | null = null;
let statusInFlight: Promise<MusicStatus> | null = null;
const statusListeners = new Set<(status: MusicStatus) => void>();

export function subscribeMusicStatus(listener: (status: MusicStatus) => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

function publishStatus(next: MusicStatus) {
  cachedStatus = next;
  statusListeners.forEach((fn) => fn(next));
}

export function getCachedMusicStatus(): MusicStatus | null {
  return cachedStatus;
}

export function clearMusicSessionCache() {
  cachedStatus = null;
  statusInFlight = null;
  previewCache.clear();
}

// 30-minute in-memory preview URL cache (never persisted to browser storage)
const PREVIEW_TTL_MS = 30 * 60 * 1000;
const previewCache = new Map<string, { track: SoundstripeTrack; expiresAt: number }>();

function cacheTracks(tracks: SoundstripeTrack[]) {
  const expiresAt = Date.now() + PREVIEW_TTL_MS;
  for (const t of tracks) {
    if (t?.id) {
      previewCache.set(t.id, { track: t, expiresAt });
    }
  }
}

export function getCachedTrack(songId: string): SoundstripeTrack | null {
  const entry = previewCache.get(songId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    previewCache.delete(songId);
    return null;
  }
  return entry.track;
}

export function invalidateCachedTrack(songId: string) {
  previewCache.delete(songId);
}

export function mapMusicErrorMessage(code: MusicErrorCode): string {
  switch (code) {
    case 'music_disabled':
      return 'Music is currently unavailable.';
    case 'slow_down':
    case 'busy':
      return 'Too many searches, try again in a moment';
    case 'unavailable':
      return 'That song is no longer available.';
    case 'provider_unavailable':
    case 'setup_incomplete':
    case 'not_configured':
    case 'server_error':
      return 'Music is taking a break, try again later';
    case 'unauthorized':
      return 'Please sign in to browse music.';
    case 'bad_request':
      return 'Try adjusting your search or filters.';
    default:
      return 'Music is taking a break, try again later';
  }
}

async function extractInvokeErrorCode(err: unknown): Promise<MusicErrorCode> {
  if (!err || typeof err !== 'object') return 'unknown';
  const ctx = (err as { context?: Response }).context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const payload = (await ctx.json()) as { error?: string };
      const code = String(payload?.error || '').trim() as MusicErrorCode;
      if (code) return code;
    } catch {
      // ignore parse failures
    }
  }
  const msg = 'message' in err ? String((err as { message: unknown }).message).toLowerCase() : '';
  if (msg.includes('music_disabled')) return 'music_disabled';
  if (msg.includes('429') || msg.includes('slow_down')) return 'slow_down';
  if (msg.includes('unavailable')) return 'unavailable';
  return 'unknown';
}

export async function invokeSoundstripe<T>(body: Record<string, unknown>): Promise<T> {
  if (!isSupabaseConfigured) {
    throw new MusicApiError('music_disabled', mapMusicErrorMessage('music_disabled'));
  }

  const { data, error } = await supabase.functions.invoke('soundstripe', { body });
  if (error) {
    const code = await extractInvokeErrorCode(error);
    if (code === 'music_disabled') {
      publishStatus(DISABLED_STATUS);
    }
    throw new MusicApiError(code, mapMusicErrorMessage(code));
  }

  let parsed: unknown = data;
  if (typeof data === 'string') {
    try {
      parsed = JSON.parse(data);
    } catch {
      parsed = data;
    }
  }

  if (parsed && typeof parsed === 'object' && 'error' in parsed && (parsed as { error?: string }).error) {
    const code = String((parsed as { error: unknown }).error) as MusicErrorCode;
    if (code === 'music_disabled') {
      publishStatus(DISABLED_STATUS);
    }
    throw new MusicApiError(code, mapMusicErrorMessage(code));
  }

  return parsed as T;
}

export async function getMusicStatus(force = false): Promise<MusicStatus> {
  if (!isSupabaseConfigured) {
    publishStatus(DISABLED_STATUS);
    return DISABLED_STATUS;
  }

  if (!force && cachedStatus) {
    return cachedStatus;
  }
  if (!force && statusInFlight) {
    return statusInFlight;
  }

  statusInFlight = (async () => {
    try {
      const res = await invokeSoundstripe<MusicStatus>({ action: 'status' });
      const normalized: MusicStatus = {
        enabled: Boolean(res?.enabled),
        environment: res?.environment === 'trial' ? 'trial' : 'production',
        termsVersion: String(res?.termsVersion ?? '1'),
        termsAccepted: Boolean(res?.termsAccepted),
        attribution: {
          showCredit: Boolean(res?.attribution?.showCredit),
          creditText: String(res?.attribution?.creditText ?? ''),
        },
      };
      publishStatus(normalized);
      return normalized;
    } catch {
      publishStatus(DISABLED_STATUS);
      return DISABLED_STATUS;
    } finally {
      statusInFlight = null;
    }
  })();

  return statusInFlight;
}

export async function acceptMusicTermsRpc(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const { error } = await supabase.rpc('accept_music_terms');
  if (error) throw error;
  const prev = cachedStatus ?? { ...DISABLED_STATUS, enabled: true };
  publishStatus({ ...prev, termsAccepted: true });
  return true;
}

export async function fetchMusicTags(
  category: SoundstripeTagCategory,
  page = 1
): Promise<{ category: SoundstripeTagCategory; tags: SoundstripeTag[]; hasNext: boolean }> {
  const res = await invokeSoundstripe<{
    category: SoundstripeTagCategory;
    tags: SoundstripeTag[];
    hasNext: boolean;
  }>({
    action: 'tags',
    category,
    page,
  });
  return {
    category: res.category ?? category,
    tags: Array.isArray(res.tags) ? res.tags : [],
    hasNext: Boolean(res.hasNext),
  };
}

export async function fetchMusicPlaylists(
  page = 1
): Promise<{ playlists: SoundstripePlaylist[]; hasNext: boolean }> {
  const res = await invokeSoundstripe<{
    playlists: SoundstripePlaylist[];
    hasNext: boolean;
  }>({
    action: 'playlists',
    page,
  });
  return {
    playlists: Array.isArray(res.playlists) ? res.playlists : [],
    hasNext: Boolean(res.hasNext),
  };
}

export async function fetchPlaylistSongs(
  playlistId: string,
  page = 1
): Promise<{ tracks: SoundstripeTrack[]; hasNext: boolean }> {
  const res = await invokeSoundstripe<{
    tracks: SoundstripeTrack[];
    hasNext: boolean;
  }>({
    action: 'playlist_songs',
    playlistId,
    page,
  });
  const tracks = Array.isArray(res.tracks) ? res.tracks : [];
  cacheTracks(tracks);
  return { tracks, hasNext: Boolean(res.hasNext) };
}

export async function searchMusic(params: {
  q?: string;
  filters?: MusicSearchFilters;
  page?: number;
  pageSize?: number;
}): Promise<{
  tracks: SoundstripeTrack[];
  page: number;
  hasNext: boolean;
  total: number;
}> {
  const cleanFilters: Record<string, unknown> = {};
  const f = params.filters ?? {};
  if (f.mood && f.mood.length > 0) cleanFilters.mood = f.mood;
  if (f.genre && f.genre.length > 0) cleanFilters.genre = f.genre;
  if (f.characteristic && f.characteristic.length > 0) cleanFilters.characteristic = f.characteristic;
  if (f.instrument && f.instrument.length > 0) cleanFilters.instrument = f.instrument;
  if (f.energy) cleanFilters.energy = f.energy;
  if (typeof f.instrumental === 'boolean') cleanFilters.instrumental = f.instrumental;
  if (typeof f.vocals === 'boolean') cleanFilters.vocals = f.vocals;
  if (typeof f.bpmMin === 'number') cleanFilters.bpmMin = f.bpmMin;
  if (typeof f.bpmMax === 'number') cleanFilters.bpmMax = f.bpmMax;
  if (typeof f.durationMin === 'number') cleanFilters.durationMin = f.durationMin;
  if (typeof f.durationMax === 'number') cleanFilters.durationMax = f.durationMax;

  const res = await invokeSoundstripe<{
    tracks: SoundstripeTrack[];
    page: number;
    hasNext: boolean;
    total: number;
  }>({
    action: 'search',
    q: (params.q ?? '').slice(0, 200),
    filters: cleanFilters,
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 20,
  });

  const tracks = Array.isArray(res.tracks) ? res.tracks : [];
  cacheTracks(tracks);
  return {
    tracks,
    page: Number(res.page ?? params.page ?? 1),
    hasNext: Boolean(res.hasNext),
    total: Number(res.total ?? tracks.length),
  };
}

export async function resolveSongs(
  songIds: string[],
  forceRefresh = false
): Promise<{ tracksById: Record<string, SoundstripeTrack>; missingIds: string[] }> {
  const uniqueIds = Array.from(new Set(songIds.filter(Boolean)));
  const tracksById: Record<string, SoundstripeTrack> = {};
  const missingSet = new Set<string>();
  const toFetch: string[] = [];

  for (const id of uniqueIds) {
    if (!forceRefresh) {
      const cached = getCachedTrack(id);
      if (cached && cached.previewUrl) {
        tracksById[id] = cached;
        continue;
      }
    }
    toFetch.push(id);
  }

  for (let i = 0; i < toFetch.length; i += 10) {
    const chunk = toFetch.slice(i, i + 10);
    if (chunk.length === 0) continue;
    const res = await invokeSoundstripe<{
      tracks: SoundstripeTrack[];
      missing: string[];
    }>({
      action: 'songs',
      ids: chunk,
    });
    const tracks = Array.isArray(res.tracks) ? res.tracks : [];
    cacheTracks(tracks);
    for (const t of tracks) {
      if (t?.id) tracksById[t.id] = t;
    }
    for (const m of Array.isArray(res.missing) ? res.missing : []) {
      missingSet.add(String(m));
      invalidateCachedTrack(String(m));
    }
  }

  return { tracksById, missingIds: Array.from(missingSet) };
}

function normalizeContentMusicRow(
  row: Record<string, unknown>,
  idField: 'post_id' | 'story_id'
): ContentMusicAttachment | null {
  const rawTrack = row.music_tracks as
    | Record<string, unknown>
    | Array<Record<string, unknown>>
    | null
    | undefined;
  const track = Array.isArray(rawTrack) ? rawTrack[0] : rawTrack;
  const contentId = String(row[idField] ?? '');
  const songId = String(row.song_id ?? '');
  if (!contentId || !songId || !track) return null;

  const unavailable = Boolean(track.unavailable);
  const blocked = Boolean(track.blocked);
  if (unavailable || blocked) return null;

  return {
    contentId,
    song_id: songId,
    title: String(track.title ?? ''),
    artist_name: String(track.artist_name ?? ''),
    duration_sec: Math.max(1, Number(track.duration_sec ?? 30) || 30),
    explicit: Boolean(track.explicit),
    unavailable,
    blocked,
    start_sec: Math.max(0, Number(row.start_sec ?? 0) || 0),
    clip_sec: Math.max(1, Number(row.clip_sec ?? 30) || 30),
    music_volume: Math.min(1, Math.max(0, Number(row.music_volume ?? 1) || 0)),
    original_volume: Math.min(1, Math.max(0, Number(row.original_volume ?? 0.5) || 0)),
  };
}

export async function fetchPostMusicBatch(
  postIds: string[]
): Promise<Record<string, ContentMusicAttachment>> {
  if (!isSupabaseConfigured || postIds.length === 0) return {};
  const validIds = Array.from(
    new Set(postIds.filter((id) => id && !id.startsWith('seed-') && !id.startsWith('local-') && !id.startsWith('reel-')))
  );
  if (validIds.length === 0) return {};

  const out: Record<string, ContentMusicAttachment> = {};
  for (let i = 0; i < validIds.length; i += 60) {
    const chunk = validIds.slice(i, i + 60);
    const { data, error } = await supabase
      .from('post_music')
      .select(
        'post_id, song_id, start_sec, clip_sec, music_volume, original_volume, music_tracks(song_id, title, artist_name, duration_sec, explicit, unavailable, blocked)'
      )
      .in('post_id', chunk);

    if (error || !Array.isArray(data)) continue;
    for (const row of data as Array<Record<string, unknown>>) {
      const normalized = normalizeContentMusicRow(row, 'post_id');
      if (normalized) out[normalized.contentId] = normalized;
    }
  }
  return out;
}

export async function fetchStoryMusicBatch(
  storyIds: string[]
): Promise<Record<string, ContentMusicAttachment>> {
  if (!isSupabaseConfigured || storyIds.length === 0) return {};
  const validIds = Array.from(
    new Set(storyIds.filter((id) => id && !id.startsWith('seed-') && !id.startsWith('local-')))
  );
  if (validIds.length === 0) return {};

  const out: Record<string, ContentMusicAttachment> = {};
  for (let i = 0; i < validIds.length; i += 60) {
    const chunk = validIds.slice(i, i + 60);
    const { data, error } = await supabase
      .from('story_music')
      .select(
        'story_id, song_id, start_sec, clip_sec, music_volume, original_volume, music_tracks(song_id, title, artist_name, duration_sec, explicit, unavailable, blocked)'
      )
      .in('story_id', chunk);

    if (error || !Array.isArray(data)) continue;
    for (const row of data as Array<Record<string, unknown>>) {
      const normalized = normalizeContentMusicRow(row, 'story_id');
      if (normalized) out[normalized.contentId] = normalized;
    }
  }
  return out;
}

export async function upsertPostMusic(postId: string, selection: MusicSelectionDraft): Promise<void> {
  if (!isSupabaseConfigured) throw new Error('Offline');
  const { error } = await supabase.from('post_music').upsert(
    {
      post_id: postId,
      song_id: selection.track.id,
      start_sec: Math.max(0, Math.round(selection.start_sec)),
      clip_sec: Math.max(1, Math.round(selection.clip_sec)),
      music_volume: Number(selection.music_volume.toFixed(2)),
      original_volume: Number(selection.original_volume.toFixed(2)),
    },
    { onConflict: 'post_id' }
  );
  if (error) throw error;
}

export async function deletePostMusic(postId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from('post_music').delete().eq('post_id', postId);
  if (error) throw error;
}

export async function upsertStoryMusic(storyId: string, selection: MusicSelectionDraft): Promise<void> {
  if (!isSupabaseConfigured) throw new Error('Offline');
  const { error } = await supabase.from('story_music').upsert(
    {
      story_id: storyId,
      song_id: selection.track.id,
      start_sec: Math.max(0, Math.round(selection.start_sec)),
      clip_sec: Math.max(1, Math.round(selection.clip_sec)),
      music_volume: Number(selection.music_volume.toFixed(2)),
      original_volume: Number(selection.original_volume.toFixed(2)),
    },
    { onConflict: 'story_id' }
  );
  if (error) throw error;
}

export async function deleteStoryMusic(storyId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from('story_music').delete().eq('story_id', storyId);
  if (error) throw error;
}

export function formatMusicTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}
