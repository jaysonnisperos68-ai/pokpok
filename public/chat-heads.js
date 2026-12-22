(function () {
  if (document.getElementById('pokpokChatHeadsDock')) return;

  const st = document.createElement('style');
  st.id = 'pokpokChatHeadsCss';
  st.textContent = `
    #pokpokChatHeadsDock {
      position: fixed;
      right: 12px;
      top: 120px;
      z-index: 9650;
      display: flex;
      flex-direction: column;
      gap: 10px;
      pointer-events: none;
    }
    .pk-chat-head {
      width: 54px;
      height: 54px;
      border-radius: 50%;
      position: relative;
      pointer-events: auto;
      cursor: grab;
      user-select: none;
      touch-action: none;
      box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45), 0 0 0 2.5px #0084ff;
      background: #1e293b;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 19px;
      transition: transform 0.18s ease, box-shadow 0.18s ease;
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
      min-width: 20px;
      height: 20px;
      padding: 0 5px;
      border-radius: 99px;
      background: #ef4444;
      color: #fff;
      font-size: 11px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 6px rgba(0,0,0,0.45);
      border: 2px solid #000;
    }
    .pk-chat-head-close {
      position: absolute;
      bottom: -4px;
      left: -4px;
      width: 19px;
      height: 19px;
      border-radius: 50%;
      background: rgba(15, 23, 42, 0.92);
      color: #e2e8f0;
      border: 1px solid rgba(255,255,255,0.25);
      font-size: 10px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .pk-chat-head-tip {
      position: absolute;
      right: 64px;
      top: 50%;
      transform: translateY(-50%);
      background: rgba(15, 23, 42, 0.94);
      color: #fff;
      padding: 6px 11px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      max-width: 180px;
      overflow: hidden;
      text-overflow: ellipsis;
      box-shadow: 0 6px 18px rgba(0,0,0,0.4);
      border: 1px solid rgba(255,255,255,0.12);
      pointer-events: none;
      animation: pkTipFade 3.2s forwards;
    }
    @keyframes pkTipFade {
      0%, 75% { opacity: 1; }
      100% { opacity: 0; }
    }
  `;
  document.head.appendChild(st);

  const dock = document.createElement('div');
  dock.id = 'pokpokChatHeadsDock';
  document.body.appendChild(dock);

  const headsMap = new Map();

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
      el.setPointerCapture(e.pointerId);

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
        if (!moved) return;
        el.style.position = 'fixed';
        el.style.right = 'auto';
        el.style.left = Math.max(6, Math.min(window.innerWidth - 60, origLeft + dx)) + 'px';
        el.style.top = Math.max(60, Math.min(window.innerHeight - 75, origTop + dy)) + 'px';
      };

      const onUp = (ev) => {
        el.releasePointerCapture(ev.pointerId);
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
        if (moved) {
          const rectNow = el.getBoundingClientRect();
          const snapRight = (rectNow.left + rectNow.width / 2) >= window.innerWidth / 2;
          el.style.left = snapRight ? (window.innerWidth - 66) + 'px' : '12px';
          el.dataset.justDragged = '1';
          setTimeout(() => { delete el.dataset.justDragged; }, 120);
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
      setTimeout(() => tip.remove(), 3300);
    }
  };

  // Listen for incoming socket messages and pop up Chat Head if not currently viewing that sender
  function bindChatHeadSocket() {
    if (typeof socket === 'undefined' || !socket || socket._chatHeadsBound) return;
    socket._chatHeadsBound = true;
    socket.on('new-message', (msg) => {
      if (!msg || typeof currentUser === 'undefined' || !currentUser) return;
      const myId = String(currentUser._id || '');
      const senderId = String(msg.senderId || '');
      const receiverId = String(msg.receiverId || '');
      if (!senderId || senderId === myId) return;
      // Only pop up for direct messages addressed to me (or active group if not open)
      const isForMe = receiverId === myId;
      if (!isForMe) return;

      const isCurrentlyOpen = (typeof activeChat !== 'undefined' && activeChat && String(activeChat.id) === senderId);
      const chatAreaVisible = document.querySelector('.main-chat') && getComputedStyle(document.querySelector('.main-chat')).display !== 'none';
      if (isCurrentlyOpen && chatAreaVisible) return;

      window.spawnOrUpdateChatHead({
        id: senderId,
        name: msg.senderName || 'User',
        avatar: msg.senderAvatar || '',
        color: msg.senderColor || '#0084ff',
        preview: msg.text || (msg.image ? '📷 Sent a photo' : 'New message'),
        incrementUnread: true
      });
    });
  }

  // Add a quick "Pop Chat Head" button inside Chat Settings modal if present
  function injectPinChatHeadBtn() {
    const targets = [
      document.getElementById('cleanSettingsConvoTools'),
      document.getElementById('convoToolsSettingsBox')
    ];
    targets.forEach((box) => {
      if (box && !box.querySelector('.pin-chat-head-btn')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pin-chat-head-btn';
        btn.style.cssText = 'display:flex; align-items:center; gap:10px; background:rgba(0,132,255,0.16); color:var(--text-main); border:1px solid rgba(0,132,255,0.4); padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:800; cursor:pointer; width:100%;';
        btn.innerHTML = '<span style="font-size:18px;">💬</span><span>Pop Floating Chat Head</span>';
        btn.onclick = () => {
          document.querySelectorAll('.login-overlay').forEach((ov) => { ov.style.display = 'none'; });
          if (typeof activeChat !== 'undefined' && activeChat) {
            window.spawnOrUpdateChatHead({
              id: activeChat.id,
              name: activeChat.name,
              avatar: activeChat.avatar,
              color: activeChat.color,
              preview: 'Pinned Chat Head',
              incrementUnread: false
            });
          }
        };
        box.appendChild(btn);
      }
    });
  }

  setInterval(() => {
    bindChatHeadSocket();
    injectPinChatHeadBtn();
  }, 500);
})();