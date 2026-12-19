// ホーム画面追加（PWA）用の軽量パススルー Service Worker
// 暗号化データや GAS 通信を古く残さないよう、レスポンスのキャッシュは保持せず常にネットワークを通します。

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  event.respondWith(fetch(event.request));
});
