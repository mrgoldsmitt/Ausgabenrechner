const CACHE_NAME = 'ausgabenrechner-v1.8.0';

const PRECACHE_ASSETS = [
    '/',
    '/style.css',
    '/themes.css',
    '/app.js',
    '/crypto-sync.js',
    '/manifest.webmanifest',
    '/icon.svg',
    '/icon-192.png',
    '/icon-512.png',
    '/changelog',
    '/impressum'
];

// Install: Pre-cache static shell (clean, non-redirected URLs)
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return Promise.all(
                PRECACHE_ASSETS.map((url) =>
                    fetch(url, { redirect: 'follow' }).then((resp) => {
                        if (resp && resp.status === 200 && !resp.redirected) {
                            return cache.put(url, resp);
                        }
                        if (resp && resp.ok) {
                            // Redirected response in a clean copy without redirected flag
                            return resp.blob().then((body) => {
                                const cleanResp = new Response(body, {
                                    status: 200,
                                    statusText: 'OK',
                                    headers: resp.headers
                                });
                                return cache.put(url, cleanResp);
                            });
                        }
                    }).catch(() => {})
                )
            );
        }).then(() => self.skipWaiting())
    );
});

// Activate: Clean up old caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
            );
        }).then(() => self.clients.claim())
    );
});

// Normalize clean HTML URLs so /impressum.html maps to /impressum in cache
function normalizeCacheUrl(url) {
    const clean = new URL(url.href);
    if (clean.pathname === '/index.html') clean.pathname = '/';
    if (clean.pathname === '/impressum.html') clean.pathname = '/impressum';
    if (clean.pathname === '/changelog.html') clean.pathname = '/changelog';
    return clean.pathname + clean.search;
}

// Fetch: Network-only for /api/, Stale-While-Revalidate for static assets
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Pass all /api/ requests directly to network (no caching for live DB / auth)
    if (url.pathname.startsWith('/api/')) {
        return;
    }

    // Only handle GET requests from same origin
    if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
        return;
    }

    // For HTML navigations to legacy .html paths, let clean URL handle it
    if (event.request.mode === 'navigate') {
        const normalizedPath = normalizeCacheUrl(url);
        event.respondWith(
            caches.match(normalizedPath).then((cachedResponse) => {
                const fetchPromise = fetch(normalizedPath, { redirect: 'follow' }).then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
                        const responseToCache = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => {
                            cache.put(normalizedPath, responseToCache);
                        });
                    }
                    return networkResponse;
                }).catch(() => cachedResponse || caches.match('/'));

                return cachedResponse || fetchPromise;
            })
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then((cachedResponse) => {
            const fetchPromise = fetch(event.request).then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
                    const responseToCache = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(event.request, responseToCache);
                    });
                }
                return networkResponse;
            }).catch(() => cachedResponse);

            return cachedResponse || fetchPromise;
        })
    );
});
