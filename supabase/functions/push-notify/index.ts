// ============================================================================
// THEOPHILUX CONNECT - SUPABASE EDGE FUNCTION: push-notify
// Zero external dependencies (paste directly into Supabase Dashboard ->
// Edge Functions -> New Function "push-notify" -> Deploy, or deploy via CLI).
//
// Full RFC 8291 (aes128gcm) Web Push encryption + RFC 8292 (VAPID ES256) JWT
// implemented purely with Deno Web Crypto API.
//
// Required Secrets (Supabase -> Edge Functions -> Secrets):
//   VAPID_PUBLIC_KEY       (base64url 65-byte uncompressed P-256 public key)
//   VAPID_PRIVATE_KEY      (base64url 32-byte raw P-256 private scalar d)
//   VAPID_SUBJECT          (e.g. mailto:mogakatheophilus310@gmail.com)
//   PUSH_WEBHOOK_SECRET    (random secret matching push_dispatch_config)
//
// Auto-provided by Supabase Edge Functions:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
// ============================================================================

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-push-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const TEXT_ENCODER = new TextEncoder();

interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  type?: string;
  icon?: string;
  badge?: string;
  image?: string;
  badgeCount?: number;
  timestamp?: number;
}

interface SubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface UserSettingsRow {
  user_id: string;
  notify_likes?: boolean;
  notify_comments?: boolean;
  notify_follows?: boolean;
  notify_mentions?: boolean;
  notify_dares?: boolean;
  notify_messages?: boolean;
  notify_matches?: boolean;
  notify_tournaments?: boolean;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function b64uEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64uDecode(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.byteLength;
  }
  return out;
}

async function hmacSha256(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, data);
  return new Uint8Array(sig);
}

async function encryptWebPushPayload(
  payloadText: string,
  uaPublicKeyB64u: string,
  authSecretB64u: string
): Promise<Uint8Array> {
  const uaPubRaw = b64uDecode(uaPublicKeyB64u);
  const authSecret = b64uDecode(authSecretB64u);
  if (uaPubRaw.byteLength !== 65 || uaPubRaw[0] !== 0x04) {
    throw new Error('Invalid p256dh receiver public key');
  }
  if (authSecret.byteLength < 12) {
    throw new Error('Invalid auth secret');
  }

  const uaPubKey = await crypto.subtle.importKey(
    'raw',
    uaPubRaw,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const serverKeys = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const asPubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', serverKeys.publicKey));
  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaPubKey },
    serverKeys.privateKey,
    256
  );
  const ecdhSecret = new Uint8Array(sharedBits);

  const salt = crypto.getRandomValues(new Uint8Array(16));

  // RFC 8291 key schedule
  const prkKey = await hmacSha256(authSecret, ecdhSecret);
  const keyInfo = concatBytes(TEXT_ENCODER.encode('WebPush: info\0'), uaPubRaw, asPubRaw);
  const ikm = (await hmacSha256(prkKey, concatBytes(keyInfo, new Uint8Array([1])))).slice(0, 32);

  const prk = await hmacSha256(salt, ikm);
  const cek = (
    await hmacSha256(
      prk,
      concatBytes(TEXT_ENCODER.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1]))
    )
  ).slice(0, 16);
  const nonce = (
    await hmacSha256(
      prk,
      concatBytes(TEXT_ENCODER.encode('Content-Encoding: nonce\0'), new Uint8Array([1]))
    )
  ).slice(0, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  // Single final record delimiter 0x02 per RFC 8188
  const paddedPlaintext = concatBytes(TEXT_ENCODER.encode(payloadText), new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, paddedPlaintext)
  );

  // aes128gcm header: salt(16) || rs(4 BE) || idlen(1) || as_pub(65)
  const header = new Uint8Array(16 + 4 + 1 + asPubRaw.byteLength);
  header.set(salt, 0);
  const view = new DataView(header.buffer);
  view.setUint32(16, 4096, false);
  header[20] = asPubRaw.byteLength;
  header.set(asPubRaw, 21);

  return concatBytes(header, ciphertext);
}

let cachedVapidPrivateKey: CryptoKey | null = null;

async function getVapidSigningKey(publicKeyB64u: string, privateKeyB64u: string): Promise<CryptoKey> {
  if (cachedVapidPrivateKey) return cachedVapidPrivateKey;
  const pubRaw = b64uDecode(publicKeyB64u);
  if (pubRaw.byteLength !== 65 || pubRaw[0] !== 0x04) {
    throw new Error('VAPID_PUBLIC_KEY must be an uncompressed 65-byte P-256 key (base64url)');
  }
  const x = b64uEncode(pubRaw.slice(1, 33));
  const y = b64uEncode(pubRaw.slice(33, 65));

  cachedVapidPrivateKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x,
      y,
      d: privateKeyB64u,
      key_ops: ['sign'],
      ext: true,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  return cachedVapidPrivateKey;
}

async function buildVapidAuthHeader(
  endpoint: string,
  publicKeyB64u: string,
  privateKeyB64u: string,
  subject: string
): Promise<string> {
  const origin = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;

  const headerPart = b64uEncode(TEXT_ENCODER.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payloadPart = b64uEncode(
    TEXT_ENCODER.encode(JSON.stringify({ aud: origin, exp, sub: subject }))
  );
  const signingInput = `${headerPart}.${payloadPart}`;

  const key = await getVapidSigningKey(publicKeyB64u, privateKeyB64u);
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, TEXT_ENCODER.encode(signingInput))
  );

  const jwt = `${signingInput}.${b64uEncode(sig)}`;
  return `vapid t=${jwt}, k=${publicKeyB64u}`;
}

function isAllowedBySettings(notifType: string, settings?: UserSettingsRow): boolean {
  if (!settings) return true;
  switch (notifType) {
    case 'like':
    case 'comment_like':
      return settings.notify_likes !== false;
    case 'comment':
    case 'reply':
      return settings.notify_comments !== false;
    case 'follow':
    case 'follow_request':
    case 'follow_accepted':
      return settings.notify_follows !== false;
    case 'mention':
    case 'tag':
      return settings.notify_mentions !== false;
    case 'dare':
    case 'dare_submitted':
    case 'dare_approved':
    case 'dare_rejected':
    case 'dare_verify':
      return settings.notify_dares !== false;
    case 'message':
      return settings.notify_messages !== false;
    case 'dating_match':
      return settings.notify_matches !== false;
    case 'tournament':
      return settings.notify_tournaments !== false;
    case 'broadcast':
    case 'test':
    default:
      return true;
  }
}

async function supabaseRest(
  supabaseUrl: string,
  serviceKey: string,
  path: string,
  init?: RequestInit
): Promise<Response> {
  return fetch(`${supabaseUrl}${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
}

async function getAuthenticatedUserId(
  req: Request,
  supabaseUrl: string,
  serviceKey: string
): Promise<string | null> {
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: serviceKey,
      Authorization: authHeader,
    },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { id?: string };
  return data.id ?? null;
}

async function deliverToUsers(params: {
  supabaseUrl: string;
  serviceKey: string;
  vapidPublic: string;
  vapidPrivate: string;
  vapidSubject: string;
  userIds: string[];
  payload: PushPayload;
  ignoreSettings?: boolean;
}) {
  const uniqueIds = Array.from(new Set(params.userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { sent: 0, failed: 0, removed: 0 };

  const inList = `(${uniqueIds.map((id) => `"${id}"`).join(',')})`;

  // 1. Load device subscriptions & notification preferences in parallel
  const [subsRes, settingsRes] = await Promise.all([
    supabaseRest(
      params.supabaseUrl,
      params.serviceKey,
      `/rest/v1/push_subscriptions?user_id=in.${encodeURIComponent(inList)}&select=id,user_id,endpoint,p256dh,auth`
    ),
    params.ignoreSettings
      ? Promise.resolve(null)
      : supabaseRest(
          params.supabaseUrl,
          params.serviceKey,
          `/rest/v1/user_settings?user_id=in.${encodeURIComponent(inList)}&select=*`
        ),
  ]);

  if (!subsRes.ok) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const subs = (await subsRes.json()) as SubRow[];
  if (subs.length === 0) return { sent: 0, failed: 0, removed: 0 };

  const settingsMap = new Map<string, UserSettingsRow>();
  if (settingsRes && settingsRes.ok) {
    const rows = (await settingsRes.json()) as UserSettingsRow[];
    for (const r of rows) settingsMap.set(r.user_id, r);
  }

  const notifType = params.payload.type || 'general';
  const eligibleSubs = params.ignoreSettings
    ? subs
    : subs.filter((s) => isAllowedBySettings(notifType, settingsMap.get(s.user_id)));

  const bodyJson = JSON.stringify({
    title: params.payload.title || 'Theophilux Connect',
    body: params.payload.body || 'You have a new notification.',
    url: params.payload.url || '/notifications',
    tag: params.payload.tag || `tc-${notifType}`,
    type: notifType,
    icon: params.payload.icon || '/icons/icon-192.png',
    badge: params.payload.badge || '/icons/badge-72.png',
    ...(params.payload.image ? { image: params.payload.image } : {}),
    ...(typeof params.payload.badgeCount === 'number'
      ? { badgeCount: params.payload.badgeCount }
      : {}),
    timestamp: params.payload.timestamp || Date.now(),
  });

  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];

  await Promise.all(
    eligibleSubs.map(async (sub) => {
      try {
        const encrypted = await encryptWebPushPayload(bodyJson, sub.p256dh, sub.auth);
        const authorization = await buildVapidAuthHeader(
          sub.endpoint,
          params.vapidPublic,
          params.vapidPrivate,
          params.vapidSubject
        );

        const pushRes = await fetch(sub.endpoint, {
          method: 'POST',
          headers: {
            Authorization: authorization,
            'Content-Encoding': 'aes128gcm',
            'Content-Type': 'application/octet-stream',
            TTL: '86400',
            Urgency: 'high',
          },
          body: encrypted,
        });

        if (pushRes.ok || pushRes.status === 201) {
          sent += 1;
        } else if (pushRes.status === 404 || pushRes.status === 410) {
          expiredIds.push(sub.id);
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
    })
  );

  // Clean up dead/uninstalled browser subscriptions automatically
  if (expiredIds.length > 0) {
    const deadList = `(${expiredIds.map((id) => `"${id}"`).join(',')})`;
    await supabaseRest(
      params.supabaseUrl,
      params.serviceKey,
      `/rest/v1/push_subscriptions?id=in.${encodeURIComponent(deadList)}`,
      { method: 'DELETE' }
    ).catch(() => {});
  }

  return { sent, failed, removed: expiredIds.length };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/+$/, '') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() || '';
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')?.trim() || '';
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')?.trim() || '';
  const vapidSubject =
    Deno.env.get('VAPID_SUBJECT')?.trim() || 'mailto:mogakatheophilus310@gmail.com';
  const webhookSecret = Deno.env.get('PUSH_WEBHOOK_SECRET')?.trim() || '';

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const action = String(body.action ?? '').trim();

  // Public action: browser needs the public VAPID key to subscribe
  if (action === 'public_key') {
    if (!vapidPublic) {
      return json({ error: 'vapid_not_configured' }, 503);
    }
    return json({ publicKey: vapidPublic });
  }

  if (!supabaseUrl || !serviceKey || !vapidPublic || !vapidPrivate) {
    return json({ error: 'push_env_not_configured' }, 503);
  }

  // Test push: signed-in user sends a real push to their own devices
  if (action === 'test') {
    const uid = await getAuthenticatedUserId(req, supabaseUrl, serviceKey);
    if (!uid) return json({ error: 'unauthorized' }, 401);

    const result = await deliverToUsers({
      supabaseUrl,
      serviceKey,
      vapidPublic,
      vapidPrivate,
      vapidSubject,
      userIds: [uid],
      ignoreSettings: true,
      payload: {
        title: 'Theophilux Connect 🔔',
        body: 'Background push notifications are working! You’ll get alerts even when closed.',
        url: '/notifications',
        tag: 'tc-test',
        type: 'test',
      },
    });
    return json({ ok: true, ...result });
  }

  // Dispatch push: triggered strictly by Postgres webhook/trigger using PUSH_WEBHOOK_SECRET
  if (action === 'dispatch') {
    const suppliedSecret = req.headers.get('x-push-secret')?.trim() || '';
    if (!webhookSecret || suppliedSecret !== webhookSecret) {
      return json({ error: 'forbidden' }, 403);
    }

    const userIds = Array.isArray(body.user_ids)
      ? body.user_ids.map(String)
      : body.user_id
        ? [String(body.user_id)]
        : [];

    const payload: PushPayload = {
      title: String(body.title ?? 'Theophilux Connect').slice(0, 100),
      body: String(body.body ?? 'You have a new notification.').slice(0, 220),
      url: String(body.url ?? '/notifications').slice(0, 300),
      tag: String(body.tag ?? 'tc-general').slice(0, 80),
      type: String(body.type ?? 'general').slice(0, 40),
      icon: typeof body.icon === 'string' && body.icon.startsWith('http') ? body.icon : '/icons/icon-192.png',
      image: typeof body.image === 'string' && body.image.startsWith('http') ? body.image : undefined,
      timestamp: Date.now(),
    };

    const result = await deliverToUsers({
      supabaseUrl,
      serviceKey,
      vapidPublic,
      vapidPrivate,
      vapidSubject,
      userIds,
      payload,
    });

    return json({ ok: true, ...result });
  }

  return json({ error: 'unknown_action' }, 400);
});
