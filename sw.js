// StroyGo Service Worker v1.0
const CACHE_NAME = 'stroygo-v1';
const OFFLINE_URL = './index.html';

// Файлы для кэширования при установке
const PRECACHE_URLS = [
  './index.html',
  './manifest.json',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css',
  'https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,300..800&display=swap'
];

// ========== УСТАНОВКА ==========
self.addEventListener('install', event => {
  console.log('[SW] Installing StroyGo PWA...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[SW] Caching app shell');
        return cache.addAll(PRECACHE_URLS).catch(err => {
          console.log('[SW] Cache addAll error (некритично):', err);
        });
      })
      .then(() => self.skipWaiting())
  );
});

// ========== АКТИВАЦИЯ ==========
self.addEventListener('activate', event => {
  console.log('[SW] Activating StroyGo PWA...');
  
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames
          .filter(name => name !== CACHE_NAME)
          .map(name => {
            console.log('[SW] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    }).then(() => self.clients.claim())
  );
});

// ========== FETCH (перехват запросов) ==========
self.addEventListener('fetch', event => {
  // Только GET запросы
  if (event.request.method !== 'GET') return;
  
  // Не перехватываем запросы к Telegram API и серверу
  if (event.request.url.includes('api.telegram.org') ||
      event.request.url.includes('railway.app') ||
      event.request.url.includes('supabase.co')) {
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then(cachedResponse => {
        if (cachedResponse) {
          // Есть в кэше — отдаём из кэша, но обновляем в фоне
          fetch(event.request).then(freshResponse => {
            if (freshResponse && freshResponse.ok) {
              caches.open(CACHE_NAME).then(cache => {
                cache.put(event.request, freshResponse.clone());
              });
            }
          }).catch(() => {});
          return cachedResponse;
        }

        // Нет в кэше — загружаем из сети
        return fetch(event.request)
          .then(response => {
            if (!response || response.status !== 200 || response.type === 'opaque') {
              return response;
            }
            // Кэшируем новый ресурс
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, responseToCache);
            });
            return response;
          })
          .catch(() => {
            // Нет интернета — показываем офлайн страницу
            if (event.request.destination === 'document') {
              return caches.match(OFFLINE_URL);
            }
          });
      })
  );
});

// ========== PUSH УВЕДОМЛЕНИЯ ==========
self.addEventListener('push', event => {
  console.log('[SW] Push received');
  
  let data = {
    title: 'StroyGo',
    body: 'Обновление по вашему заказу',
    icon: './icons/icon-192.png',
    badge: './icons/icon-72.png',
    tag: 'stroygo-order',
    data: { url: '/' }
  };

  try {
    data = { ...data, ...event.data.json() };
  } catch(e) {}

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon,
      badge: data.badge,
      tag: data.tag,
      vibrate: [200, 100, 200],
      data: data.data,
      actions: [
        { action: 'track', title: '📦 Отследить заказ' },
        { action: 'close', title: 'Закрыть' }
      ]
    })
  );
});

// Клик по уведомлению
self.addEventListener('notificationclick', event => {
  event.notification.close();
  
  if (event.action === 'track') {
    const orderUrl = event.notification.data?.orderUrl || '/';
    event.waitUntil(clients.openWindow(orderUrl));
  } else {
    event.waitUntil(clients.openWindow('/'));
  }
});

console.log('[SW] StroyGo Service Worker loaded ✅');
