// Bible Search App Service Worker
// Network-first for app files, cache-first for static assets

const CACHE_VERSION = 'resurrection-bible-v5';
const ASSETS_TO_CACHE = [
    '/',
    '/index.html',
    '/styles.css',
    '/app.js',
    '/feed-enhancements.js',
    '/firebase-config.js',
    '/main.js',
    '/search-worker.js',
    '/Verified-badge.png',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css'
];

// App files that should always fetch from network first (so deploys take effect immediately)
const NETWORK_FIRST_PATTERNS = [/\.html$/, /\.css$/, /\.js$/, /\/$/];

// Install — cache core assets and skip waiting so the new SW activates immediately
self.addEventListener('install', (event) => {
    console.log('Service Worker v5 installing...');
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_VERSION).then((cache) => {
            return cache.addAll(ASSETS_TO_CACHE).catch((err) => {
                console.log('Cache addAll failed (non-fatal):', err);
            });
        })
    );
});

// Activate — claim all clients and purge old caches
self.addEventListener('activate', (event) => {
    console.log('Service Worker v5 activating...');
    event.waitUntil(
        Promise.all([
            self.clients.claim(),
            caches.keys().then((names) =>
                Promise.all(names.filter(n => n !== CACHE_VERSION).map(n => caches.delete(n)))
            )
        ])
    );
});

// Fetch — network-first for app files, cache-first for images/fonts
self.addEventListener('fetch', (event) => {
    const { request } = event;

    if (request.method !== 'GET') return;

    // Skip non-http(s) schemes (chrome-extension://, etc.)
    if (!request.url.startsWith('http')) return;

    // Never intercept the huge bible-data files — let the browser handle them directly
    if (request.url.includes('additional-bible-data') || request.url.includes('international-bible-data')) return;

    const isAppFile = NETWORK_FIRST_PATTERNS.some(p => p.test(request.url));

    if (isAppFile) {
        // NETWORK-FIRST: try network, fall back to cache, worst case return offline message
        event.respondWith(
            fetch(request)
                .then((response) => {
                    if (response && response.status === 200) {
                        const clone = response.clone();
                        caches.open(CACHE_VERSION).then(c => c.put(request, clone));
                    }
                    return response;
                })
                .catch(() => caches.match(request).then(r => r || offlineResponse()))
        );
    } else {
        // CACHE-FIRST for images, fonts, etc.
        event.respondWith(
            caches.match(request).then((cached) => {
                if (cached) return cached;
                return fetch(request).then((response) => {
                    if (response && response.status === 200 && request.url.match(/\.(png|jpg|jpeg|svg|gif|woff2?)$/)) {
                        const clone = response.clone();
                        caches.open(CACHE_VERSION).then(c => c.put(request, clone));
                    }
                    return response;
                }).catch(() => offlineResponse());
            })
        );
    }
});

function offlineResponse() {
    return new Response('Offline - Content not available', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain' }
    });
}
