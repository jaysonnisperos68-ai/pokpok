(function () {
  if (!document.getElementById('pokpokSmoothMessengerCss')) {
    const st = document.createElement('style');
    st.id = 'pokpokSmoothMessengerCss';
    st.textContent = `
      html, body {
        height: 100dvh !important;
        overscroll-behavior-y: none !important;
        -webkit-tap-highlight-color: transparent !important;
        scroll-behavior: smooth;
      }

      /* Smooth 60fps GPU-accelerated panel transitions */
      .sidebar, .chat-area, #chatArea, #sidebar {
        transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease !important;
        will-change: transform;
      }

      /* Smooth scrolling & momentum on mobile */
      #messagesContainer, .messages-container, .chat-list, #chatList, .stories-bar, #storiesRow {
        -webkit-overflow-scrolling: touch !important;
        scroll-behavior: smooth !important;
      }

      /* Tactile Messenger press feedback on chat items & buttons */
      .chat-item, .user-item, button, .dots-btn {
        transition: transform 0.14s cubic-bezier(0.2, 0.8, 0.2, 1), background-color 0.16s ease, opacity 0.16s ease !important;
      }
      .chat-item:active, .user-item:active, button:active {
        transform: scale(0.97) !important;
      }

      /* Subtle spring pop-in for incoming/outgoing bubbles */
      @keyframes messengerBubblePop {
        0% { opacity: 0; transform: translateY(8px) scale(0.96); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
      .message-row, .msg-row, [id^="msg-row-"] {
        animation: messengerBubblePop 0.2s cubic-bezier(0.22, 1, 0.36, 1);
      }

      /* Smooth modal backdrop & card spring entrance */
      @keyframes messengerModalIn {
        0% { opacity: 0; transform: translateY(16px) scale(0.96); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
      .login-overlay[style*="display: flex"] .login-card,
      .login-overlay[style*="display:flex"] .login-card {
        animation: messengerModalIn 0.22s cubic-bezier(0.22, 1, 0.36, 1);
      }

      /* Clean scrollbar look like native mobile Messenger */
      ::-webkit-scrollbar { width: 4px; height: 4px; }
      ::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.28); border-radius: 99px; }
      ::-webkit-scrollbar-track { background: transparent; }
    `;
    document.head.appendChild(st);
  }

  // Native Messenger Swipe-Right from Left Edge to go Back to Chat List on Mobile
  let touchStartX = 0;
  let touchStartY = 0;
  document.addEventListener('touchstart', (e) => {
    if (!e.touches || !e.touches[0]) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  document.addEventListener('touchend', (e) => {
    if (!e.changedTouches || !e.changedTouches[0]) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = Math.abs(e.changedTouches[0].clientY - touchStartY);
    if (window.innerWidth <= 820 && touchStartX <= 36 && dx > 75 && dy < 55) {
      const backBtn = document.getElementById('mobileBackBtn') || document.querySelector('.mobile-back-btn, [onclick*="closeMobileChat"]');
      if (backBtn && backBtn.offsetParent !== null) {
        backBtn.click();
      }
    }
  }, { passive: true });

  // Keep latest messages smoothly scrolled into view when mobile keyboard opens
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      const box = document.getElementById('messagesContainer') || document.querySelector('.messages-container');
      if (box) {
        requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
      }
    });
  }
})();
(function () {
  const unlockedThisSession = new Set();

  function getActiveRoomKey() {
    if (typeof activeChat === 'undefined' || !activeChat) return '';
    return typeof getRoomId === 'function' ? String(getRoomId(activeChat.id)) : String(activeChat.id);
  }

  function getSavedRoomPin(roomKey) {
    if (!roomKey) return '';
    try {
      return localStorage.getItem('chatPin_' + roomKey) || localStorage.getItem('pin_' + roomKey) || '';
    } catch (e) { return ''; }
  }

  function enforceStrictPinShield() {
    const roomKey = getActiveRoomKey();
    const msgBox = document.getElementById('messagesContainer') || document.querySelector('.messages-container');
    if (!msgBox) return;

    const savedPin = getSavedRoomPin(roomKey);
    const existingShield = document.getElementById('strictConvoPinShield');

    if (!roomKey || !savedPin || unlockedThisSession.has(roomKey)) {
      if (existingShield) existingShield.remove();
      msgBox.style.filter = '';
      msgBox.style.pointerEvents = '';
      return;
    }

    msgBox.style.filter = 'blur(18px)';
    msgBox.style.pointerEvents = 'none';

    if (!existingShield) {
      const host = msgBox.parentElement || document.body;
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

      const shield = document.createElement('div');
      shield.id = 'strictConvoPinShield';
      shield.style.cssText = 'position:absolute; inset:56px 0 64px 0; z-index:9650; background:rgba(15,23,42,0.92); backdrop-filter:blur(16px); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; text-align:center; color:#fff; animation:messengerModalIn 0.2s ease;';
      shield.innerHTML = `
        <div style="font-size:44px; margin-bottom:8px;">🔒</div>
        <h3 style="margin:0 0 6px; font-size:18px; font-weight:900;">Locked Conversation</h3>
        <p style="margin:0 0 16px; font-size:12.5px; color:#cbd5e1; max-width:260px;">
          I-enter ang 4-Digit PIN para mabasa ang mga mensahe sa convo na ito.
        </p>
        <input id="strictPinUnlockInput" type="password" inputmode="numeric" maxlength="4" placeholder="••••" style="width:150px; text-align:center; letter-spacing:10px; font-size:22px; font-weight:900; padding:10px; border-radius:14px; border:1.5px solid #38bdf8; background:rgba(30,41,59,0.95); color:#fff; margin-bottom:12px; outline:none;">
        <button type="button" id="strictPinUnlockBtn" style="background:linear-gradient(135deg,#0084ff,#8b5cf6); color:#fff; border:none; padding:10px 26px; border-radius:14px; font-size:14px; font-weight:800; cursor:pointer;">
          🔓 Unlock Conversation
        </button>
        <div id="strictPinErrText" style="color:#f87171; font-size:12px; font-weight:700; margin-top:8px; min-height:16px;"></div>
      `;
      host.appendChild(shield);

      const inp = shield.querySelector('#strictPinUnlockInput');
      const btn = shield.querySelector('#strictPinUnlockBtn');
      const err = shield.querySelector('#strictPinErnText');

      const tryUnlock = () => {
        const val = (inp.value || '').trim();
        if (val === savedPin) {
          unlockedThisSession.add(roomKey);
          shield.remove();
          msgBox.style.filter = '';
          msgBox.style.pointerEvents = '';
        } else {
          err.textContent = '❌ Maling PIN. Subukan ulit.';
          inp.value = '';
          inp.focus();
        }
      };

      btn.onclick = tryUnlock;
      inp.addEventListener('input', () => {
        if ((inp.value || '').length === 4) tryUnlock();
      });
      setTimeout(() => inp.focus(), 80);
    }
  }

  let lastSeenRoom = '';
  setInterval(() => {
    const curRoom = getActiveRoomKey();
    if (lastSeenRoom && lastSeenRoom !== curRoom) {
      unlockedThisSession.delete(lastSeenRoom);
    }
    lastSeenRoom = curRoom;
    enforceStrictPinShield();
  }, 150);
})();
(function () {
  function getCurRoom() {
    if (typeof activeChat === 'undefined' || !activeChat) return '';
    return typeof getRoomId === 'function' ? String(getRoomId(activeChat.id)) : String(activeChat.id);
  }

  let lastRoomId = '';

  document.addEventListener('pointerdown', (e) => {
    const row = e.target.closest('.chat-item, .user-item, [onclick*="openChat"], [onclick*="selectUser"]');
    if (row) {
      const box = document.getElementById('messagesContainer') || document.querySelector('.messages-container');
      if (box) box.innerHTML = '';
    }
  }, true);

  setInterval(() => {
    const room = getCurRoom();
    const box = document.getElementById('messagesContainer') || document.querySelector('.messages-container');
    if (!box) return;

    if (room !== lastRoomId) {
      lastRoomId = room;
      box.innerHTML = '';
    }

    if (!room) return;
    box.querySelectorAll('.message-row, .msg-row, [id^="msg-row-"]').forEach((el) => {
      if (!el.dataset.strictRoom) {
        el.dataset.strictRoom = room;
      } else if (el.dataset.strictRoom !== room) {
        el.remove();
      }
    });
  }, 30);
})();
(function () {
  if (!document.getElementById('realMessengerSmoothCss')){
    const st = document.createElement('style');
    st.id = 'realMessengerSmoothCss';
    st.textContent = `#keyframes messengerShimmer { 0% { opacity: 0.35; } 50% { opacity: 0.75; } 100% { opacity: 0.35; } } .msg-skeleton-bubble { height: 34px; border-radius: 18px; background: rgba(148,163,184,0.22); margin: 8px 14px; animation: messengerShimmer 1.1s infinite; }`;
    document.head.appendChild(st);
  }

  function getCurrentChatPartnerName() {
    if (typeof activeChat !== 'undefined' && activeChat && activeChat.name) {
      return String(activeChat.name).trim().toLowerCase();
    }
    const hdr = document.getElementById('chatHeaderName') || document.querySelector('#chatArea h3, .chat-header h3, [class*="header-name"]');
    return hdr ? (hdr.textContent || '').trim().toLowerCase() : '';
  }

  function isGroupChat() {
    if (typeof activeChat !== 'undefined' && activeChat) {
      return !!(activeChat.isGroup || String(activeChat.id) === 'global' || String(activeChat.id).startsWith('group_'));
    }
    return false;
  }

  function showMessengerSkeleton(box) {
    if (!box) return;
    box.innerHTML = '<div class="msg-skeleton-bubble" style="width:58%;"></div><div class="msg-skeleton-bubble" style="width:46%; margin-left:auto;"></div><div class="msg-skeleton-bubble" style="width:66%;"></div><div class="msg-skeleton-bubble" style="width:40%; margin-left:auto;"></div>';
  }

  function purgeForeignBubbles(box) {
    if (!box) return;
    if (isGroupChat()) return;
    const partner = getCurrentChatPartnerName();
    const myName = (typeof currentUser !== 'undefined' && currentUser?.name) ? String(currentUser.name).trim().toLowerCase() : '';
    if (!partner || !myName) return;

    box.querySelectorAll('.message-row, .msg-row, [id^="msg-row-"]').forEach((row) => {
      const senderEl = row.querySelector('.sender-name, .msg-sender, small, [class*="sender"]');
      if (senderEl) {
        const sName = (senderEl.textContent || '').trim().toLowerCase();
        if (sName && sName !== partner && sName !== myName && !sName.includes(partner) && !sName.includes(myName)) {
          row.remove();
        }
      }
    });
  }

  let lastPartner = '';
  document.addEventListener('pointerdown', (e) => {
    const item = e.target.closest('.chat-item, .user-item, [onclick*="openChat"], [onclick*="selectUser"]');
    if (item) {
      const box = document.getElementById('messagesContainer') || document.querySelector('.messages-container');
      showMessengerSkeleton(box);
    }
  }, true);

  setInterval(() => {
    const box = document.getElementById('messagesContainer') || document.querySelector('.messages-container');
    if (!box) return;
    const partner = getCurrentChatPartnerName();
    if (partner && partner !== lastPartner) {
      lastPartner = partner;
      showMessengerSkeleton(box);
    }
    purgeForeignBubbles(box);
  }, 20);
})();