// v135: Complete Unified Alert Engine (Web Push + Native Android Circular Avatar ChatHead + WakeLock Sound)
(function () {
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  async function registerWebPushForUser(uid) {
    if (!uid || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    if (window._pkPushRegisteredFor === uid) return;
    try {
      const reg = await navigator.serviceWorker.register('/sw.js?v=135');
      await navigator.serviceWorker.ready;
      const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (perm !== 'granted') return;
      const keyRes = await fetch('/api/push/vapid-public-key');
      const keyData = await keyRes.json();
      if (!keyData || !keyData.publicKey) return;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyData.publicKey)
        });
      }
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: String(uid), subscription: sub })
      });
      window._pkPushRegisteredFor = uid;
    } catch (e) {}
  }

  // Keep Render warm every 4 mins
  setInterval(() => { fetch('/api/push/vapid-public-key?warm=1').catch(() => {}); }, 240000);

  function getNativePlug() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ChatHeadPlugin;
  }

  function resolveSenderAvatar(senderId, fallbackAvatar) {
    if (fallbackAvatar && typeof fallbackAvatar === 'string' && fallbackAvatar.length > 5) return fallbackAvatar;
    try {
      const sId = String(senderId || '');
      if (typeof allUsers !== 'undefined' && Array.isArray(allUsers)) {
        const u = allUsers.find((x) => String(x._id || x.id) === sId);
        if (u && u.avatar) return u.avatar;
      }
      const chatRow = document.querySelector(`.chat-item[data-id="${sId}"] img, .chat-item[data-user-id="${sId}"] img`);
      if (chatRow && chatRow.src) return chatRow.src;
    } catch (e) {}
    return '';
  }

  function triggerAndroidChatHead(senderId, senderName, messageText, avatar) {
    const plug = getNativePlug();
    if (!plug) return;
    const avatarUrl = resolveSenderAvatar(senderId, avatar);
    plug.showChatHead({
      senderId: String(senderId || ''),
      senderName: String(senderName || 'User'),
      messageText: String(messageText || 'Sent you a message'),
      avatarUrl: String(avatarUrl || ''),
      action: 'SHOW_BUBBLE'
    }).catch(() => {});
  }

  window.testNativeChatHeadOverlay = async function () {
    const plug = getNativePlug();
    if (!plug) {
      alert('ℹ️ Buksan ito sa installed Android APK para sa system-wide floating Chat Head.');
      return;
    }
    const res = await plug.checkAndRequestPermission();
    if (!res || !res.granted) {
      alert('⚠️ I-ON muna ang "Appear on top" para sa Pokpok Messenger, tapos pindutin ulit ito!');
      return;
    }
    const sampleAvatar = (typeof currentUser !== 'undefined' && currentUser && currentUser.avatar) ? currentUser.avatar : '';
    await plug.showChatHead({
      senderId: (typeof currentUser !== 'undefined' && currentUser) ? String(currentUser._id || '') : 'test',
      senderName: (typeof currentUser !== 'undefined' && currentUser) ? String(currentUser.username || 'User') : 'User',
      messageText: 'Floating Chat Head Preview',
      avatarUrl: sampleAvatar,
      action: 'SHOW_BUBBLE'
    });
  };

  window.spawnOrUpdateChatHead = function (opts) {
    if (opts && opts.incrementUnread) {
      triggerAndroidChatHead(opts.id, opts.name, opts.preview, opts.avatar);
    }
  };

  document.addEventListener('pointerdown', () => {
    if (typeof currentUser !== 'undefined' && currentUser && currentUser._id) {
      registerWebPushForUser(String(currentUser._id));
    }
    const plug = getNativePlug();
    if (plug && !window._pkOverlayPermV135) {
      window._pkOverlayPermV135 = true;
      plug.checkAndRequestPermission().then((res) => {
        if (res && res.granted) {
          plug.showChatHead({ senderId: '', senderName: 'Pokpok', action: 'HIDE_BUBBLE' }).catch(() => {});
        }
      }).catch(() => {});
    }
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    const plug = getNativePlug();
    if (!plug) return;
    if (!document.hidden) {
      plug.hideChatHead().catch(() => {});
    }
  });

  // Remove any legacy HTML chat head dock
  setInterval(() => {
    document.querySelectorAll('#pokpokChatHeadDock, #pokpokFloatingChatHeads, .pokpok-chat-head-bubble').forEach((el) => el.remove());
  }, 400);

  let lastNativeMsgKey = '';
  setInterval(() => {
    if (typeof currentUser !== 'undefined' && currentUser && currentUser._id) {
      registerWebPushForUser(String(currentUser._id));
    }
    if (typeof socket !== 'undefined' && socket && !socket._v135MasterBound) {
      socket._v135MasterBound = true;
      const onIncoming = (data) => {
        if (!data || typeof currentUser === 'undefined' || !currentUser) return;
        const myId = String(currentUser._id || '');
        const sId = String(data.senderId || '');
        const rId = String(data.receiverId || '');
        if (!sId || sId === myId || rId !== myId) return;

        const key = String(data.msgId || data._id || (sId + ':' + (data.text || '') + ':' + Math.floor(Date.now() / 2500)));
        if (key === lastNativeMsgKey) return;
        lastNativeMsgKey = key;

        const isActivelyViewingSender = (!document.hidden && document.hasFocus && document.hasFocus() &&
          typeof activeChat !== 'undefined' && activeChat && String(activeChat.id) === sId);

        if (!isActivelyViewingSender) {
          const preview = data.text || (data.image ? '📷 Sent a photo' : 'Sent you a message');
          triggerAndroidChatHead(sId, data.senderName || 'User', preview, data.avatar || data.senderAvatar || '');
        }
      };
      socket.on('incoming-chat-push', onIncoming);
      socket.on('new-message', onIncoming);
    }
  }, 300);
})();