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

// v124: Hide Samsung/Chrome autofill toolbar (🔑 💳 📍) on PIN input & bind keyboard 'Go' / 'Enter' to Unlock button
(function () {
  const st = document.createElement('style');
  st.textContent = `
    input.pk-pin-masked {
      -webkit-text-security: disc !important;
      text-security: disc !important;
    }
  `;
  document.head.appendChild(st);

  function enhancePinInputs() {
    document.querySelectorAll('input[type="password"], input[maxlength="4"], input[placeholder*="PIN" i]').forEach((inp) => {
      const box = inp.closest('div[id*="pin" i], div[class*="pin" i], .login-overlay');
      if (!box) return;
      const boxText = (box.textContent || '');
      if (!boxText.includes('PIN') && !boxText.includes('Locked:')) return;

      if (inp.type === 'password') {
        inp.type = 'tel';
        inp.classList.add('pk-pin-masked');
      }
      inp.setAttribute('inputmode', 'numeric');
      inp.setAttribute('pattern', '[0-9]*');
      inp.setAttribute('enterkeyhint', 'go');
      inp.setAttribute('autocomplete', 'one-time-code');
      inp.setAttribute('autocorrect', 'off');
      inp.setAttribute('autocapitalize', 'off');
      inp.setAttribute('spellcheck', 'false');
      inp.setAttribute('data-lpignore', 'true');
      inp.setAttribute('data-form-type', 'other');

      if (!inp.dataset.pkGoBound) {
        inp.dataset.pkGoBound = '1';
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.keyCode === 13) {
            e.preventDefault();
            e.stopPropagation();
            const unlockBtn = Array.from(box.querySelectorAll('button')).find((b) =>
              /unlock|save|confirm|open|ok/i.test((b.textContent || '').trim())
            );
            if (unlockBtn) unlockBtn.click();
          }
        });
      }
    });
  }

  setInterval(enhancePinInputs, 250);
  document.addEventListener('focusin', enhancePinInputs, true);
})();

// v125: 0ms MutationObserver + readonly-unlock trick so Samsung Keyboard never opens the 🔑 💳 📍 autofill bar
(function () {
  function stripAutofillFromPin(inp) {
    if (!inp || inp.dataset.pkAutofillStripped) return;
    const box = inp.closest('div[id*="pin" i], div[class*="pin" i], .login-overlay');
    if (!box) return;
    const boxText = (box.textContent || '');
    if (!boxText.includes('PIN') && !boxText.includes('Locked:')) return;

    inp.dataset.pkAutofillStripped = '1';
    inp.type = 'tel';
    inp.classList.add('pk-pin-masked');
    inp.name = 'pin_digits_' + Math.random().toString(36).slice(2, 7);
    inp.setAttribute('autocomplete', 'off');
    inp.setAttribute('autocorrect', 'off');
    inp.setAttribute('autocapitalize', 'off');
    inp.setAttribute('spellcheck', 'false');
    inp.setAttribute('inputmode', 'numeric');
    inp.setAttribute('enterkeyhint', 'go');
    inp.setAttribute('data-lpignore', 'true');
    inp.setAttribute('data-1p-ignore', 'true');
    inp.setAttribute('data-bwignore', 'true');
    inp.setAttribute('data-form-type', 'other');
    inp.setAttribute('aria-autocomplete', 'none');

    // Briefly set readonly before focus so Android IME treats it as plain non-autofill input
    inp.setAttribute('readonly', 'readonly');
    setTimeout(() => {
      inp.removeAttribute('readonly');
      try { inp.focus(); } catch (e) {}
    }, 60);
  }

  const obs = new MutationObserver(() => {
    document.querySelectorAll('input').forEach(stripAutofillFromPin);
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
  document.querySelectorAll('input').forEach(stripAutofillFromPin);
})();