(function () {
  if (document.getElementById('pokpokChatHeadsDock')) return;

  const st = document.createElement('style');
  st.id = 'pokpokChatHeadsCss';
  st.textContent = `
    #pokpokChatHeadsDock {
      position: fixed;
      right: 12px;
      top: 135px;
      z-index: 9850;
      display: flex;
      flex-direction: column;
      gap: 10px;
      pointer-events: none;
    }
    .pk-chat-head {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      position: relative;
      pointer-events: auto;
      cursor: grab;
      user-select: none;
      touch-action: none;
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55), 0 0 0 2.5px #0084ff;
      background: #1e293b;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 20px;
      animation: pkHeadPopIn 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    }
    @keyframes pkHeadPopIn {
      0% { transform: scale(0.3); opacity: 0; }
      100% { transform: scale(1); opacity: 1; }
    }
    .pk-chat-head:active { cursor: grabbing; transform: scale(1.08); }
    .pk-chat-head img {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: cover;
      pointer-events: none;
    }
    .pk-chat-head-badge {
      position: absolute;
      top: -3px;
      right: -3px;
      min-width: 21px;
      height: 21px;
      padding: 0 5px;
      border-radius: 99px;
      background: #ef4444;
      color: #fff;
      font-size: 11px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 6px rgba(0,0,0,0.5);
      border: 2px solid #000;
    }
    .pk-chat-head-close {
      position: absolute;
      bottom: -4px;
      left: -4px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: rgba(15, 23, 42, 0.95);
      color: #fff;
      border: 1px solid rgba(255,255,255,0.3);
      font-size: 10px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .pk-chat-head-tip {
      position: absolute;
      right: 66px;
      top: 50%;
      transform: translateY(-50%);
      background: rgba(15, 23, 42, 0.96);
      color: #fff;
      padding: 7px 12px;
      border-radius: 14px;
      font-size: 12.5px;
      font-weight: 600;
      white-space: nowrap;
      max-width: 210px;
      overflow: hidden;
      text-overflow: ellipsis;
      box-shadow: 0 6px 18px rgba(0,0,0,0.45);
      border: 1px solid rgba(255,255,255,0.16);
      pointer-events: none;
      animation: pkTipFade 4s forwards;
    }
    @keyframes pkTipFade {
      0%, 80% { opacity: 1; }
      100% { opacity: 0; }
    }
  `;
  document.head.appendChild(st);

  const dock = document.createElement('div');
  dock.id = 'pokpokChatHeadsDock';
  document.body.appendChild(dock);

  const headsMap = new Map();

  // Request Notification permission on first user tap
  document.addEventListener('pointerdown', () => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx && (!window._pkNotifCtx || window._pkNotifCtx.state === 'closed')) {
        window._pkNotifCtx = new Ctx();
      }
      if (window._pkNotifCtx && window._pkNotifCtx.state === 'suspended') {
        window._pkNotifCtx.resume().catch(() => {});
      }
    } catch (e) {}
  }, { passive: true });

  // Messenger-style crisp "Pop-Ding" notification chime + vibrate
  window.playMessengerNotifChime = function () {
    if (navigator.vibrate) {
      try { navigator.vibrate([160, 80, 200]); } catch (e) {}
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!window._pkNotifCtx || window._pkNotifCtx.state === 'closed') {
        window._pkNotifCtx = new Ctx();
      }
      const ctx = window._pkNotifCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      const notes = [880, 1318.51];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.11);
        gain.gain.setValueAtTime(0.28, ctx.currentTime + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.11 + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.11);
        osc.stop(ctx.currentTime + idx * 0.11 + 0.25);
      });
    } catch (e) {}
  };

  function showLockscreenSystemNotif(senderId, senderName, preview, avatar) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const title = `💬 ${senderName || 'New Message'}`;
    const opts = {
      body: preview || 'Sent you a message',
      icon: avatar || '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'pokpok-msg-' + senderId,
      renotify: true,
      silent: false
    };
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then((reg) => {
          if (reg && reg.showNotification) {
            reg.showNotification(title, opts).catch(() => new Notification(title, opts));
          } else {
            new Notification(title, opts);
          }
        }).catch(() => new Notification(title, opts));
      } else {
        const n = new Notification(title, opts);
        n.onclick = () => {
          window.focus();
          if (typeof openChat === 'function') openChat(senderId, senderName, avatar || '', '#0084ff', '');
          n.close();
        };
      }
    } catch (e) {}
  }

  function isViewingConvoWith(senderId) {
    if (document.hidden) return false;
    if (typeof activeChat === 'undefined' || !activeChat) return false;
    if (String(activeChat.id) !== String(senderId)) return false;
    const appEl = document.querySelector('.app-container');
    const sidebarEl = document.querySelector('.chat-sidebar');
    if (window.innerWidth <= 820) {
      if (appEl && !appEl.classList.contains('chat-open') && !appEl.classList.contains('mobile-chat-active')) {
        if (sidebarEl && sidebarEl.getBoundingClientRect().width > 80) return false;
      }
    }
    return true;
  }

  function enableDrag(el) {
    let startX = 0, startY = 0, origLeft = 0, origTop = 0, moved = false;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.pk-chat-head-close')) return;
      moved = false;
      const rect = el.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
        if (!moved) return;
        el.style.position = 'fixed';
        el.style.right = 'auto';
        el.style.left = Math.max(6, Math.min(window.innerWidth - 62, origLeft + dx)) + 'px';
        el.style.top = Math.max(60, Math.min(window.innerHeight - 80, origTop + dy)) + 'px';
      };

      const onUp = (ev) => {
        try { el.releasePointerCapture(ev.pointerId); } catch (err) {}
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
        if (moved) {
          const rectNow = el.getBoundingClientRect();
          const snapRight = (rectNow.left + rectNow.width / 2) >= window.innerWidth / 2;
          el.style.left = snapRight ? (window.innerWidth - 68) + 'px' : '12px';
          el.dataset.justDragged = '1';
          setTimeout(() => { delete el.dataset.justDragged; }, 140);
        }
      };

      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
    });
  }

  window.spawnOrUpdateChatHead = function ({ id, name, avatar, color, preview, incrementUnread }) {
    if (!id) return;
    const key = String(id);
    let item = headsMap.get(key);

    if (!item) {
      if (headsMap.size >= 5) {
        const oldestKey = headsMap.keys().next().value;
        headsMap.get(oldestKey)?.el?.remove();
        headsMap.delete(oldestKey);
      }
      const el = document.createElement('div');
      el.className = 'pk-chat-head';
      el.style.background = color || '#0084ff';
      el.title = name || 'Chat';
      const initial = (name || '?').trim().charAt(0).toUpperCase();
      el.innerHTML = `
        ${avatar ? `<img src="${avatar}" alt="">` : `<span>${initial}</span>`}
        <div class="pk-chat-head-badge" style="display:none;">1</div>
        <div class="pk-chat-head-close" title="Close Chat Head">✕</div>
      `;

      el.querySelector('.pk-chat-head-close').addEventListener('click', (e) => {
        e.stopPropagation();
        el.remove();
        headsMap.delete(key);
      });

      el.addEventListener('click', () => {
        if (el.dataset.justDragged) return;
        item.unread = 0;
        const b = el.querySelector('.pk-chat-head-badge');
        if (b) b.style.display = 'none';
        if (typeof openChat === 'function') {
          openChat(key, item.name, item.avatar, item.color, '');
        }
      });

      enableDrag(el);
      dock.appendChild(el);
      item = { id: key, name: name || 'User', avatar: avatar || '', color: color || '#0084ff', unread: 0, el };
      headsMap.set(key, item);
    }

    if (avatar && !item.avatar) {
      item.avatar = avatar;
      const span = item.el.querySelector('span');
      if (span) span.outerHTML = `<img src="${avatar}" alt="">`;
    }

    if (incrementUnread) {
      item.unread = (item.unread || 0) + 1;
      const badge = item.el.querySelector('.pk-chat-head-badge');
      if (badge) {
        badge.textContent = item.unread > 9 ? '9+' : String(item.unread);
        badge.style.display = 'flex';
      }
    }

    if (preview) {
      item.el.querySelectorAll('.pk-chat-head-tip').forEach((t) => t.remove());
      const tip = document.createElement('div');
      tip.className = 'pk-chat-head-tip';
      tip.textContent = `${item.name}: ${preview}`;
      item.el.appendChild(tip);
      setTimeout(() => tip.remove(), 4000);
    }
  };

  document.addEventListener('click', (e) => {
    if (e.target.closest('#toggleSidebarBtn, .back-btn')) {
      if (typeof activeChat !== 'undefined' && activeChat && activeChat.id && activeChat.id !== 'global') {
        window.spawnOrUpdateChatHead({
          id: activeChat.id,
          name: activeChat.name,
          avatar: activeChat.avatar,
          color: activeChat.color,
          preview: '',
          incrementUnread: false
        });
      }
    }
  }, true);

  function bindChatHeadSocket() {
    if (typeof socket === 'undefined' || !socket || socket._chatHeadsBoundV107) return;
    socket._chatHeadsBoundV107 = true;
    socket.on('new-message', (msg) => {
      if (!msg || typeof currentUser === 'undefined' || !currentUser) return;
      const myId = String(currentUser._id || '');
      const senderId = String(msg.senderId || '');
      const receiverId = String(msg.receiverId || '');
      if (!senderId || senderId === myId) return;
      if (receiverId !== myId) return;
      if (isViewingConvoWith(senderId)) return;

      const previewText = msg.text || (msg.image ? '📷 Sent a photo' : 'New message');

      // 1. Spawn / Update Floating Chat Head
      window.spawnOrUpdateChatHead({
        id: senderId,
        name: msg.senderName || 'User',
        avatar: msg.senderAvatar || '',
        color: msg.senderColor || '#0084ff',
        preview: previewText,
        incrementUnread: true
      });

      // 2. Play Messenger "Pop-Ding" Chime + Vibrate
      window.playMessengerNotifChime();

      // 3. Trigger System / Lockscreen Banner Notification
      showLockscreenSystemNotif(senderId, msg.senderName || 'User', previewText, msg.senderAvatar || '');
    });
  }

  setInterval(bindChatHeadSocket, 400);
})();

// v108: Auto-subscribe device to Server Web Push (VAPID) for Lockscreen Notifications
(function () {
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  async function registerDevicePush() {
    try {
      if (typeof currentUser === 'undefined' || !currentUser || !currentUser._id) return;
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
      if (Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => {});
      }
      if (Notification.permission !== 'granted') return;

      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const keyRes = await fetch('/api/push/vapid-public-key');
      const { publicKey } = await keyRes.json();
      if (!publicKey) return;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey)
        });
      }
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: String(currentUser._id), subscription: sub })
      });
      window._pkPushRegistered = true;
    } catch (e) {}
  }

  document.addEventListener('pointerdown', () => {
    if (!window._pkPushRegistered) registerDevicePush();
  }, { passive: true });
  setInterval(() => {
    if (!window._pkPushRegistered) registerDevicePush();
  }, 8000);
})();

// v110: Deep-link auto-open chat when tapping Android System Bubble or Lockscreen Notification
(function () {
  function openTargetSender(senderId, senderName) {
    if (!senderId) return;
    const tryOpen = setInterval(() => {
      if (typeof openChat === 'function' && typeof currentUser !== 'undefined' && currentUser && currentUser._id) {
        clearInterval(tryOpen);
        openChat(String(senderId), senderName || 'User', '', '#0084ff', '');
      }
    }, 250);
    setTimeout(() => clearInterval(tryOpen), 8000);
  }

  const params = new URLSearchParams(window.location.search);
  const qChat = params.get('openChat');
  const qName = params.get('senderName');
  if (qChat) {
    openTargetSender(qChat, qName);
    try { window.history.replaceState({}, '', '/'); } catch (e) {}
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (ev) => {
      if (ev.data && ev.data.type === 'OPEN_CHAT_FROM_BUBBLE') {
        openTargetSender(ev.data.senderId, ev.data.senderName);
      }
    });
  }
})();

// v111: Force fresh VAPID sync on load + clear diagnostic if running inside WebView APK without PushManager
(function () {
  window.checkPushDiagnostic = async function () {
    const hasSW = 'serviceWorker' in navigator;
    const hasPush = 'PushManager' in window;
    const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    if (!hasSW || !hasPush) {
      alert('ℹ️ Info: Ang gamit mong app ay Android WebView APK (walang browser PushManager). Para makatanggap ng background push notifications sa Android, buksan ang https://onrender.com sa Google Chrome -> Add to Home Screen (Install App), o lagyan ng Firebase FCM ang APK.');
      return;
    }
    if (perm !== 'granted') {
      const p = await Notification.requestPermission().catch(() => perm);
      if (p !== 'granted') {
        alert('⚠️ Naka-block ang Notification permission (' + p + '). I-allow sa Chrome/Phone Settings -> Notifications.');
        return;
      }
    }
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const keyRes = await fetch('/api/push/vapid-public-key');
      const { publicKey } = await keyRes.json();
      let sub = await reg.pushManager.getSubscription();
      if (sub) { await sub.unsubscribe().catch(() => {}); }
      const padding = '='.repeat((4 - publicKey.length % 4) % 4);
      const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
      const rawData = window.atob(base64);
      const appServerKey = new Uint8Array(rawData.length);
      for (let i = 0; i < rawData.length; ++i) appServerKey[i] = rawData.charCodeAt(i);
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appServerKey });
      if (typeof currentUser !== 'undefined' && currentUser && currentUser._id) {
        await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: String(currentUser._id), subscription: sub })
        });
      }
      reg.showNotification('💬 Pokpok Push Active!', { body: '✅ Naka-link na sa MongoDB Push ang phone na ito!', icon: '/icon-192.png' });
    } catch (err) {
      alert('Push error: ' + (err && err.message ? err.message : err));
    }
  };
})();

// v119: Reliable broadcast listener (same channel as Wake-Up Nudge) so lockscreen notification & sound always fire
(function () {
  let lastNotifMsgId = '';
  function handleReliableIncomingPush(data) {
    if (!data || typeof currentUser === 'undefined' || !currentUser) return;
    const myId = String(currentUser._id || '');
    const senderId = String(data.senderId || '');
    const receiverId = String(data.receiverId || '');
    if (!senderId || senderId === myId || receiverId !== myId) return;

    const dedupKey = String(data.msgId || data._id || (senderId + ':' + (data.text || '') + ':' + Math.floor(Date.now() / 3000)));
    if (dedupKey === lastNotifMsgId) return;
    lastNotifMsgId = dedupKey;

    const senderName = data.senderName || 'New Message';
    const previewText = data.text || (data.image ? '📷 Sent a photo' : 'Sent you a message');

    // Always play sound + vibrate + show lockscreen notification when screen is locked/hidden OR not actively viewing sender
    const isActivelyFocusedOnSender = (!document.hidden && document.hasFocus && document.hasFocus() &&
      typeof activeChat !== 'undefined' && activeChat && String(activeChat.id) === senderId);

    if (!isActivelyFocusedOnSender) {
      if (typeof window.playMessengerNotifChime === 'function') window.playMessengerNotifChime();
      if (typeof window.spawnOrUpdateChatHead === 'function') {
        window.spawnOrUpdateChatHead({
          id: senderId,
          name: senderName,
          avatar: data.senderAvatar || '',
          color: data.senderColor || '#0084ff',
          preview: previewText,
          incrementUnread: true
        });
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification('💬 ' + senderName, {
            body: previewText,
            icon: data.senderAvatar || '/icon-192.png',
            tag: 'pokpok-msg-' + senderId,
            renotify: true
          });
        } catch (e) {}
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          navigator.serviceWorker.ready.then((r) => {
            if (r && r.showNotification) {
              r.showNotification('💬 ' + senderName, {
                body: previewText,
                icon: data.senderAvatar || '/icon-192.png',
                vibrate: [220, 90, 220],
                tag: 'pokpok-sw-' + senderId,
                renotify: true
              }).catch(() => {});
            }
          }).catch(() => {});
        }
      }
    }
  }

  setInterval(() => {
    if (typeof socket !== 'undefined' && socket && !socket._v119PushBound) {
      socket._v119PushBound = true;
      socket.on('incoming-chat-push', handleReliableIncomingPush);
      socket.on('new-message', handleReliableIncomingPush);
    }
  }, 300);
})();
setInterval(() => { fetch('/api/push/vapid-public-key?warm=1').catch(() => {}); }, 240000);
if ('serviceWorker' in navigator) { navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.update())); }

// v123: Unregister stale service workers & re-subscribe cleanly once so only 1 notification ever fires
(function () {
  if ('serviceWorker' in navigator && !localStorage.getItem('pk_sw_v123_cleaned')) {
    navigator.serviceWorker.getRegistrations().then(async (regs) => {
      for (const r of regs) { await r.unregister().catch(() => {}); }
      localStorage.setItem('pk_sw_v123_cleaned', '1');
      window._pkPushRegistered = false;
    }).catch(() => {});
  }
})();

// v127: Native Android System Overlay Chat Head Bridge (Capacitor ChatHeadPlugin)
(function () {
  function getNativeChatHead() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ChatHeadPlugin;
  }

  document.addEventListener('pointerdown', () => {
    const plug = getNativeChatHead();
    if (plug && !window._pkOverlayPermChecked) {
      window._pkOverlayPermChecked = true;
      plug.checkAndRequestPermission().catch(() => {});
    }
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    const plug = getNativeChatHead();
    if (!plug) return;
    if (!document.hidden) {
      plug.hideChatHead().catch(() => {});
    }
  });

  const origSpawn = window.spawnOrUpdateChatHead;
  window.spawnOrUpdateChatHead = function (opts) {
    if (typeof origSpawn === 'function') origSpawn(opts);
    const plug = getNativeChatHead();
    if (plug && opts && opts.incrementUnread) {
      plug.showChatHead({ senderId: String(opts.id || ''), senderName: String(opts.name || 'User') }).catch(() => {});
    }
  };
})();

// v128: Direct native ChatHeadPlugin trigger on incoming socket message + Test button helper
(function () {
  window.testNativeChatHeadOverlay = async function () {
    const plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ChatHeadPlugin;
    if (!plug) {
      alert('ℹ️ Buksan ito sa installed Android APK para sa system-wide floating Chat Head.');
      return;
    }
    const res = await plug.checkAndRequestPermission();
    if (!res || !res.granted) {
      alert('⚠️ I-ON muna ang "Appear on top" para sa Pokpok Messenger, tapos pindutin ulit ito!');
      return;
    }
    await plug.showChatHead({ senderId: 'test', senderName: 'Devine' });
  };

  setInterval(() => {
    if (typeof socket !== 'undefined' && socket && !socket._v128NativeHeadBound) {
      socket._v128NativeHeadBound = true;
      const fireNative = (data) => {
        if (!data || typeof currentUser === 'undefined' || !currentUser) return;
        const myId = String(currentUser._id || '');
        const sId = String(data.senderId || '');
        const rId = String(data.receiverId || '');
        if (!sId || sId === myId || rId !== myId) return;
        const plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ChatHeadPlugin;
        if (plug) {
          plug.showChatHead({ senderId: sId, senderName: String(data.senderName || 'User') }).catch(() => {});
        }
      };
      socket.on('incoming-chat-push', fireNative);
      socket.on('new-message', fireNative);
    }
  }, 300);
})();

// v130: Pre-warm hidden ChatHeadService while app is in foreground so background messages pop the bubble instantly on Android 14+
(function () {
  function preWarmChatHead() {
    const plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ChatHeadPlugin;
    if (plug && !window._pkChatHeadPreWarmed) {
      window._pkChatHeadPreWarmed = true;
      plug.showChatHead({ senderId: '', senderName: 'Pokpok', action: 'HIDE_BUBBLE' }).catch(() => {});
    }
  }
  setTimeout(preWarmChatHead, 1200);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) preWarmChatHead();
  });
})();
// purgeOldHtmlBubble

// v132: Completely remove old in-app HTML chat head elements so ONLY the native Android ChatHeadService exists
(function () {
  window.spawnOrUpdateChatHead = function (opts) {
    const plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ChatHeadPlugin;
    if (plug && opts && opts.incrementUnread) {
      plug.showChatHead({
        senderId: String(opts.id || ''),
        senderName: String(opts.name || 'User'),
        messageText: String(opts.preview || 'Sent you a message')
      }).catch(() => {});
    }
  };
  setInterval(() => {
    document.querySelectorAll('#pokpokChatHeadDock, #pokpokFloatingChatHeads, .pokpok-chat-head-bubble').forEach((el) => el.remove());
  }, 300);
})();

// v133: Master Native Android ChatHeadPlugin Bridge (System Overlay + WakeLock Lockscreen Sound & Notification)
(function () {
  function getNativePlug() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ChatHeadPlugin;
  }

  function triggerAndroidChatHead(senderId, senderName, messageText) {
    const plug = getNativePlug();
    if (!plug) return;
    plug.showChatHead({
      senderId: String(senderId || ''),
      senderName: String(senderName || 'User'),
      messageText: String(messageText || 'Sent you a message'),
      action: 'SHOW_BUBBLE'
    }).catch(() => {});
  }

  // Request 'Appear on top' permission once on first tap & pre-warm hidden service
  document.addEventListener('pointerdown', () => {
    const plug = getNativePlug();
    if (plug && !window._pkOverlayPermV133) {
      window._pkOverlayPermV133 = true;
      plug.checkAndRequestPermission().then((res) => {
        if (res && res.granted) {
          plug.showChatHead({ senderId: '', senderName: 'Pokpok', action: 'HIDE_BUBBLE' }).catch(() => {});
        }
      }).catch(() => {});
    }
  }, { passive: true });

  // Hide floating bubble when user opens Pokpok app, pre-warm service
  document.addEventListener('visibilitychange', () => {
    const plug = getNativePlug();
    if (!plug) return;
    if (!document.hidden) {
      plug.hideChatHead().catch(() => {});
    }
  });

  // Override spawnOrUpdateChatHead so ONLY native Android ChatHead fires (no HTML bubble)
  window.spawnOrUpdateChatHead = function (opts) {
    if (opts && opts.incrementUnread) {
      triggerAndroidChatHead(opts.id, opts.name, opts.preview);
    }
  };

  // Bind directly to socket events so background/lockscreen messages always trigger native Android ChatHead + sound + notif
  let lastNativeMsgKey = '';
  setInterval(() => {
    if (typeof socket !== 'undefined' && socket && !socket._v133NativeMasterBound) {
      socket._v133NativeMasterBound = true;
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
          triggerAndroidChatHead(sId, data.senderName || 'User', preview);
        }
      };
      socket.on('incoming-chat-push', onIncoming);
      socket.on('new-message', onIncoming);
    }
  }, 250);
})();