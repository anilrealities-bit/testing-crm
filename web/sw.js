// Bombay Nest Realities CRM - Service Worker for iPhone Safari PWA
const CACHE_NAME = 'bombay-nest-crm-v7-notification-recovery';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/data_properties.js',
  '/manifest.json',
  '/bnr-notification-recovery.js',
  '/assets/aistudio/WhatsApp_Image_2026-10-29_at_1.01.14_AM_6f200bbe.jpeg',
  '/assets/aistudio/bnr_direct_owner_card.jpeg',
  '/assets/aistudio/bnr_broker_property_card.jpeg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch((err) => {
        console.warn('PWA Cache prefetch skipped for some assets:', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Network first with no-store for fresh CRM updates, fallback to cache if offline
  if (event.request.method !== 'GET') return;

  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then((networkResponse) => {
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request);
      })
  );
});


self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) {}
  const title = String(payload.title || 'Bombay Nest Realities');
  const options = {
    body: String(payload.body || 'You have a new CRM notification.'),
    icon: '/assets/aistudio/WhatsApp_Image_2026-10-29_at_1.01.14_AM_6f200bbe.jpeg',
    badge: '/assets/aistudio/WhatsApp_Image_2026-10-29_at_1.01.14_AM_6f200bbe.jpeg',
    tag: String(payload.tag || payload.notificationId || 'bnr-notification'),
    data: { url: String(payload.url || '/'), notificationId: payload.notificationId || null },
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data && event.notification.data.url || '/', self.location.origin).href;
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        client.navigate(target);
        return client.focus();
      }
    }
    return clients.openWindow(target);
  }));
});
