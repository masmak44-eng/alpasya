/* Alpasya service worker — uygulamanın yüklenebilmesi ve hızlı açılması için.
   Yeni sürüm yayınlarken VERSION değerini artırın. */
const VERSION = 'alpasya-v30';
const SHELL = ['./', './index.html', './words.txt', './words-en.txt', './manifest.webmanifest',
               './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './favicon.png', './three.min.js', './peerjs.min.js?v=154'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && !k.startsWith('alpasya-assets')).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // PeerJS sinyal sunucusu vb. canlı bağlantılara dokunma
  if (url.hostname.endsWith('peerjs.com') || url.hostname === 'unpkg.com') return;
  // sürüm dosyası her zaman internetten okunur (güncelleme kontrolü)
  if (url.pathname.endsWith('version.json')) return;
  // Sayfanın kendisi: önce internet (güncel sürüm), yoksa önbellek
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put('./index.html', cp)); return r; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  // Dino Adası modelleri: büyük dosyalar, sürümden bağımsız kalıcı önbellek (adres ?v= ile değişir)
  if (url.pathname.includes('/dino/') && url.origin === location.origin) {
    e.respondWith(caches.open('alpasya-assets-dino').then(c => c.match(req).then(hit => hit || fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }))));
    return;
  }
  // Diğer dosyalar (kelime listesi, ikonlar, font, PeerJS kütüphanesi): önce önbellek, arkada güncelle
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => {
      if (r && (r.ok || r.type === 'opaque')) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); }
      return r;
    }).catch(() => hit);
    return hit || net;
  }));
});
