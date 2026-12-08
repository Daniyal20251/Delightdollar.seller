// Delight Seller - Service Worker
const CACHE_NAME = 'delight-seller-v4';
const OFFLINE_URL = '/offline.html';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/dashboard.html',
  '/delight.css',
  '/delight.js',
  '/auth.css',
  '/login.html',
  '/Delight icons/Logo.png',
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
  const title = data.title || 'Delight Seller';
  const options = {
    body: data.body || 'You have a new order!',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'delightpk',      // avoid duplicate notifications for the same order
    renotify: true,
    vibrate: [200, 100, 200, 100, 300],
    requireInteraction: true,          // stays until the seller sees it
    data: { url: data.url || '/sellerOrders.html' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// On notification tap: open the app, or focus it if it is already open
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
