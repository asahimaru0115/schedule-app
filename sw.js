// オフラインでも起動できるように、アプリのファイルを端末に保存しておく。
// アプリを更新したら CACHE の番号を1つ上げる（例：v1 → v2）と、スマホ側も新しいファイルに切り替わる。
const CACHE = 'schedule-app-v6';
const APP_FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
];

self.addEventListener('install', event => {
  // ブラウザに残っている古いコピーを使わず、必ずサーバーから取り直して保存する
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(APP_FILES.map(url => new Request(url, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // アプリ本体：まず端末に保存したものを使う（すぐ開く・オフラインでも開く）
  if (url.origin === location.origin) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req))
    );
    return;
  }

  // Google Fonts：保存したものを先に使い、裏で新しいものを取ってくる
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(CACHE).then(cache =>
        cache.match(req).then(hit => {
          const net = fetch(req).then(res => {
            if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
            return res;
          }).catch(() => hit);
          return hit || net;
        }))
    );
  }
});
