// v134: Pure Native Android System Overlay Chat Head Bridge with Circular Profile Picture (No HTML Bubble)
(function () {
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
    const plug = getNativePlug();
    if (plug && !window._pkOverlayPermV134) {
      window._pkOverlayPermV134 = true;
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

  // Remove any legacy HTML chat head dock if cached
  setInterval(() => {
    document.querySelectorAll('#pokpokChatHeadDock, #pokpokFloatingChatHeads, .pokpok-chat-head-bubble').forEach((el) => el.remove());
  }, 400);

  let lastNativeMsgKey = '';
  setInterval(() => {
    if (typeof socket !== 'undefined' && socket && !socket._v134NativeMasterBound) {
      socket._v134NativeMasterBound = true;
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
  }, 250);
})();