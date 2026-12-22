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