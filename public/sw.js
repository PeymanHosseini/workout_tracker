/*
 * Offline shell.
 *
 * What it does NOT do: touch anything to do with your data. Supabase requests go straight to the
 * network — the app has its own offline handling (a local cache for the day-to-day tracking, and
 * the workout you're logging lives on the device until it can be uploaded). Caching those here
 * would only serve stale rows.
 *
 * What it does: keep the app's own files and the exercise pictures, so opening the app in a gym
 * basement works.
 */
const VERSION = 'v3';
const SHELL = `shell-${VERSION}`;
const IMAGES = `images-${VERSION}`;
const MAX_IMAGES = 120;
const OFFLINE_URL = '/offline';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => cache.addAll([OFFLINE_URL, '/icons/icon-192.png'])).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.endsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Oldest-first trim, so the picture cache can't grow without end. */
async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((key) => cache.delete(key)));
}

/*
 * The first visit happens before this worker controls the page, so nothing would be cached for
 * the next offline open. Once it is in charge, the page asks it to keep the page you're on.
 */
self.addEventListener('message', (event) => {
  const url = event.data?.type === 'prime' && event.data.url;
  if (!url) return;
  event.waitUntil(
    (async () => {
      const response = await fetch(url, { credentials: 'same-origin' });
      // A redirect means "sign in first" — caching that would pin the wrong page.
      if (response.ok && !response.redirected) {
        const cache = await caches.open(SHELL);
        await cache.put(url, response);
      }
    })().catch(() => {}),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Extensions issue their own requests through the page (chrome-extension://…), and the Cache
  // API refuses to store those schemes.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  const sameOrigin = url.origin === self.location.origin;

  // Exercise pictures from the CDN: keep them once seen.
  if (!sameOrigin) {
    if (/\.(png|jpe?g|webp|svg)$/i.test(url.pathname)) {
      event.respondWith(
        caches.open(IMAGES).then(async (cache) => {
          const hit = await cache.match(request);
          if (hit) return hit;
          const response = await fetch(request);
          // An <img> fetch is no-cors, so the response is "opaque": status 0 and ok false, but
          // still perfectly good to show. Keep those too, or nothing would ever be cached.
          if (response.ok || response.type === 'opaque') {
            await cache.put(request, response.clone());
            void trim(IMAGES, MAX_IMAGES);
          }
          return response;
        }),
      );
    }
    return;
  }

  // Never cache the API or the auth dance — a stale session is worse than no page.
  if (url.pathname.startsWith('/auth') || url.pathname.startsWith('/api')) return;

  // The app's own build output is content-hashed: cache first, it can't go stale.
  if (url.pathname.startsWith('/_next/static') || url.pathname.startsWith('/icons')) {
    event.respondWith(
      caches.open(SHELL).then(async (cache) => {
        const hit = await cache.match(request, { ignoreVary: true });
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  // Pages: the network decides who is signed in, so try it first and fall back to what we have.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          const cache = await caches.open(SHELL);
          if (response.ok) await cache.put(request, response.clone());
          return response;
        })
        // ignoreVary: Next varies its HTML on router headers that a reload doesn't repeat, so a
        // strict match would miss the copy we just stored.
        .catch(
          async () =>
            (await caches.match(request, { ignoreVary: true })) ??
            (await caches.match(OFFLINE_URL, { ignoreVary: true })) ??
            Response.error(),
        ),
    );
  }
});
