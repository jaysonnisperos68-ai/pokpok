(function () {
  window._lockedRoomsMap = window._lockedRoomsMap || {};
  window._unlockedSessionRooms = window._unlockedSessionRooms || {};

  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const url = String(args[0] || '');
    const res = await origFetch.apply(this, args);
    if (url.includes('/api/room-meta/')) {
      try {
        const clone = res.clone();
        const data = await clone.json();
        const roomKey = decodeURIComponent(url.split('/api/room-meta/')[1]?.split('?')[0] || '');
        if (roomKey) {
          if (data && data.chatPin) {
            window._lockedRoomsMap[roomKey] = String(data.chatPin);
          } else {
            delete window._lockedRoomsMap[roomKey];
          }
          enforceInstantPinGate();
        }
      } catch (e) {}
    }
    return res;
  };

  function enforceInstantPinGate() {
    if (typeof activeChat === 'undefined' || !activeChat || typeof getRoomId !== 'function') return;
    const room = getRoomId(activeChat.id);
    const pin = window._lockedRoomsMap[room];
    const area = document.getElementById('messagesArea');
    if (!area) return;

    if (pin && !window._unlockedSessionRooms[room]) {
      area.style.visibility = 'hidden';
      area.style.opacity = '0';
      if (typeof showChatPinLockScreen === 'function' && !document.getElementById('chatPinLockShield')) {
        showChatPinLockScreen(room, pin);
      }
    } else {
      area.style.visibility = 'visible';
      area.style.opacity = '1';
    }
  }

  document.addEventListener('pointerdown', (e) => {
    const item = e.target.closest('.chat-item, .user-item, [onclick*="openChat"]');
    if (item) {
      window._unlockedSessionRooms = {};
      const area = document.getElementById('messagesArea');
      if (area) { area.style.visibility = 'hidden'; area.style.opacity = '0'; }
    }
  }, true);

  setInterval(enforceInstantPinGate, 50);
})();