const SHELL_CACHE = 'greenlite-shell-v1';
const ASSET_CACHE = 'greenlite-assets-v1';
const SHELL_FILES = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/pwa-icon.svg',
  '/greenlite-logo.png',
  '/offline.html',
  '/offline-en.html',
];
const MAX_ASSETS = 80;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.allSettled(SHELL_FILES.map(async (path) => {
      const response = await fetch(path, { cache: 'reload' });
      if (response.ok && response.type === 'basic') await cache.put(path, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, ASSET_CACHE]);
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('greenlite-') && !keep.has(name))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

function isPublicStaticAsset(request, url) {
  return request.destination === 'script' || request.destination === 'style' ||
    request.destination === 'image' || request.destination === 'font' ||
    /\.(?:js|css|png|svg|woff2?)$/i.test(url.pathname);
}

async function cacheStaticAsset(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic' && !response.headers.has('set-cookie')) {
      await cache.put(request, response.clone());
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((key) => cache.delete(key)));
    }
    return response;
  } catch {
    return cached || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache sessions, customer data, service requests, magic links, or APIs.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/rest/') ||
      url.pathname.startsWith('/go/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') {
          const cache = await caches.open(SHELL_CACHE);
          await cache.put('/index.html', response.clone());
        }
        return response;
      } catch {
        const cache = await caches.open(SHELL_CACHE);
        return await cache.match(request) || await cache.match('/index.html') || await cache.match('/offline.html');
      }
    })());
    return;
  }

  if (isPublicStaticAsset(request, url)) {
    event.respondWith(cacheStaticAsset(request));
  }
});
