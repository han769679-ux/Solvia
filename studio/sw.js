// 앱 화면 파일만 캐시해 오프라인에서도 열리게 한다. Claude API 요청(다른 출처)은 건드리지 않는다.
const CACHE = 'studio-v11';
const SHELL = [
  './', 'index.html', 'app.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'js/main.js', 'js/prompts.js', 'js/parse.js', 'js/claude.js', 'js/store.js', 'js/frame.js', 'js/capture.js', 'js/video-gif.js', 'vendor/gifenc.esm.js', 'js/ui.js',
  'js/compliance.js', 'js/review.js', 'js/models.js',
  'js/turns.js', 'js/sample-backend.js', 'js/chat-research.js',
  'vendor/anthropic-sdk.js', 'vendor/marked.min.js', 'vendor/purify.min.js', 'vendor/html2canvas.min.js', 'vendor/jspdf.umd.min.js',
  'js/xlsx.js', 'js/orders/core.js', 'js/orders/store.js', 'js/orders/ui.js', 'js/docs/money.js', 'js/docs/ui.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 네트워크 우선, 실패하면 캐시: 새 버전을 올리면 바로 반영되고, 오프라인이면 캐시로 연다.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((hit) => hit ?? Response.error())),
  );
});
