self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// تمرير الشبكة كما هي. التثبيت يحتاج مستمع fetch، بدون تخزين صفحات دراسة الحالة.
self.addEventListener('fetch', () => {});
