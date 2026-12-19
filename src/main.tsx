import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Upgrade any legacy hash links (e.g. /#/profile/123) into clean browser paths
// while leaving Supabase auth hash callbacks untouched.
if (typeof window !== 'undefined') {
  const { hash } = window.location;
  const isAuthHashCallback =
    hash.includes('access_token=') ||
    hash.includes('refresh_token=') ||
    hash.includes('type=recovery');

  if (!isAuthHashCallback && hash.startsWith('#/')) {
    const cleanPath = hash.slice(1);
    window.history.replaceState(null, '', cleanPath);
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
