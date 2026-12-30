// Service Worker: macht Klara installierbar und offline nutzbar.
// Strategie "Netzwerk zuerst": immer die neueste Version laden, bei fehlendem Netz den Cache nutzen.
const CACHE = 'klara-v10';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png?v=2', './icon-512.png?v=2', './css/style.css',
  ...['env', 'theme', 'i18n-en', 'lang', 'data', 'state', 'logic', 'ai', 'scan', 'actions', 'sync', 'views', 'app'].map(f => `./js/${f}.js`), './config.js', './datenschutz.html', './impressum.html'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // KI-Aufrufe & Bilder nicht cachen
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }) // beim Server nachfragen, sonst liefe bis zu 10 Minuten eine Mischung aus alter und neuer Version
      .then(res => { if (!res.ok) return res; const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then(hit => hit || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
