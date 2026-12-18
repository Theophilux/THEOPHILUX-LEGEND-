import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Bridge path-based deep links (e.g. /home, /profile/123) into HashRouter so
// browser refreshes never hit a missing page on static/Cloud Run hosting.
if (typeof window !== 'undefined') {
  const { pathname, search, hash } = window.location;
  const isAuthHashCallback =
    hash.includes('access_token=') ||
    hash.includes('refresh_token=') ||
    hash.includes('type=recovery');

  if (!isAuthHashCallback && pathname && pathname !== '/' && (!hash || !hash.startsWith('#/'))) {
    window.history.replaceState(null, '', `/#${pathname}${search}`);
  }

  if ('serviceWorker' in navigator) {
    if (!import.meta.env.PROD) {
      // Ensure any previously installed caching SW never intercepts Vite dev preview requests,
      // while preserving push-only SW registrations used for testing notifications.
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(
            registrations
              .filter((reg) => {
                const scriptUrl = reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || '';
                return !scriptUrl.includes('mode=push');
              })
              .map((reg) => reg.unregister())
          )
        )
        .catch(() => {});
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(keys.filter((k) => k.startsWith('tc-')).map((k) => caches.delete(k)))
          )
          .catch(() => {});
      }
    } else {
      window.addEventListener('load', () => {
        const hadController = Boolean(navigator.serviceWorker.controller);
        let userAcceptedUpdate = false;
        let refreshing = false;

        window.addEventListener('tc:sw-accept-update', () => {
          userAcceptedUpdate = true;
        });

        navigator.serviceWorker
          .register('/sw.js')
          .then((registration) => {
            const notifyUpdate = (worker: ServiceWorker | null) => {
              if (!worker) return;
              window.dispatchEvent(new CustomEvent('tc:sw-update', { detail: { worker } }));
            };

            if (registration.waiting) {
              notifyUpdate(registration.waiting);
            }

            registration.addEventListener('updatefound', () => {
              const installing = registration.installing;
              if (!installing) return;
              installing.addEventListener('statechange', () => {
                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                  notifyUpdate(installing);
                }
              });
            });
          })
          .catch(() => {});

        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (!hadController || !userAcceptedUpdate || refreshing) return;
          refreshing = true;
          window.location.reload();
        });
      });
    }
  }
}

createRoot(document.getElementById('root')!).render(<App />);
