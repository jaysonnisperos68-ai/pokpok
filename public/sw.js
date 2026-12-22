self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  let data = { title: '💬 Pokpok Messenger', body: 'New message received', senderId: '', senderName: 'User', avatar: '', isAlarm: false };
  try {
    if (event.data) data = Object.assign(data, event.data.json());
  } catch (e) {}

  const isAlarm = Boolean(data.isAlarm || (data.body && data.body.includes('Wake-Up Alarm Nudge')));
  const targetUrl = data.senderId
    ? `/?openChat=${encodeURIComponent(data.senderId)}&senderName=${encodeURIComponent(data.senderName || 'User')}`
    : '/';

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.avatar || '/icon-192.png',
      badge: '/icon-192.png',
      vibrate: isAlarm ? [450, 150, 450, 150, 600] : [220, 90, 220],
      timestamp: Date.now(),
      tag: (isAlarm ? 'pokpok-alarm-' : 'pokpok-msg-') + (data.senderId || 'general'),
      renotify: true,
      requireInteraction: isAlarm,
      actions: [
        { action: 'open_chat', title: isAlarm ? '🛑 Open & Stop Alarm' : '💬 Open Chat' }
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