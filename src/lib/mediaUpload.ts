import { isSupabaseConfigured, supabase } from './supabase';

export type MediaBackend = 'r2' | 'supabase';

export type MediaKind =
  | 'post_media'
  | 'story_media'
  | 'chat_media'
  | 'voice'
  | 'proof'
  | 'dating_photo'
  | 'class_cover';

export interface MediaLimits {
  imageMB: number;
  videoMB: number;
  audioMB: number;
}

export interface MediaStatus {
  backend: MediaBackend;
  limits: MediaLimits;
  publicUrlHost?: string;
  publicUrlSource?: string;
  publicUrlMismatch?: boolean;
}

export interface UploadMediaOptions {
  fileName?: string;
}

export class MediaUploadError extends Error {
  code: string;
  shouldFallback: boolean;
  statusCode?: string | number;
  rawMessage?: string;

  constructor(
    code: string,
    message: string,
    shouldFallback = false,
    details?: { statusCode?: string | number; rawMessage?: string }
  ) {
    super(message);
    this.name = 'MediaUploadError';
    this.code = code;
    this.shouldFallback = shouldFallback;
    this.statusCode = details?.statusCode;
    this.rawMessage = details?.rawMessage;
  }
}

export function extractUploadErrorDetails(err: unknown): {
  message: string;
  statusCode?: string | number;
} {
  if (err instanceof MediaUploadError) {
    return {
      message: err.rawMessage || err.message,
      statusCode: err.statusCode,
    };
  }
  if (err && typeof err === 'object') {
    const obj = err as { message?: unknown; statusCode?: unknown; status?: unknown; code?: unknown };
    const message = obj.message ? String(obj.message) : 'Unknown upload error';
    const rawStatus = obj.statusCode ?? obj.status ?? obj.code;
    const statusCode =
      typeof rawStatus === 'string' || typeof rawStatus === 'number' ? rawStatus : undefined;
    return { message, statusCode };
  }
  return { message: typeof err === 'string' ? err : 'Unknown upload error' };
}

export interface MediaDiagnostic {
  ok: boolean;
  step: 'status' | 'sign_upload' | 'put' | 'confirm' | 'ok';
  code: string;
  statusCode?: string | number;
  message: string;
  at: number;
}

export interface R2TestStepResult {
  key: 'session' | 'status' | 'sign_upload' | 'put' | 'confirm' | 'public_read' | 'cleanup';
  label: string;
  status: 'ok' | 'fail' | 'skipped';
  detail: string;
  hint?: string;
}

export interface R2ConnectionTestResult {
  ok: boolean;
  backend: MediaBackend;
  steps: R2TestStepResult[];
  publicUrl?: string;
}

const DEFAULT_LIMITS: MediaLimits = {
  imageMB: 10,
  videoMB: 25,
  audioMB: 10,
};

const DEFAULT_STATUS: MediaStatus = {
  backend: 'supabase',
  limits: DEFAULT_LIMITS,
};

const STATUS_ERROR_RETRY_MS = 15_000;

const ALLOWED_CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mp4',
  'audio/webm',
  'audio/mpeg',
  'audio/ogg',
]);

let cachedStatus: MediaStatus | null = null;
let cachedStatusExpiresAt = 0;
let statusInFlight: Promise<MediaStatus> | null = null;
let lastDiagnostic: MediaDiagnostic | null = null;
const listeners = new Set<(status: MediaStatus) => void>();
const diagListeners = new Set<(diag: MediaDiagnostic | null) => void>();
let uploadCounter = 0;

function publishStatus(next: MediaStatus, cacheMs: number | null = null) {
  cachedStatus = cacheMs === 0 ? null : next;
  cachedStatusExpiresAt = cacheMs === null ? Number.POSITIVE_INFINITY : Date.now() + cacheMs;
  listeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // ignore subscriber errors
    }
  });
}

function publishDiagnostic(next: MediaDiagnostic | null) {
  lastDiagnostic = next;
  diagListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getCachedMediaStatus(): MediaStatus | null {
  if (cachedStatus && Date.now() < cachedStatusExpiresAt) {
    return cachedStatus;
  }
  return null;
}

export function getLastMediaDiagnostic(): MediaDiagnostic | null {
  return lastDiagnostic;
}

export function clearMediaSessionCache(): void {
  cachedStatus = null;
  cachedStatusExpiresAt = 0;
  statusInFlight = null;
  publishStatus(DEFAULT_STATUS, 0);
  publishDiagnostic(null);
}

export function subscribeMediaStatus(cb: (status: MediaStatus) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function subscribeMediaDiagnostic(cb: (diag: MediaDiagnostic | null) => void): () => void {
  diagListeners.add(cb);
  return () => {
    diagListeners.delete(cb);
  };
}

async function extractInvokeError(
  err: unknown
): Promise<{ error: string; maxMB?: number; statusCode?: number; rawMessage?: string }> {
  if (!err || typeof err !== 'object') {
    return { error: 'server_error' };
  }
  const ctx = (err as { context?: Response }).context;
  const statusCode = ctx && typeof ctx.status === 'number' ? ctx.status : undefined;
  const errMsg = 'message' in err ? String((err as { message: unknown }).message) : '';

  if (ctx && typeof ctx.json === 'function') {
    try {
      const target = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
      const payload = (await target.json()) as {
        error?: unknown;
        message?: unknown;
        maxMB?: unknown;
      };
      const code = payload?.error ? String(payload.error).trim() : '';
      const rawMessage = payload?.message
        ? String(payload.message).trim()
        : code || errMsg || undefined;
      const maxMB =
        typeof payload?.maxMB === 'number' && Number.isFinite(payload.maxMB)
          ? payload.maxMB
          : undefined;
      if (code) return { error: code, maxMB, statusCode, rawMessage };
      if (rawMessage) {
        const lower = rawMessage.toLowerCase();
        if (lower.includes('not found') || statusCode === 404) {
          return { error: 'function_not_found', statusCode: statusCode ?? 404, rawMessage };
        }
        return { error: 'server_error', maxMB, statusCode, rawMessage };
      }
    } catch {
      // ignore parse failures
    }
  }
  const msg = errMsg.toLowerCase();
  if (statusCode === 404 || msg.includes('404') || msg.includes('not found')) {
    return { error: 'function_not_found', statusCode: statusCode ?? 404, rawMessage: errMsg };
  }
  if (msg.includes('failed to send a request') || msg.includes('networkerror') || msg.includes('failed to fetch')) {
    return { error: 'edge_unreachable', statusCode, rawMessage: errMsg };
  }
  if (msg.includes('too_big')) return { error: 'too_big', statusCode, rawMessage: errMsg };
  if (msg.includes('slow_down') || msg.includes('429') || statusCode === 429) {
    return { error: 'slow_down', statusCode: statusCode ?? 429, rawMessage: errMsg };
  }
  if (msg.includes('unauthorized') || msg.includes('invalid jwt') || statusCode === 401) {
    return { error: 'unauthorized', statusCode: statusCode ?? 401, rawMessage: errMsg };
  }
  if (msg.includes('bad_request')) return { error: 'bad_request', statusCode, rawMessage: errMsg };
  if (msg.includes('r2_disabled')) return { error: 'r2_disabled', statusCode, rawMessage: errMsg };
  if (msg.includes('not_configured')) return { error: 'not_configured', statusCode, rawMessage: errMsg };
  if (msg.includes('setup_incomplete')) return { error: 'setup_incomplete', statusCode, rawMessage: errMsg };
  if (msg.includes('storage_unavailable')) return { error: 'storage_unavailable', statusCode, rawMessage: errMsg };
  return { error: 'server_error', statusCode, rawMessage: errMsg || undefined };
}

function parseInvokeData<T>(data: unknown): T {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as T;
    } catch {
      return data as T;
    }
  }
  return data as T;
}

async function getValidSessionUserIdSilent(forceRefresh = false): Promise<string | null> {
  try {
    let {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    const expiresSoon =
      typeof session?.expires_at === 'number' &&
      session.expires_at * 1000 <= Date.now() + 90_000;

    if (forceRefresh || error || !session?.user || expiresSoon) {
      const refreshed = await supabase.auth.refreshSession();
      if (!refreshed.error && refreshed.data.session?.user) {
        session = refreshed.data.session;
        error = null;
      }
    }

    if (error || !session?.user) return null;
    return session.user.id;
  } catch {
    return null;
  }
}

export async function getMediaStatus(force = false): Promise<MediaStatus> {
  if (!isSupabaseConfigured) {
    publishStatus(DEFAULT_STATUS, STATUS_ERROR_RETRY_MS);
    publishDiagnostic({
      ok: false,
      step: 'status',
      code: 'supabase_unconfigured',
      message: 'Supabase URL/Key is not configured in this build.',
      at: Date.now(),
    });
    return DEFAULT_STATUS;
  }

  if (!force && cachedStatus && Date.now() < cachedStatusExpiresAt) {
    return cachedStatus;
  }
  if (!force && statusInFlight) {
    return statusInFlight;
  }

  statusInFlight = (async () => {
    try {
      // Ensure JWT is fresh before asking r2-media for status
      await getValidSessionUserIdSilent(false);

      let invokeRes = await supabase.functions.invoke('r2-media', {
        body: { action: 'status' },
      });

      if (invokeRes.error) {
        const firstErr = await extractInvokeError(invokeRes.error);
        if (firstErr.error === 'unauthorized' || firstErr.statusCode === 401) {
          const refreshedUid = await getValidSessionUserIdSilent(true);
          if (refreshedUid) {
            invokeRes = await supabase.functions.invoke('r2-media', {
              body: { action: 'status' },
            });
          }
        }
      }

      const { data, error } = invokeRes;
      if (error) {
        const info = await extractInvokeError(error);
        publishStatus(DEFAULT_STATUS, STATUS_ERROR_RETRY_MS);
        publishDiagnostic({
          ok: false,
          step: 'status',
          code: info.error,
          statusCode: info.statusCode,
          message:
            info.error === 'function_not_found'
              ? 'Edge Function "r2-media" is not deployed on this Supabase project (404).'
              : info.error === 'edge_unreachable'
              ? 'Could not reach Edge Function "r2-media" (not deployed, CORS blocked, or offline).'
              : info.rawMessage || `r2-media status failed (${info.error}).`,
          at: Date.now(),
        });
        return DEFAULT_STATUS;
      }

      const parsed = parseInvokeData<{
        backend?: string;
        limits?: Partial<MediaLimits>;
        publicUrlHost?: string;
        publicUrlSource?: string;
        publicUrlMismatch?: boolean;
        error?: string;
        reason?: string;
        message?: string;
        missing?: string[];
      }>(data);

      if (!parsed || parsed.error) {
        const code = parsed?.error ? String(parsed.error) : 'bad_response';
        publishStatus(DEFAULT_STATUS, STATUS_ERROR_RETRY_MS);
        publishDiagnostic({
          ok: false,
          step: 'status',
          code,
          message: parsed?.message || `r2-media returned error: ${code}`,
          at: Date.now(),
        });
        return DEFAULT_STATUS;
      }

      const backend: MediaBackend =
        String(parsed.backend ?? '').trim().toLowerCase() === 'r2' ? 'r2' : 'supabase';
      const limits: MediaLimits = {
        imageMB: Math.max(1, Number(parsed.limits?.imageMB) || DEFAULT_LIMITS.imageMB),
        videoMB: Math.max(1, Number(parsed.limits?.videoMB) || DEFAULT_LIMITS.videoMB),
        audioMB: Math.max(1, Number(parsed.limits?.audioMB) || DEFAULT_LIMITS.audioMB),
      };

      const next: MediaStatus = {
        backend,
        limits,
        publicUrlHost: parsed.publicUrlHost ? String(parsed.publicUrlHost) : undefined,
        publicUrlSource: parsed.publicUrlSource ? String(parsed.publicUrlSource) : undefined,
        publicUrlMismatch: Boolean(parsed.publicUrlMismatch),
      };
      // Cache confirmed R2 status for the session; retry Supabase status periodically in case R2 is enabled live
      publishStatus(next, backend === 'r2' ? null : STATUS_ERROR_RETRY_MS);
      if (backend === 'r2') {
        publishDiagnostic({
          ok: true,
          step: 'ok',
          code: 'r2_active',
          message: 'Connected to Cloudflare R2 edge function.',
          at: Date.now(),
        });
      } else {
        const missingList =
          Array.isArray(parsed.missing) && parsed.missing.length > 0
            ? `Missing secrets: ${parsed.missing.join(', ')}`
            : '';
        const reason = parsed.reason || parsed.message;
        const msg =
          parsed.message ||
          missingList ||
          (reason
            ? `r2-media is reachable, but reported Supabase mode: ${reason}`
            : 'r2-media returned backend "supabase" (check R2 secrets/enabled flag in Supabase Edge Function).');
        publishDiagnostic({
          ok: false,
          step: 'status',
          code: reason ? String(reason) : 'backend_supabase',
          message: msg,
          at: Date.now(),
        });
      }
      return next;
    } catch (err) {
      const details = extractUploadErrorDetails(err);
      publishStatus(DEFAULT_STATUS, STATUS_ERROR_RETRY_MS);
      publishDiagnostic({
        ok: false,
        step: 'status',
        code: 'network_error',
        statusCode: details.statusCode,
        message: details.message || 'Unexpected error contacting r2-media.',
        at: Date.now(),
      });
      return DEFAULT_STATUS;
    } finally {
      statusInFlight = null;
    }
  })();

  return statusInFlight;
}

export function normalizeContentType(
  fileOrBlob: File | Blob,
  kind: MediaKind,
  fileName?: string
): string {
  const raw = (fileOrBlob.type || '').split(';')[0].trim().toLowerCase();

  let mapped = raw;
  if (mapped === 'image/jpg') mapped = 'image/jpeg';
  else if (mapped === 'audio/m4a' || mapped === 'audio/x-m4a') mapped = 'audio/mp4';
  else if (mapped === 'audio/mp3') mapped = 'audio/mpeg';
  else if (mapped === 'video/x-m4v') mapped = 'video/mp4';

  if (ALLOWED_CONTENT_TYPES.has(mapped)) {
    return mapped;
  }

  const name = (
    fileName || (fileOrBlob instanceof File ? fileOrBlob.name : '')
  ).toLowerCase();
  const ext = name.split('.').pop() || '';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'mp4' || ext === 'm4v') return 'video/mp4';
  if (ext === 'webm') return kind === 'voice' ? 'audio/webm' : 'video/webm';
  if (ext === 'mov' || ext === 'qt') return 'video/quicktime';
  if (ext === 'm4a') return 'audio/mp4';
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'ogg') return 'audio/ogg';

  if (kind === 'voice') return 'audio/webm';
  if (mapped.startsWith('video/')) return 'video/mp4';
  if (mapped.startsWith('audio/')) return 'audio/webm';
  return 'image/jpeg';
}

function extensionFromContentType(contentType: string, fileName?: string): string {
  switch (contentType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    case 'video/mp4':
      return 'mp4';
    case 'video/webm':
      return 'webm';
    case 'video/quicktime':
      return 'mov';
    case 'audio/mp4':
      return 'm4a';
    case 'audio/webm':
      return 'webm';
    case 'audio/mpeg':
      return 'mp3';
    case 'audio/ogg':
      return 'ogg';
    default: {
      const fromName = fileName?.split('.').pop()?.toLowerCase();
      return fromName || 'jpg';
    }
  }
}

function getLimitMBForType(contentType: string, limits: MediaLimits): number {
  if (contentType.startsWith('video/')) return limits.videoMB || DEFAULT_LIMITS.videoMB;
  if (contentType.startsWith('audio/')) return limits.audioMB || DEFAULT_LIMITS.audioMB;
  return limits.imageMB || DEFAULT_LIMITS.imageMB;
}

export async function validateVideoBeforeUpload(
  file: File | Blob,
  options?: { isStory?: boolean; durationSec?: number }
): Promise<void> {
  const status = await getMediaStatus();
  const maxVideoMB = status.limits.videoMB || DEFAULT_LIMITS.videoMB;
  const maxBytes = maxVideoMB * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new MediaUploadError(
      'too_big',
      `This video is too big. Trim it to under ${maxVideoMB}MB.`
    );
  }
  const maxSec = options?.isStory ? 15 : 60;
  if (typeof options?.durationSec === 'number' && options.durationSec > maxSec + 0.5) {
    throw new MediaUploadError(
      'too_long',
      `This video is ${Math.round(options.durationSec)}s long. Videos can be up to ${maxSec} seconds.`
    );
  }
}

export async function ensureFreshSessionUserId(forceRefresh = false): Promise<string> {
  let {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  const expiresSoon =
    typeof session?.expires_at === 'number' &&
    session.expires_at * 1000 <= Date.now() + 90_000;

  if (forceRefresh || error || !session?.user || expiresSoon) {
    const refreshed = await supabase.auth.refreshSession();
    if (!refreshed.error && refreshed.data.session?.user) {
      session = refreshed.data.session;
      error = null;
    }
  }

  if (error || !session?.user) {
    if (typeof window !== 'undefined') {
      window.location.hash = '#/login';
    }
    throw new MediaUploadError('unauthorized', 'Please log in again');
  }
  return session.user.id;
}

function isAuthUploadError(err: unknown): boolean {
  const details = extractUploadErrorDetails(err);
  const msg = details.message.toLowerCase();
  return (
    details.statusCode === 401 ||
    details.statusCode === '401' ||
    msg.includes('jwt') ||
    msg.includes('token') && msg.includes('expired') ||
    msg.includes('unauthorized') ||
    msg.includes('not authenticated')
  );
}

async function uploadViaSupabase(
  fileOrBlob: File | Blob,
  contentType: string,
  fileName?: string,
  onProgress?: (progress: number) => void
): Promise<string> {
  if (!isSupabaseConfigured) {
    if (typeof URL !== 'undefined') {
      onProgress?.(100);
      return URL.createObjectURL(fileOrBlob);
    }
    throw new MediaUploadError('not_configured', 'Storage is not configured.');
  }

  let userId = await ensureFreshSessionUserId(false);
  const ext = extensionFromContentType(contentType, fileName);

  let lastErr: unknown = null;
  let refreshedOnce = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      uploadCounter += 1;
      const path = `${userId}/${Date.now()}-${uploadCounter}.${ext}`;
      onProgress?.(20 + attempt * 20);
      const { error } = await supabase.storage.from('posts').upload(path, fileOrBlob, {
        upsert: false,
        contentType,
      });
      if (error) throw error;

      onProgress?.(100);
      const { data: urlData } = supabase.storage.from('posts').getPublicUrl(path);
      return urlData.publicUrl;
    } catch (err) {
      lastErr = err;
      console.error('UPLOAD_ERROR', err);
      if (!refreshedOnce && isAuthUploadError(err)) {
        refreshedOnce = true;
        userId = await ensureFreshSessionUserId(true);
      }
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, (attempt + 1) * 500));
      }
    }
  }

  const details = extractUploadErrorDetails(lastErr);
  const lower = details.message.toLowerCase();
  const friendly =
    lower.includes('payload too large') ||
    lower.includes('maximum allowed size') ||
    details.statusCode === 413 ||
    details.statusCode === '413'
      ? 'This file is too big for storage. Try a smaller photo or video.'
      : 'Could not upload your media right now. Please try again.';

  throw new MediaUploadError('upload_failed', friendly, false, details);
}

function putFileWithXhr(
  uploadUrl: string,
  fileOrBlob: File | Blob,
  contentType: string,
  onProgress?: (progress: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.timeout = 120_000;

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(92, Math.max(10, Math.round(10 + (ev.loaded / ev.total) * 82)));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(
          new MediaUploadError('storage_unavailable', 'Upload transfer failed.', true, {
            statusCode: xhr.status,
            rawMessage: xhr.responseText?.slice(0, 200) || `HTTP ${xhr.status} during R2 PUT`,
          })
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new MediaUploadError('network_error', 'Network error during upload.', true, {
          statusCode: xhr.status || 'NETWORK',
          rawMessage: 'Network or CORS error during R2 PUT',
        })
      );
    };

    xhr.ontimeout = () => {
      reject(
        new MediaUploadError('network_error', 'Upload timed out.', true, {
          statusCode: 'TIMEOUT',
          rawMessage: 'R2 PUT timed out',
        })
      );
    };

    xhr.onabort = () => {
      reject(new MediaUploadError('aborted', 'Upload cancelled.', false));
    };

    xhr.send(fileOrBlob);
  });
}

async function uploadViaR2(
  fileOrBlob: File | Blob,
  kind: MediaKind,
  contentType: string,
  limits: MediaLimits,
  onProgress?: (progress: number) => void
): Promise<string> {
  onProgress?.(5);

  let signInvoke = await supabase.functions.invoke('r2-media', {
    body: {
      action: 'sign_upload',
      kind,
      contentType,
      size: fileOrBlob.size,
    },
  });

  if (signInvoke.error) {
    const first = await extractInvokeError(signInvoke.error);
    if (first.error === 'unauthorized' || first.statusCode === 401) {
      await getValidSessionUserIdSilent(true);
      signInvoke = await supabase.functions.invoke('r2-media', {
        body: {
          action: 'sign_upload',
          kind,
          contentType,
          size: fileOrBlob.size,
        },
      });
    }
  }

  const { data: signRaw, error: signErr } = signInvoke;

  if (signErr) {
    const { error: code, maxMB, statusCode, rawMessage } = await extractInvokeError(signErr);
    if (code === 'too_big') {
      const limit = maxMB ?? getLimitMBForType(contentType, limits);
      throw new MediaUploadError('too_big', `This file is too big. Max ${limit}MB.`);
    }
    if (code === 'slow_down') {
      throw new MediaUploadError('slow_down', "You're uploading too fast, wait a bit");
    }
    publishDiagnostic({
      ok: false,
      step: 'sign_upload',
      code,
      statusCode,
      message: rawMessage || `r2-media sign_upload failed (${code}).`,
      at: Date.now(),
    });
    // Fall back silently to Supabase on bad_request / auth / setup / unavailability from R2
    throw new MediaUploadError(code, 'R2 unavailable', true, {
      statusCode,
      rawMessage,
    });
  }

  const signRes = parseInvokeData<{
    key?: string;
    uploadUrl?: string;
    contentType?: string;
    publicUrl?: string;
    expiresInSec?: number;
    error?: string;
    maxMB?: number;
  }>(signRaw);

  if (signRes?.error) {
    const code = String(signRes.error);
    if (code === 'too_big') {
      const limit = signRes.maxMB ?? getLimitMBForType(contentType, limits);
      throw new MediaUploadError('too_big', `This file is too big. Max ${limit}MB.`);
    }
    if (code === 'slow_down') {
      throw new MediaUploadError('slow_down', "You're uploading too fast, wait a bit");
    }
    publishDiagnostic({
      ok: false,
      step: 'sign_upload',
      code,
      message: `r2-media sign_upload returned error: ${code}`,
      at: Date.now(),
    });
    throw new MediaUploadError(
      code,
      'R2 unavailable',
      true,
      { rawMessage: `r2-media sign_upload: ${code}` }
    );
  }

  if (!signRes?.key || !signRes?.uploadUrl || !signRes?.contentType) {
    publishDiagnostic({
      ok: false,
      step: 'sign_upload',
      code: 'incomplete_signature',
      message: 'r2-media sign_upload did not return key, uploadUrl, and contentType.',
      at: Date.now(),
    });
    throw new MediaUploadError('server_error', 'Incomplete upload signature', true);
  }

  const expiresAt = Date.now() + (Number(signRes.expiresInSec) || 300) * 1000;
  let putSucceeded = false;
  let lastPutErr: unknown = null;

  for (let attempt = 0; attempt <= 2; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, attempt * 500));
      if (Date.now() >= expiresAt - 3000) {
        publishDiagnostic({
          ok: false,
          step: 'put',
          code: 'url_expired',
          message: 'R2 presigned upload URL expired before transfer completed.',
          at: Date.now(),
        });
        throw new MediaUploadError('storage_unavailable', 'Upload URL expired', true);
      }
    }

    try {
      await putFileWithXhr(signRes.uploadUrl, fileOrBlob, signRes.contentType, onProgress);
      putSucceeded = true;
      break;
    } catch (err) {
      lastPutErr = err;
      console.error('UPLOAD_ERROR', err);
      if (err instanceof MediaUploadError && err.code === 'aborted') {
        throw err;
      }
      if (attempt === 2) {
        const details = extractUploadErrorDetails(err);
        publishDiagnostic({
          ok: false,
          step: 'put',
          code: err instanceof MediaUploadError ? err.code : 'put_failed',
          statusCode: details.statusCode,
          message: details.message || 'R2 PUT failed (check Cloudflare R2 CORS policy and credentials).',
          at: Date.now(),
        });
        throw new MediaUploadError('storage_unavailable', 'R2 PUT failed', true, {
          statusCode: details.statusCode,
          rawMessage: details.message,
        });
      }
    }
  }

  if (!putSucceeded) {
    const details = extractUploadErrorDetails(lastPutErr);
    publishDiagnostic({
      ok: false,
      step: 'put',
      code: 'put_failed',
      statusCode: details.statusCode,
      message: details.message || 'R2 PUT failed.',
      at: Date.now(),
    });
    throw new MediaUploadError('storage_unavailable', 'R2 PUT failed', true, {
      statusCode: details.statusCode,
      rawMessage: details.message,
    });
  }

  onProgress?.(95);
  const { data: confirmRaw, error: confirmErr } = await supabase.functions.invoke('r2-media', {
    body: {
      action: 'confirm',
      key: signRes.key,
    },
  });

  if (confirmErr) {
    const { error: code, maxMB, statusCode, rawMessage } = await extractInvokeError(confirmErr);
    if (code === 'too_big') {
      const limit = maxMB ?? getLimitMBForType(contentType, limits);
      throw new MediaUploadError('too_big', `This file is too big. Max ${limit}MB.`);
    }
    publishDiagnostic({
      ok: false,
      step: 'confirm',
      code,
      statusCode,
      message: rawMessage || `r2-media confirm failed (${code}).`,
      at: Date.now(),
    });
    throw new MediaUploadError(code, 'R2 confirm failed', true, {
      statusCode,
      rawMessage,
    });
  }

  const confirmRes = parseInvokeData<{
    url?: string;
    size?: number;
    error?: string;
    maxMB?: number;
  }>(confirmRaw);

  if (confirmRes?.error) {
    if (confirmRes.error === 'too_big') {
      const limit = confirmRes.maxMB ?? getLimitMBForType(contentType, limits);
      throw new MediaUploadError('too_big', `This file is too big. Max ${limit}MB.`);
    }
    publishDiagnostic({
      ok: false,
      step: 'confirm',
      code: confirmRes.error,
      message: `r2-media confirm returned error: ${confirmRes.error}`,
      at: Date.now(),
    });
    throw new MediaUploadError(confirmRes.error, 'R2 confirm failed', true, {
      rawMessage: `r2-media confirm: ${confirmRes.error}`,
    });
  }

  if (!confirmRes?.url) {
    publishDiagnostic({
      ok: false,
      step: 'confirm',
      code: 'missing_url',
      message: 'r2-media confirm did not return a public url.',
      at: Date.now(),
    });
    throw new MediaUploadError('server_error', 'Missing final media URL', true);
  }

  // Verify the public URL (Worker / r2.dev / custom domain) actually serves the uploaded file.
  // If it returns 404/403 (e.g., Worker bound to a different bucket), fall back silently to Supabase
  // so users never get broken "Image unavailable" / blank reels.
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    const checkRes = await fetch(confirmRes.url, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);

    if (checkRes.status >= 400) {
      let host = confirmRes.url;
      try {
        host = new URL(confirmRes.url).host;
      } catch {
        // ignore URL parse failure
      }
      // Best-effort cleanup of the unreachable object
      supabase.functions
        .invoke('r2-media', { body: { action: 'delete', urls: [confirmRes.url] } })
        .catch(() => {});

      const msg = `R2 uploaded the file, but ${host} returned HTTP ${checkRes.status}. Check that your Cloudflare Worker / R2_PUBLIC_URL points to the exact same R2 bucket as R2_BUCKET.`;
      publishDiagnostic({
        ok: false,
        step: 'confirm',
        code: `public_http_${checkRes.status}`,
        statusCode: checkRes.status,
        message: msg,
        at: Date.now(),
      });
      throw new MediaUploadError('storage_unavailable', 'Public media URL unreachable', true, {
        statusCode: checkRes.status,
        rawMessage: msg,
      });
    }
  } catch (checkErr) {
    if (checkErr instanceof MediaUploadError && checkErr.shouldFallback) {
      throw checkErr;
    }
    // Ignore CORS/abort/network blips on HEAD check so valid R2 URLs aren't rejected
  }

  publishDiagnostic({
    ok: true,
    step: 'ok',
    code: 'r2_upload_ok',
    message: 'Last upload went straight to Cloudflare R2 and loaded cleanly.',
    at: Date.now(),
  });
  onProgress?.(100);
  return confirmRes.url;
}

export async function uploadMedia(
  fileOrBlob: File | Blob,
  kind: MediaKind,
  onProgress?: (progress: number) => void,
  options?: UploadMediaOptions
): Promise<string> {
  if (!fileOrBlob || fileOrBlob.size <= 0) {
    throw new MediaUploadError(
      'bad_request',
      'Selected file is empty or unreadable. Please choose another file.',
      false
    );
  }

  if (isSupabaseConfigured) {
    await ensureFreshSessionUserId(false);
  }

  const fileName =
    options?.fileName || (fileOrBlob instanceof File ? fileOrBlob.name : undefined);
  const contentType = normalizeContentType(fileOrBlob, kind, fileName);

  const status = await getMediaStatus();

  // Client-side limit checks before uploading
  if (contentType.startsWith('video/')) {
    const maxVideoMB = status.limits.videoMB || DEFAULT_LIMITS.videoMB;
    if (fileOrBlob.size > maxVideoMB * 1024 * 1024) {
      throw new MediaUploadError(
        'too_big',
        `This video is too big. Trim it to under ${maxVideoMB}MB.`
      );
    }
  } else if (kind === 'chat_media' && !contentType.startsWith('image/')) {
    throw new MediaUploadError('bad_request', 'Chat media supports images only.');
  }

  if (status.backend === 'r2' && isSupabaseConfigured) {
    try {
      return await uploadViaR2(fileOrBlob, kind, contentType, status.limits, onProgress);
    } catch (err) {
      console.error('UPLOAD_ERROR', err);
      if (err instanceof MediaUploadError && !err.shouldFallback) {
        throw err;
      }
      // Silent automatic fallback to Supabase Storage
      return uploadViaSupabase(fileOrBlob, contentType, fileName, onProgress);
    }
  }

  return uploadViaSupabase(fileOrBlob, contentType, fileName, onProgress);
}

export async function sweepUnfinishedUploads(): Promise<{ swept: number }> {
  if (!isSupabaseConfigured) {
    return { swept: 0 };
  }
  const { data, error } = await supabase.functions.invoke('r2-media', {
    body: { action: 'sweep' },
  });
  if (error) {
    const { error: code } = await extractInvokeError(error);
    throw new Error(code === 'unauthorized' ? 'Admin access required.' : 'Could not clean up unfinished uploads.');
  }
  const parsed = parseInvokeData<{ swept?: number; error?: string }>(data);
  if (parsed?.error) {
    throw new Error('Could not clean up unfinished uploads.');
  }
  return { swept: Math.max(0, Number(parsed?.swept ?? 0)) };
}

function createProbeJpegBlob(): Blob {
  // Minimal valid 1x1 JPEG bytes
  const bytes = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
    0x00, 0x03, 0x02, 0x02, 0x02, 0x02, 0x02, 0x03, 0x02, 0x02, 0x02, 0x03,
    0x03, 0x03, 0x03, 0x04, 0x06, 0x04, 0x04, 0x04, 0x04, 0x04, 0x08, 0x06,
    0x06, 0x05, 0x06, 0x09, 0x08, 0x0a, 0x0a, 0x09, 0x08, 0x09, 0x09, 0x0a,
    0x0c, 0x0f, 0x0c, 0x0a, 0x0b, 0x0e, 0x0b, 0x09, 0x09, 0x0d, 0x11, 0x0d,
    0x0e, 0x0f, 0x10, 0x10, 0x11, 0x10, 0x0a, 0x0c, 0x12, 0x13, 0x12, 0x10,
    0x13, 0x0f, 0x10, 0x10, 0x10, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x09, 0xff, 0xc4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
    0x37, 0xff, 0xd9,
  ]);
  return new Blob([bytes], { type: 'image/jpeg' });
}

export async function testR2Connection(): Promise<R2ConnectionTestResult> {
  const steps: R2TestStepResult[] = [];
  if (!isSupabaseConfigured) {
    return {
      ok: false,
      backend: 'supabase',
      steps: [
        {
          key: 'session',
          label: 'Supabase configuration',
          status: 'fail',
          detail: 'Supabase URL or anon key is missing.',
        },
      ],
    };
  }

  // 1. Session check
  const uid = await getValidSessionUserIdSilent(true);
  if (!uid) {
    return {
      ok: false,
      backend: 'supabase',
      steps: [
        {
          key: 'session',
          label: 'Auth session',
          status: 'fail',
          detail: 'No active login session found.',
          hint: 'Sign out and sign back in, then retry.',
        },
      ],
    };
  }
  steps.push({
    key: 'session',
    label: 'Auth session',
    status: 'ok',
    detail: 'Fresh session token ready.',
  });

  // 2. r2-media status
  const statusRes = await getMediaStatus(true);
  const diagAfterStatus = getLastMediaDiagnostic();
  if (statusRes.backend !== 'r2') {
    const is404 = diagAfterStatus?.code === 'function_not_found' || diagAfterStatus?.statusCode === 404;
    const isUnreachable = diagAfterStatus?.code === 'edge_unreachable';
    steps.push({
      key: 'status',
      label: 'Edge Function "r2-media" status',
      status: 'fail',
      detail: diagAfterStatus?.message || 'Returned backend: supabase.',
      hint: is404
        ? 'Deploy the Supabase Edge Function named "r2-media" in your Supabase project.'
        : isUnreachable
        ? 'Check that "r2-media" is deployed and allows browser CORS (Access-Control-Allow-Origin).'
        : 'Verify your R2 secrets in Supabase → Edge Functions → Secrets (account id, access key, secret key, bucket, public URL, enabled flag).',
    });
    return { ok: false, backend: 'supabase', steps };
  }
  const publicInfo = statusRes.publicUrlHost
    ? ` · public host: ${statusRes.publicUrlHost}${statusRes.publicUrlSource ? ` (${statusRes.publicUrlSource})` : ''}`
    : '';
  steps.push({
    key: 'status',
    label: 'Edge Function "r2-media" status',
    status: statusRes.publicUrlMismatch ? 'skipped' : 'ok',
    detail: `backend: r2 (images ${statusRes.limits.imageMB}MB, videos ${statusRes.limits.videoMB}MB, audio ${statusRes.limits.audioMB}MB)${publicInfo}`,
    ...(statusRes.publicUrlMismatch
      ? {
          hint: 'Both R2_PUBLIC_BASE_URL and R2_PUBLIC_URL are set to different values in Supabase Secrets. Keep only one or make both match your pub-xxxx.r2.dev URL.',
        }
      : {}),
  });

  // 3. sign_upload
  const probeBlob = createProbeJpegBlob();
  const { data: signRaw, error: signErr } = await supabase.functions.invoke('r2-media', {
    body: {
      action: 'sign_upload',
      kind: 'post_media',
      contentType: 'image/jpeg',
      size: probeBlob.size,
    },
  });

  if (signErr) {
    const info = await extractInvokeError(signErr);
    steps.push({
      key: 'sign_upload',
      label: 'Sign R2 upload URL',
      status: 'fail',
      detail: `${info.error}${info.statusCode ? ` (HTTP ${info.statusCode})` : ''}: ${info.rawMessage || ''}`.trim(),
      hint:
        info.error === 'not_configured' || info.error === 'setup_incomplete'
          ? 'Add all required R2 secrets in Supabase → Edge Functions → Secrets.'
          : info.error === 'r2_disabled'
          ? 'Enable R2 in the r2-media Edge Function configuration.'
          : 'Check Supabase → Edge Functions → r2-media → Logs.',
    });
    return { ok: false, backend: 'r2', steps };
  }

  const signRes = parseInvokeData<{
    key?: string;
    uploadUrl?: string;
    contentType?: string;
    publicUrl?: string;
    error?: string;
  }>(signRaw);

  if (signRes?.error || !signRes?.key || !signRes?.uploadUrl || !signRes?.contentType) {
    steps.push({
      key: 'sign_upload',
      label: 'Sign R2 upload URL',
      status: 'fail',
      detail: signRes?.error ? `Error: ${signRes.error}` : 'Response missing key, uploadUrl, or contentType.',
      hint: 'Check r2-media Edge Function logs and R2 secrets.',
    });
    return { ok: false, backend: 'r2', steps };
  }

  let hostLabel = 'R2';
  try {
    hostLabel = new URL(signRes.uploadUrl).host;
  } catch {
    // ignore URL parse failure
  }
  steps.push({
    key: 'sign_upload',
    label: 'Sign R2 upload URL',
    status: 'ok',
    detail: `Signed PUT URL issued for ${hostLabel}.`,
  });

  // 4. Browser PUT (tests R2 CORS + signature + credentials)
  try {
    await putFileWithXhr(signRes.uploadUrl, probeBlob, signRes.contentType);
    steps.push({
      key: 'put',
      label: 'Direct browser PUT to R2',
      status: 'ok',
      detail: 'Test image uploaded directly to Cloudflare R2.',
    });
  } catch (err) {
    const details = extractUploadErrorDetails(err);
    const isCorsOrNet =
      details.statusCode === 'NETWORK' ||
      details.message.toLowerCase().includes('cors') ||
      details.statusCode === 0;
    steps.push({
      key: 'put',
      label: 'Direct browser PUT to R2',
      status: 'fail',
      detail: `${details.statusCode ? `(${details.statusCode}) ` : ''}${details.message}`,
      hint: isCorsOrNet
        ? 'Add a CORS policy to your Cloudflare R2 bucket allowing PUT, GET, HEAD from your app origins with AllowedHeaders ["Content-Type"].'
        : details.statusCode === 403
        ? 'HTTP 403 from R2 usually means invalid R2 Access Key/Secret Key, wrong bucket name, or insufficient Object Read & Write token permissions.'
        : 'Verify your R2 endpoint URL, bucket name, and API token permissions.',
    });
    return { ok: false, backend: 'r2', steps };
  }

  // 5. Confirm
  const { data: confirmRaw, error: confirmErr } = await supabase.functions.invoke('r2-media', {
    body: { action: 'confirm', key: signRes.key },
  });

  if (confirmErr) {
    const info = await extractInvokeError(confirmErr);
    steps.push({
      key: 'confirm',
      label: 'Confirm uploaded file',
      status: 'fail',
      detail: `${info.error}${info.statusCode ? ` (HTTP ${info.statusCode})` : ''}`,
      hint: 'Check r2-media Edge Function logs for HeadObject / confirm errors.',
    });
    return { ok: false, backend: 'r2', steps };
  }

  const confirmRes = parseInvokeData<{ url?: string; error?: string }>(confirmRaw);
  if (confirmRes?.error || !confirmRes?.url) {
    steps.push({
      key: 'confirm',
      label: 'Confirm uploaded file',
      status: 'fail',
      detail: confirmRes?.error ? `Error: ${confirmRes.error}` : 'Missing public url in confirm response.',
    });
    return { ok: false, backend: 'r2', steps };
  }
  steps.push({
    key: 'confirm',
    label: 'Confirm uploaded file',
    status: 'ok',
    detail: `Confirmed public URL: ${confirmRes.url}`,
  });

  // 6. Public browser GET (verify <img> and <video> can actually load confirmRes.url)
  const confirmedUrl = confirmRes.url;
  const lowerPub = confirmedUrl.toLowerCase();
  const isPrivateS3Endpoint = lowerPub.includes('.r2.cloudflarestorage.com');

  const publicLoadOk = await new Promise<boolean>((resolve) => {
    if (isPrivateS3Endpoint || typeof Image === 'undefined') {
      resolve(!isPrivateS3Endpoint);
      return;
    }
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(() => resolve(false), 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    const sep = confirmedUrl.includes('?') ? '&' : '?';
    img.src = `${confirmedUrl}${sep}t=${Date.now()}`;
  });

  if (!publicLoadOk) {
    // Best-effort cleanup of test file
    supabase.functions
      .invoke('r2-media', { body: { action: 'delete', urls: [confirmRes.url] } })
      .catch(() => {});

    steps.push({
      key: 'public_read',
      label: 'Public browser display (images & reels)',
      status: 'fail',
      detail: `Browser could not load ${confirmRes.url}`,
      hint: isPrivateS3Endpoint
        ? 'R2_PUBLIC_URL is set to the PRIVATE S3 endpoint (r2.cloudflarestorage.com). Enable "Public Development URL" (https://pub-xxxx.r2.dev) or connect a Custom Domain in Cloudflare R2, then update R2_PUBLIC_URL in Supabase Secrets.'
        : 'Enable "Public Development URL" (or connect a Custom Domain) in Cloudflare → R2 → Bucket → Settings → Public Access, and make sure R2_PUBLIC_URL does NOT end with your bucket name.',
    });
    publishDiagnostic({
      ok: false,
      step: 'confirm',
      code: isPrivateS3Endpoint ? 'private_public_url' : 'public_read_failed',
      message: isPrivateS3Endpoint
        ? 'R2 uploads succeed, but R2_PUBLIC_URL uses the private r2.cloudflarestorage.com endpoint so images/reels cannot load.'
        : `R2 uploads succeed, but browsers cannot load ${confirmRes.url} (enable Public Access on your R2 bucket or fix R2_PUBLIC_URL).`,
      at: Date.now(),
    });
    return { ok: false, backend: 'r2', steps, publicUrl: confirmRes.url };
  }

  steps.push({
    key: 'public_read',
    label: 'Public browser display (images & reels)',
    status: 'ok',
    detail: 'Browser loaded the uploaded image from R2 successfully.',
  });

  // 7. Cleanup probe object
  try {
    await supabase.functions.invoke('r2-media', {
      body: { action: 'delete', urls: [confirmRes.url] },
    });
    steps.push({
      key: 'cleanup',
      label: 'Remove test file',
      status: 'ok',
      detail: 'Test file deleted from R2.',
    });
  } catch {
    steps.push({
      key: 'cleanup',
      label: 'Remove test file',
      status: 'skipped',
      detail: 'Could not auto-delete tiny 1x1 test image.',
    });
  }

  publishDiagnostic({
    ok: true,
    step: 'ok',
    code: 'r2_test_passed',
    message: 'All R2 checks passed (status, sign, PUT/CORS, confirm, public display).',
    at: Date.now(),
  });

  return {
    ok: true,
    backend: 'r2',
    steps,
    publicUrl: confirmRes.url,
  };
}

