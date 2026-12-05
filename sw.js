const CACHE_NAME = 'ironlog-v63';

const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './style.css',
    './js/app.js',
    './js/store.js',
    './body_diagram.svg',
    './img/character_body.png',
    './img/icon-192.png',
    './img/icon-512.png',
    './img/apple-touch-icon.png',
    './manifest.json'
];

// Install Event: Cache core assets
self.addEventListener('install', event => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                const requests = ASSETS_TO_CACHE.map(url => new Request(url, { cache: 'reload' }));
                return cache.addAll(requests);
            })
    );
});

// Activate Event: Clean up old caches
self.addEventListener('activate', event => {
    const cacheWhitelist = [CACHE_NAME];
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (!cacheWhitelist.includes(cacheName)) {
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

// Listen for skipWaiting message from update button
self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

// Fetch Event: Stale-While-Revalidate for local assets
self.addEventListener('fetch', event => {
    const isLocal = ASSETS_TO_CACHE.some(asset => event.request.url.includes(asset.replace('./', '')));

    if (isLocal) {
        event.respondWith(
            caches.open(CACHE_NAME).then(cache => {
                return cache.match(event.request).then(cachedResponse => {
                    const fetchedResponse = fetch(event.request).then(networkResponse => {
                        cache.put(event.request, networkResponse.clone());
                        return networkResponse;
                    }).catch(() => cachedResponse);
                    return cachedResponse || fetchedResponse;
                });
            })
        );
    } else {
        event.respondWith(
            caches.match(event.request).then(response => {
                return response || fetch(event.request);
            })
        );
    }
});
