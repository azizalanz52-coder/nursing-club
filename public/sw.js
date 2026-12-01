self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// تمرير الشبكة كما هي. التثبيت يحتاج مستمع fetch، بدون تخزين صفحات دراسة الحالة.
self.addEventListener('fetch', () => {});

self.addEventListener('push', (event) => {
  let payload = { title: 'نادي التمريض', body: '', href: '/' };
  try {
    payload = { ...payload, ...(event.data ? event.data.json() : {}) };
  } catch {
    payload.body = event.data ? event.data.text() : '';
  }
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: '/logo.png',
    badge: '/logo.png',
    dir: 'rtl',
    lang: 'ar',
    data: { href: payload.href || '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const href = event.notification.data && event.notification.data.href ? event.notification.data.href : '/';
  event.waitUntil(self.clients.openWindow(href));
});
