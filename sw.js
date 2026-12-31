const APP_VERSION = '1.9.2';
const CACHE_NAME = `ausgabenrechner-v${APP_VERSION}`;

const PRECACHE_ASSETS = [
    '/',
    '/style.css',
    '/themes.css',
    '/app.js',
    '/crypto-sync.js',
    `/style.css?v=${APP_VERSION}`,
    `/themes.css?v=${APP_VERSION}`,
    `/app.js?v=${APP_VERSION}`,
    `/crypto-sync.js?v=${APP_VERSION}`,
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

// Match exact request first, falling back to ignoreSearch for versioned static assets
function matchCachedAsset(request) {
    return caches.match(request).then((exact) => {
        if (exact) return exact;
        return caches.match(request, { ignoreSearch: true });
    });
}

// Fetch: Network-only for /api/, instant shell (Stale-While-Revalidate) for static assets
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Pass all /api/ requests directly to network (live server data & auth, never cached)
    if (url.pathname.startsWith('/api/')) {
        return;
    }

    // Only handle GET requests from same origin
    if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
        return;
    }

    // HTML navigations: serve cached shell immediately, update in background (offline falls back to cached '/')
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

    // Static assets (CSS, JS, icons, manifest): instant from cache, revalidate in background
    event.respondWith(
        matchCachedAsset(event.request).then((cachedResponse) => {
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
