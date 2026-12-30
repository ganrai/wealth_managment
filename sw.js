const CACHE_PREFIX = 'wealth-dashboard-app-';
// Raise this number whenever a file in vendor/ or icons/ changes.
const CACHE_NAME = CACHE_PREFIX + '2';
const NETWORK_WAIT_MS = 4000;

const toUrl = (path) => new URL(path, self.registration.scope).href;
const PAGE_URL = toUrl('index.html');
const LIVE_URLS = [PAGE_URL, toUrl('portfolio-import.js'), toUrl('manifest.webmanifest')];
const FIXED_URLS = [
  'vendor/tailwind-3.4.17.js',
  'vendor/pdf.min.mjs',
  'vendor/pdf.worker.min.mjs',
  'vendor/casparser.min.mjs',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
].map(toUrl);

async function saveAppFiles() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll([...LIVE_URLS, ...FIXED_URLS].map((url) => new Request(url, { cache: 'reload' })));
  await self.skipWaiting();
}

async function removeOldCaches() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map((name) => caches.delete(name)));
  await self.clients.claim();
}

async function fetchAndSave(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error('HTTP ' + response.status + ' for ' + url);
  }
  const cache = await caches.open(CACHE_NAME);
  await cache.put(url, response.clone());
  return response;
}

async function newestCopy(url, network) {
  const saved = await caches.match(url, { cacheName: CACHE_NAME });
  if (!saved) {
    return network;
  }
  const slowNetwork = new Promise((resolve) => { setTimeout(() => resolve(saved), NETWORK_WAIT_MS); });
  return Promise.race([network, slowNetwork]).catch(() => saved);
}

async function savedCopy(url) {
  return (await caches.match(url, { cacheName: CACHE_NAME })) || fetchAndSave(url);
}

self.addEventListener('install', (event) => event.waitUntil(saveAppFiles()));
self.addEventListener('activate', (event) => event.waitUntil(removeOldCaches()));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }
  const { origin, pathname } = new URL(event.request.url);
  const requested = origin + pathname;
  const url = requested === self.registration.scope ? PAGE_URL : requested;
  if (FIXED_URLS.includes(url)) {
    event.respondWith(savedCopy(url));
  } else if (LIVE_URLS.includes(url)) {
    const network = fetchAndSave(url);
    event.waitUntil(network.catch(() => {}));
    event.respondWith(newestCopy(url, network));
  }
});
