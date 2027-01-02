'use strict';
/* Service Worker von Cornys Pokerclub: speichert nur die eigenen Dateien dieser Seite,
   damit Startseite und Spiel nach dem ersten Besuch auch ohne Internet laden. */

const CACHE = 'cornys-pokerclub-v2';
const SCOPE = new URL('./', self.location).pathname;
const ASSETS = [
  './', 'index.html', 'play.html', 'manifest.webmanifest',
  'css/style.css', 'css/landing.css',
  'js/cards.js', 'js/ai.js', 'js/game.js', 'js/graphics.js', 'js/sound.js', 'js/ui.js', 'js/campaign.js', 'js/app.js', 'js/landing.js', 'js/pwa.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('cornys-pokerclub-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* Erst aus dem Cache antworten, im Hintergrund aktualisieren. Fremde Adressen und andere Seiten
   auf derselben Domain (z. B. andere GitHub-Pages-Projekte) werden nicht angefasst. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;

  e.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then(res => {
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) {
      e.waitUntil(network);
      return cached;
    }
    const res = await network;
    if (res) return res;
    if (req.mode === 'navigate') return (await cache.match('play.html')) || Response.error();
    return Response.error();
  }));
});
