const CACHE_NAME = 'tc-shell-v3';
const PUSH_ONLY_MODE =
  typeof self !== 'undefined' &&
  self.location &&
  self.location.search &&
  self.location.search.includes('mode=push');

const OFFLINE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Offline · Theophilux Connect</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #0B0B12;
        color: #F5F5FA;
        font-family: system-ui, -apple-system, sans-serif;
        padding: 24px;
        text-align: center;
      }
      .card {
        max-width: 340px;
        background: #15151F;
        border: 1px solid rgba(255,255,255,0.12);
        border-radius: 24px;
        padding: 28px 22px;
      }
      h1 { font-size: 20px; margin: 0 0 8px; }
      p { font-size: 14px; color: #9898B0; margin: 0 0 18px; line-height: 1.5; }
      button {
        border: 0;
        border-radius: 999px;
        padding: 12px 22px;
        font-size: 14px;
        font-weight: 700;
        color: #fff;
        background: linear-gradient(135deg, #7C3AED, #EC4899, #F59E0B);
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>You're offline 📡</h1>
      <p>Reconnect to keep vibing with your friends across Kenya.</p>
      <button onclick="window.location.reload()">Try again</button>
    </div>
  </body>
</html>`;

self.addEventListener('install', (event) => {
  if (PUSH_ONLY_MODE) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache
          .addAll([
            '/',
            '/index.html',
            '/manifest.webmanifest',
            '/icons/icon-192.png',
            '/icons/badge-72.png',
          ])
          .catch(() => {})
      )
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  if (PUSH_ONLY_MODE) {
    event.waitUntil(self.clients.claim());
    return;
  }
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

// ============================================================================
// REAL BACKGROUND WEB PUSH NOTIFICATIONS
// Fires even when the user has closed the tab / minimized the app!
// ============================================================================
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || 'Theophilux Connect';
  const body = payload.body || 'You have a new notification.';
  const rawUrl = typeof payload.url === 'string' && payload.url.length > 0 ? payload.url : '/notifications';
  const tag = payload.tag || 'tc-general';
  const icon = payload.icon || '/icons/icon-192.png';
  const badge = payload.badge || '/icons/badge-72.png';
  const image = typeof payload.image === 'string' && payload.image.startsWith('http') ? payload.image : undefined;

  const options = {
    body,
    icon,
    badge,
    tag,
    renotify: true,
    vibrate: [140, 60, 140],
    timestamp: payload.timestamp || Date.now(),
    data: {
      url: rawUrl,
      type: payload.type || 'general',
    },
    ...(image ? { image } : {}),
  };

  event.waitUntil(
    (async () => {
      // Optionally skip duplicate OS popups only when the user is actively viewing that exact chat room
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const activeChatMatch =
        payload.type === 'message' &&
        clientList.some((c) => {
          if (!c.focused || c.visibilityState !== 'visible') return false;
          try {
            const clientUrl = new URL(c.url);
            const cleanTarget = rawUrl.replace(/^\/?#/, '');
            return Boolean(cleanTarget) && `${clientUrl.pathname}${clientUrl.search}`.includes(cleanTarget);
          } catch {
            return false;
          }
        });

      if (activeChatMatch) {
        return;
      }

      // Update app-icon unread badge where supported (Android Chrome, Edge, desktop PWA)
      if (self.navigator && typeof self.navigator.setAppBadge === 'function' && typeof payload.badgeCount === 'number') {
        try {
          if (payload.badgeCount > 0) {
            await self.navigator.setAppBadge(payload.badgeCount);
          } else {
            await self.navigator.clearAppBadge();
          }
        } catch {
          // ignore unsupported badge errors
        }
      }

      await self.registration.showNotification(title, options);
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawTarget = (event.notification.data && event.notification.data.url) || '/notifications';
  // Clean BrowserRouter paths
  const cleanedTarget = rawTarget.startsWith('http')
    ? rawTarget
    : rawTarget.replace(/^\/?#/, '');
  const normalizedPath = cleanedTarget.startsWith('http')
    ? cleanedTarget
    : cleanedTarget.startsWith('/')
      ? cleanedTarget
      : `/${cleanedTarget}`;

  const fullUrl = new URL(normalizedPath, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientsList) {
        try {
          if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
            await client.focus();
            if ('navigate' in client) {
              await client.navigate(fullUrl);
            } else {
              client.postMessage({ type: 'tc:open-route', url: rawTarget });
            }
            return;
          }
        } catch {
          // try next client
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(fullUrl);
      }
    })()
  );
});

// Tell any open tab to refresh its push subscription if the browser rotated keys
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        client.postMessage({ type: 'tc:push-resubscribe' });
      }
    })
  );
});

self.addEventListener('fetch', (event) => {
  if (PUSH_ONLY_MODE) return;

  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  // Never cache or intercept Supabase API / Auth / Storage / Functions calls
  if (
    url.hostname.includes('supabase.co') ||
    url.pathname.startsWith('/rest/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/storage/') ||
    url.pathname.startsWith('/functions/')
  ) {
    return;
  }

  // Navigation requests: network-first, fallback to cached shell or friendly offline HTML
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match('/index.html').then(
            (cached) =>
              cached ||
              new Response(OFFLINE_HTML, {
                status: 503,
                headers: { 'Content-Type': 'text/html; charset=utf-8' },
              })
          )
        )
    );
    return;
  }

  // App shell static assets & fonts
  const isStaticAsset =
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/icons/') ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.woff2') ||
      url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.jpg') ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.webmanifest'));

  const isGoogleFont =
    url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

  if (isStaticAsset || isGoogleFont) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkPromise = fetch(req)
          .then((res) => {
            if (res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});
