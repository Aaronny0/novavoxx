/* Service worker de l'administration NOVAVOX (portée /admin/). Notifications push + installation PWA.
   Aucune mise en cache de données : l'admin affiche toujours des chiffres à jour. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = { title: 'NOVAVOX Admin', body: '', url: '/admin/notifications', tag: undefined };
  try { data = { ...data, ...event.data.json() }; } catch { /* message vide */ }
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body, tag: data.tag, icon: '/admin/icon-192.png', badge: '/admin/icon-192.png', data: { url: data.url }, requireInteraction: true,
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/admin/notifications';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if (c.url.includes('/admin') && 'focus' in c) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
