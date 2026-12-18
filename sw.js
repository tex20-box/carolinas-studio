/* Service Worker de Carolina's Studio — Notificaciones Push en Segundo Plano */
const SW_VERSION = 'carolinas-sw-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: "💅 Nueva Cita en Carolina's Studio",
    body: 'Tienes una nueva solicitud de cita. Toca para ver detalles.',
    url: './?tab=citas',
    tag: 'carolinas-new-booking',
    badgeCount: 1
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch (_) {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    icon: './icon-192.png',
    badge: './badge-96.png',
    tag: payload.tag || 'carolinas-new-booking',
    renotify: true,
    vibrate: [200, 100, 200],
    requireInteraction: false,
    data: {
      url: payload.url || './?tab=citas'
    }
  };

  const tasks = [self.registration.showNotification(payload.title, options)];

  if ('setAppBadge' in self.navigator && typeof payload.badgeCount === 'number') {
    try {
      tasks.push(
        payload.badgeCount > 0
          ? self.navigator.setAppBadge(payload.badgeCount)
          : self.navigator.clearAppBadge()
      );
    } catch (_) {}
  }

  event.waitUntil(Promise.all(tasks));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetRelativeUrl = (event.notification.data && event.notification.data.url) || './?tab=citas';
  const targetFullUrl = new URL(targetRelativeUrl, self.registration.scope).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          client.postMessage({ type: 'OPEN_ADMIN_CITAS' });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetFullUrl);
      }
    })
  );
});
