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

// v110: Android Conversation Bubble & Deep-Link Notification Handler
self.addEventListener('push', function (event) {
  let data = { title: '💬 Pokpok Messenger', body: 'New message received', senderId: '', senderName: 'User', avatar: '' };
  try { if (event.data) data = Object.assign(data, event.data.json()); } catch (e) {}
  const targetUrl = data.senderId ? `/?openChat=${encodeURIComponent(data.senderId)}&senderName=${encodeURIComponent(data.senderName || 'User')}` : '/';
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.avatar || '/icon-192.png',
      badge: '/icon-192.png',
      image: data.image || undefined,
      vibrate: [220, 90, 220],
      timestamp: Date.now(),
      tag: 'pokpok-convo-' + (data.senderId || 'general'),
      renotify: true,
      requireInteraction: true,
      actions: [
        { action: 'open_chat', title: '💬 Open Chat' }
      ],
      data: { url: targetUrl, senderId: data.senderId, senderName: data.senderName }
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const notifData = event.notification.data || {};
  const targetUrl = notifData.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const c = clientList[i];
        if ('focus' in c) {
          c.postMessage({ type: 'OPEN_CHAT_FROM_BUBBLE', senderId: notifData.senderId, senderName: notifData.senderName });
          return c.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});