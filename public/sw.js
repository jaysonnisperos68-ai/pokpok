self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = { title: '🔔⏰ WAKE-UP ALARM!', body: 'Someone is buzzing you! Tap to open and stop alarm.', url: '/' };
  try {
    if (event.data) data = Object.assign(data, event.data.json());
  } catch (e) {}

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: 'pokpok-wakeup-alarm',
      renotify: true,
      requireInteraction: true,
      vibrate: [600, 150, 600, 150, 800, 150, 800],
      actions: [{ action: 'open', title: '🛑 Open & Stop Alarm' }],
      data: { url: data.url || '/' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          client.postMessage({ type: 'TRIGGER_WAKEUP_ALARM_UI' });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/?wakeup=1');
      }
    })
  );
});