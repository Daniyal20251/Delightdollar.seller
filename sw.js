// Delightpk Seller - Service Worker
const CACHE_NAME = 'delightpk-seller-v3';
const OFFLINE_URL = '/offline.html';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/offline.html',
  '/icon-192.png',
  '/notifications.js'
];

// Install
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(PRECACHE_URLS).catch(() => Promise.resolve());
    })
  );
  self.skipWaiting();
});

// Activate - clean old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch - network first, cache fallback
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  // Do not cache API calls
  if (event.request.url.includes('/api/') || event.request.url.includes('firebase')) return;
  // Never cache cross-origin requests (backend API data, CDNs): avoids stale orders/chats
  if (new URL(event.request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => {
        return caches.match(event.request).then(cached => {
          return cached || caches.match(OFFLINE_URL);
        });
      })
  );
});

// Push Notifications (sent by the server when a new order is placed)
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  const title = data.title || 'Delightpk Seller';
  const options = {
    body: data.body || 'You have received a new order.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'delightpk',      // same order do baar na dikhe
    renotify: true,
    vibrate: [200, 100, 200, 100, 300],
    requireInteraction: true,          // stays visible until the seller acts on it
    data: { url: data.url || '/sellerOrders.html' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// Notification par tap: app khulay ya pehle se khuli ho to usi ko aage lao
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data.url || '/sellerOrders.html', self.location.origin).href;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if ('focus' in c) { c.navigate(target); return c.focus(); }
      }
      return clients.openWindow(target);
    })
  );
});
