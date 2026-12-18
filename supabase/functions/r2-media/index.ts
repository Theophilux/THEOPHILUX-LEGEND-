// ============================================================================
// THEOPHILUX CONNECT - SUPABASE EDGE FUNCTION: r2-media
// Zero external dependencies (paste directly into Supabase Dashboard ->
// Edge Functions -> New Function "r2-media" -> Deploy, or deploy via CLI).
//
// Required Secrets (Supabase -> Edge Functions -> Secrets):
//   R2_ACCOUNT_ID          (Cloudflare Account ID)
//   R2_ACCESS_KEY_ID       (R2 API Token Access Key ID - Object Read & Write)
//   R2_SECRET_ACCESS_KEY   (R2 API Token Secret Access Key)
//   R2_BUCKET              (or R2_BUCKET_NAME)
//   R2_PUBLIC_URL          (e.g. https://pub-xxxx.r2.dev or https://media.yourdomain.com)
//
// Optional Secrets:
//   R2_ENABLED             ("true" by default when secrets exist; set "false" to disable)
//   R2_ENDPOINT            (override endpoint, e.g. EU jurisdiction)
//   R2_IMAGE_MB            (default 10)
//   R2_VIDEO_MB            (default 25)
//   R2_AUDIO_MB            (default 10)
// ============================================================================

const FOUNDER_EMAIL = 'mogakatheophilus310@gmail.com';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALLOWED_KINDS = new Set([
  'post_media',
  'story_media',
  'chat_media',
  'voice',
  'proof',
  'dating_photo',
  'class_cover',
]);

const ALLOWED_CONTENT_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mp4': 'm4a',
  'audio/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function getEnv(...names: string[]): string {
  for (const name of names) {
    const val = Deno.env.get(name)?.trim();
    if (val) return val;
  }
  return '';
}

function getEnvWithSource(...names: string[]): { value: string; source: string } {
  for (const name of names) {
    const val = Deno.env.get(name)?.trim();
    if (val) return { value: val, source: name };
  }
  return { value: '', source: '' };
}

function readConfig() {
  const accountIdRaw = getEnv('R2_ACCOUNT_ID', 'CLOUDFLARE_ACCOUNT_ID');
  const accessKeyId = getEnv('R2_ACCESS_KEY_ID', 'CLOUDFLARE_R2_ACCESS_KEY_ID');
  const secretAccessKey = getEnv('R2_SECRET_ACCESS_KEY', 'CLOUDFLARE_R2_SECRET_ACCESS_KEY');
  const bucket = getEnv('R2_BUCKET', 'R2_BUCKET_NAME');
  const publicBaseEnv = getEnvWithSource('R2_PUBLIC_BASE_URL', 'R2_PUBLIC_URL', 'R2_CUSTOM_DOMAIN');
  const publicUrlRaw = publicBaseEnv.value;
  const publicUrlSource = publicBaseEnv.source;
  const rawBaseUrl = Deno.env.get('R2_PUBLIC_BASE_URL')?.trim().replace(/\/+$/, '') || '';
  const rawPublicUrl = Deno.env.get('R2_PUBLIC_URL')?.trim().replace(/\/+$/, '') || '';
  const publicUrlMismatch = Boolean(rawBaseUrl && rawPublicUrl && rawBaseUrl.toLowerCase() !== rawPublicUrl.toLowerCase());
  const endpointOverride = getEnv('R2_ENDPOINT', 'CLOUDFLARE_R2_ENDPOINT');
  const enabledFlag = getEnv('R2_ENABLED').toLowerCase();

  const imageMB = Math.max(1, Number(getEnv('R2_IMAGE_MB')) || 10);
  const videoMB = Math.max(1, Number(getEnv('R2_VIDEO_MB')) || 25);
  const audioMB = Math.max(1, Number(getEnv('R2_AUDIO_MB')) || 10);
  const limits = { imageMB, videoMB, audioMB };

  const missing: string[] = [];
  if (!accountIdRaw && !endpointOverride) missing.push('R2_ACCOUNT_ID');
  if (!accessKeyId) missing.push('R2_ACCESS_KEY_ID');
  if (!secretAccessKey) missing.push('R2_SECRET_ACCESS_KEY');
  if (!bucket) missing.push('R2_BUCKET');
  if (!publicUrlRaw) missing.push('R2_PUBLIC_URL');

  let accountId = accountIdRaw;
  let endpointHost = '';
  if (endpointOverride) {
    try {
      endpointHost = new URL(
        endpointOverride.startsWith('http') ? endpointOverride : `https://${endpointOverride}`
      ).host;
    } catch {
      endpointHost = endpointOverride.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    }
  } else if (accountIdRaw.startsWith('http')) {
    try {
      endpointHost = new URL(accountIdRaw).host;
      accountId = endpointHost.split('.')[0] || accountIdRaw;
    } catch {
      endpointHost = `${accountIdRaw}.r2.cloudflarestorage.com`;
    }
  } else if (accountIdRaw) {
    endpointHost = `${accountIdRaw}.r2.cloudflarestorage.com`;
  }

  let publicUrl = publicUrlRaw.replace(/\/+$/, '');
  if (publicUrl && !/^https?:\/\//i.test(publicUrl)) {
    publicUrl = `https://${publicUrl}`;
  }
  // Common misconfiguration: appending /<bucket> onto an r2.dev public URL causes 404s
  if (bucket && publicUrl.toLowerCase().includes('.r2.dev/')) {
    const suffix = `/${bucket}`;
    if (publicUrl.toLowerCase().endsWith(suffix.toLowerCase())) {
      publicUrl = publicUrl.slice(0, -suffix.length);
    }
  }
  const invalidPublicUrl = publicUrl.toLowerCase().includes('.r2.cloudflarestorage.com');
  let publicUrlHost = '';
  if (publicUrl) {
    try {
      publicUrlHost = new URL(publicUrl).host;
    } catch {
      publicUrlHost = publicUrl.replace(/^https?:\/\//i, '').split('/')[0] || '';
    }
  }

  const disabled = enabledFlag === 'false' || enabledFlag === '0' || enabledFlag === 'off';

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicUrl,
    publicUrlHost,
    publicUrlSource,
    publicUrlMismatch,
    endpointHost,
    limits,
    missing,
    disabled,
    invalidPublicUrl,
    ready: !disabled && !invalidPublicUrl && missing.length === 0 && Boolean(endpointHost),
  };
}

// ---------- Pure Web Crypto AWS SigV4 helpers ----------
const encoder = new TextEncoder();

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return toHex(digest);
}

async function hmacRaw(key: ArrayBuffer | Uint8Array | string, data: string): Promise<ArrayBuffer> {
  const keyBytes =
    typeof key === 'string'
      ? encoder.encode(key)
      : key instanceof Uint8Array
      ? key
      : new Uint8Array(key);
  const keyBuffer = new ArrayBuffer(keyBytes.byteLength);
  new Uint8Array(keyBuffer).set(keyBytes);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data));
}

async function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region = 'auto',
  service = 's3'
): Promise<ArrayBuffer> {
  const kDate = await hmacRaw(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = await hmacRaw(kDate, region);
  const kService = await hmacRaw(kRegion, service);
  return hmacRaw(kService, 'aws4_request');
}

function getAmzTimestamps(now = new Date()): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) =>
    '%' + c.charCodeAt(0).toString(16).toUpperCase()
  );
}

function encodeKeyPath(key: string): string {
  return key.split('/').map(encodeRfc3986).join('/');
}

async function presignPutUrl(
  cfg: ReturnType<typeof readConfig>,
  key: string,
  expiresInSec = 300
): Promise<string> {
  const region = 'auto';
  const service = 's3';
  const { amzDate, dateStamp } = getAmzTimestamps();
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const canonicalUri = `/${encodeRfc3986(cfg.bucket)}/${encodeKeyPath(key)}`;

  // Sign only `host` so browsers setting Content-Type never trigger SignatureDoesNotMatch
  const params: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expiresInSec)],
    ['X-Amz-SignedHeaders', 'host'],
  ];
  params.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalQuery = params
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalHeaders = `host:${cfg.endpointHost}\n`;
  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = await deriveSigningKey(cfg.secretAccessKey, dateStamp, region, service);
  const signature = toHex(await hmacRaw(signingKey, stringToSign));

  return `https://${cfg.endpointHost}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

async function signedS3Request(
  cfg: ReturnType<typeof readConfig>,
  method: 'HEAD' | 'DELETE' | 'GET',
  key: string,
  queryParams: Record<string, string> = {}
): Promise<Response> {
  const region = 'auto';
  const service = 's3';
  const { amzDate, dateStamp } = getAmzTimestamps();
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const canonicalUri = key
    ? `/${encodeRfc3986(cfg.bucket)}/${encodeKeyPath(key)}`
    : `/${encodeRfc3986(cfg.bucket)}`;

  const qEntries = Object.entries(queryParams).sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuery = qEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const payloadHash = await sha256Hex('');
  const canonicalHeaders =
    `host:${cfg.endpointHost}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = await deriveSigningKey(cfg.secretAccessKey, dateStamp, region, service);
  const signature = toHex(await hmacRaw(signingKey, stringToSign));
  const authorization =
    `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const url = `https://${cfg.endpointHost}${canonicalUri}${canonicalQuery ? `?${canonicalQuery}` : ''}`;
  return fetch(url, {
    method,
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
  });
}

// ---------- Auth verification via Supabase Auth REST ----------
async function verifyAuthUser(req: Request): Promise<{ id: string; email: string } | null> {
  const authHeader = req.headers.get('Authorization') || req.headers.get('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;

  const supabaseUrl = getEnv('SUPABASE_URL').replace(/\/+$/, '');
  const apiKey = getEnv('SUPABASE_ANON_KEY') || getEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !apiKey) return null;

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        apikey: apiKey,
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string; email?: string };
    if (!data?.id) return null;
    return { id: String(data.id), email: String(data.email || '').toLowerCase() };
  } catch {
    return null;
  }
}

function maxMBForContentType(contentType: string, limits: { imageMB: number; videoMB: number; audioMB: number }): number {
  if (contentType.startsWith('video/')) return limits.videoMB;
  if (contentType.startsWith('audio/')) return limits.audioMB;
  return limits.imageMB;
}

function extractKeyFromPublicUrl(publicUrl: string, rawUrl: string): string | null {
  if (!rawUrl || !publicUrl) return null;
  const base = publicUrl.replace(/\/+$/, '') + '/';
  if (!rawUrl.startsWith(base)) return null;
  const key = rawUrl.slice(base.length).split('?')[0].split('#')[0];
  return key || null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'bad_request', message: 'Invalid JSON body' }, 400);
  }

  const action = String(body.action || '').trim();
  const cfg = readConfig();

  // 1. STATUS — works cleanly so client/admin can diagnose missing secrets immediately
  if (action === 'status') {
    if (cfg.disabled) {
      return json({
        backend: 'supabase',
        limits: cfg.limits,
        reason: 'r2_disabled',
        message: 'R2_ENABLED is set to false.',
      });
    }
    if (cfg.missing.length > 0) {
      return json({
        backend: 'supabase',
        limits: cfg.limits,
        reason: 'setup_incomplete',
        missing: cfg.missing,
        message: `Missing Edge Function secrets: ${cfg.missing.join(', ')}`,
      });
    }
    if (cfg.invalidPublicUrl) {
      return json({
        backend: 'supabase',
        limits: cfg.limits,
        reason: 'invalid_public_url',
        message:
          'R2_PUBLIC_URL is set to the private r2.cloudflarestorage.com API endpoint. Use your public https://pub-xxxx.r2.dev URL or Custom Domain instead.',
      });
    }
    return json({
      backend: 'r2',
      limits: cfg.limits,
      publicUrlHost: cfg.publicUrlHost,
      publicUrlSource: cfg.publicUrlSource,
      publicUrlMismatch: cfg.publicUrlMismatch,
    });
  }

  // All remaining actions require a valid authenticated user
  const user = await verifyAuthUser(req);
  if (!user) {
    return json({ error: 'unauthorized', message: 'Please log in again.' }, 401);
  }

  if (cfg.disabled) {
    return json({ error: 'r2_disabled' }, 503);
  }
  if (cfg.missing.length > 0) {
    return json(
      {
        error: 'setup_incomplete',
        missing: cfg.missing,
        message: `Missing Edge Function secrets: ${cfg.missing.join(', ')}`,
      },
      503
    );
  }

  // 2. SIGN_UPLOAD
  if (action === 'sign_upload') {
    const kind = String(body.kind || '').trim();
    const contentType = String(body.contentType || '').split(';')[0].trim().toLowerCase();
    const size = Number(body.size);

    if (!ALLOWED_KINDS.has(kind) || !ALLOWED_CONTENT_TYPES[contentType] || !Number.isFinite(size) || size <= 0) {
      return json({ error: 'bad_request', message: 'Invalid kind, contentType, or size.' }, 400);
    }
    if (kind === 'chat_media' && !contentType.startsWith('image/')) {
      return json({ error: 'bad_request', message: 'chat_media allows images only.' }, 400);
    }

    const maxMB = maxMBForContentType(contentType, cfg.limits);
    if (size > maxMB * 1024 * 1024) {
      return json({ error: 'too_big', maxMB }, 413);
    }

    const ext = ALLOWED_CONTENT_TYPES[contentType];
    const rand = crypto.randomUUID().slice(0, 8);
    const key = `${kind}/${user.id}/${Date.now()}-${rand}.${ext}`;
    const expiresInSec = 300;
    const uploadUrl = await presignPutUrl(cfg, key, expiresInSec);
    const publicUrl = `${cfg.publicUrl}/${key}`;

    return json({
      key,
      uploadUrl,
      contentType,
      publicUrl,
      expiresInSec,
    });
  }

  // 3. CONFIRM
  if (action === 'confirm') {
    const key = String(body.key || '').trim();
    if (!key || key.includes('..')) {
      return json({ error: 'bad_request' }, 400);
    }

    const parts = key.split('/');
    const isOwner = parts.length >= 3 && parts[1] === user.id;
    const isFounder = user.email === FOUNDER_EMAIL;
    if (!isOwner && !isFounder) {
      return json({ error: 'unauthorized' }, 403);
    }

    const headRes = await signedS3Request(cfg, 'HEAD', key);
    if (headRes.status === 404) {
      return json({ error: 'not_uploaded' }, 404);
    }
    if (!headRes.ok) {
      return json(
        { error: 'storage_unavailable', message: `R2 HEAD failed with HTTP ${headRes.status}` },
        502
      );
    }

    const size = Number(headRes.headers.get('content-length') || 0);
    const mime = (headRes.headers.get('content-type') || 'application/octet-stream').toLowerCase();
    const maxMB = maxMBForContentType(mime, cfg.limits);
    if (size > maxMB * 1024 * 1024) {
      await signedS3Request(cfg, 'DELETE', key).catch(() => {});
      return json({ error: 'too_big', maxMB }, 413);
    }

    const finalUrl = `${cfg.publicUrl}/${key}`;
    try {
      const pubCheck = await fetch(finalUrl, { method: 'HEAD' });
      if (pubCheck.status >= 400) {
        return json(
          {
            error: 'public_url_unreachable',
            statusCode: pubCheck.status,
            message: `Uploaded to R2 bucket "${cfg.bucket}", but ${cfg.publicUrl} (from ${cfg.publicUrlSource || 'R2_PUBLIC_URL'}) returned HTTP ${pubCheck.status}. Check that your Cloudflare Worker binding or ${cfg.publicUrlSource || 'R2_PUBLIC_URL'} points to "${cfg.bucket}".`,
          },
          502
        );
      }
    } catch {
      // ignore transient network failures on optional public HEAD probe
    }

    return json({
      url: finalUrl,
      size,
    });
  }

  // 4. DELETE
  if (action === 'delete') {
    const urls = Array.isArray(body.urls) ? body.urls.map(String) : [];
    const isFounder = user.email === FOUNDER_EMAIL;
    let deleted = 0;

    for (const rawUrl of urls.slice(0, 50)) {
      const key = extractKeyFromPublicUrl(cfg.publicUrl, rawUrl);
      if (!key) continue;
      const parts = key.split('/');
      const isOwner = parts.length >= 3 && parts[1] === user.id;
      if (!isOwner && !isFounder) continue;

      try {
        const delRes = await signedS3Request(cfg, 'DELETE', key);
        if (delRes.ok || delRes.status === 204 || delRes.status === 404) {
          deleted += 1;
        }
      } catch {
        // ignore individual delete errors
      }
    }

    return json({ deleted });
  }

  // 5. SWEEP (Founder admin only — cleans up objects under pending/ older than 24h)
  if (action === 'sweep') {
    if (user.email !== FOUNDER_EMAIL) {
      return json({ error: 'unauthorized' }, 403);
    }

    let swept = 0;
    try {
      const listRes = await signedS3Request(cfg, 'GET', '', {
        'list-type': '2',
        prefix: 'pending/',
      });
      if (listRes.ok) {
        const xml = await listRes.text();
        const cutoff = Date.now() - 24 * 60 * 60 * 1000;
        const blocks = xml.match(/<Contents>[\s\S]*?<\/Contents>/g) || [];
        for (const block of blocks) {
          const keyMatch = block.match(/<Key>([^<]+)<\/Key>/);
          const dateMatch = block.match(/<LastModified>([^<]+)<\/LastModified>/);
          if (!keyMatch || !dateMatch) continue;
          const modifiedMs = Date.parse(dateMatch[1]);
          if (Number.isFinite(modifiedMs) && modifiedMs < cutoff) {
            const delRes = await signedS3Request(cfg, 'DELETE', keyMatch[1]);
            if (delRes.ok || delRes.status === 204) swept += 1;
          }
        }
      }
    } catch {
      // safe no-op
    }

    return json({ swept });
  }

  return json({ error: 'bad_request', message: `Unknown action: ${action}` }, 400);
});
