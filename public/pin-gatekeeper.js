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

// v126: Built-in sleek PIN Numpad (suppresses Samsung Keyboard & its 🔑 💳 📍 autofill bar 100%)
(function () {
  const st = document.createElement('style');
  st.textContent = `
    .pk-numpad-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-top: 12px;
      width: 100%;
    }
    .pk-numpad-key {
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 12px;
      padding: 12px 0;
      font-size: 19px;
      font-weight: 800;
      cursor: pointer;
      user-select: none;
      touch-action: manipulation;
      transition: transform 0.08s ease, background 0.12s ease;
    }
    .pk-numpad-key:active {
      transform: scale(0.94);
      background: rgba(0, 132, 255, 0.45);
    }
    .pk-numpad-key.pk-key-del {
      background: rgba(239, 68, 68, 0.22);
      color: #fca5a5;
      font-size: 17px;
    }
    .pk-numpad-key.pk-key-go {
      background: #0084ff;
      color: #fff;
      font-size: 16px;
      border-color: #38bdf8;
    }
  `;
  document.head.appendChild(st);

  function attachCustomNumpad(inp) {
    if (!inp || inp.dataset.pkCustomPadAttached) return;
    const box = inp.closest('div[id*="pin" i], div[class*="pin" i], .login-overlay');
    if (!box) return;
    const boxText = (box.textContent || '');
    if (!boxText.includes('PIN') && !boxText.includes('Locked:')) return;

    inp.dataset.pkCustomPadAttached = '1';
    inp.setAttribute('inputmode', 'none');
    inp.setAttribute('readonly', 'readonly');
    inp.style.caretColor = 'transparent';
    inp.style.textAlign = 'center';
    inp.style.letterSpacing = '8px';
    inp.style.fontSize = '22px';

    // Blur native keyboard immediately if ever focused on mobile
    inp.addEventListener('focus', () => {
      if (window.innerWidth <= 820) {
        try { inp.blur(); } catch (e) {}
      }
    });

    const maxLen = parseInt(inp.getAttribute('maxlength') || '4', 10) || 4;
    const triggerUnlock = () => {
      const unlockBtn = Array.from(box.querySelectorAll('button')).find((b) =>
        !b.classList.contains('pk-numpad-key') &&
        /unlock|save|confirm|open|ok/i.test((b.textContent || '').trim())
      );
      if (unlockBtn) unlockBtn.click();
    };

    const pad = document.createElement('div');
    pad.className = 'pk-numpad-grid';
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'Go'];
    keys.forEach((k) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pk-numpad-key' + (k === '⌫' ? ' pk-key-del' : '') + (k === 'Go' ? ' pk-key-go' : '');
      btn.textContent = k;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cur = String(inp.value || '');
        if (k === '⌫') {
          inp.value = cur.slice(0, -1);
          inp.dispatchEvent(new Event('input', { bubbles: true }));
        } else if (k === 'Go') {
          triggerUnlock();
        } else if (cur.length < maxLen) {
          inp.value = cur + k;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      pad.appendChild(btn);
    });

    inp.insertAdjacentElement('afterend', pad);
  }

  // Also keep physical keyboard digits + Enter working on laptop
  document.addEventListener('keydown', (e) => {
    const activeInp = Array.from(document.querySelectorAll('input[data-pk-custom-pad-attached="1"]')).find((el) => el.offsetParent !== null);
    if (!activeInp) return;
    const maxLen = parseInt(activeInp.getAttribute('maxlength') || '4', 10) || 4;
    const cur = String(activeInp.value || '');
    if (/^[0-9]$/.test(e.key) && cur.length < maxLen) {
      e.preventDefault();
      activeInp.value = cur + e.key;
      activeInp.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      activeInp.value = cur.slice(0, -1);
      activeInp.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const box = activeInp.closest('div[id*="pin" i], div[class*="pin" i], .login-overlay');
      const unlockBtn = box && Array.from(box.querySelectorAll('button')).find((b) =>
        !b.classList.contains('pk-numpad-key') &&
        /unlock|save|confirm|open|ok/i.test((b.textContent || '').trim())
      );
      if (unlockBtn) unlockBtn.click();
    }
  });

  setInterval(() => {
    document.querySelectorAll('input').forEach(attachCustomNumpad);
  }, 150);
})();

// v141: Ensure custom PIN numpad + dot screen NEVER attaches to AI Effect Prompt or Chat Theme inputs
(function () {
  function cleanAiPromptNumpad() {
    document.querySelectorAll('input, textarea').forEach((el) => {
      const ph = (el.placeholder || '') + ' ' + (el.id || '') + ' ' + (el.name || '');
      const isAiOrChatInput = /firework|sakura|prompt|effect|search|message|name|email/i.test(ph) && !/pin/i.test(ph);
      if (isAiOrChatInput) {
        el.style.display = '';
        el.style.opacity = '1';
        el.style.position = '';
        el.style.pointerEvents = 'auto';
        const parent = el.parentElement;
        if (parent) {
          parent.querySelectorAll('[id*="numpad"], [class*="numpad"], [id*="pinPad"], [class*="pin-pad"], [id*="dot"], [class*="dot-display"]').forEach((pad) => {
            if (!pad.closest('#pinGateModal, #pinLockModal, [data-pin-modal="true"]')) {
              pad.remove();
            }
          });
          // Remove any injected sibling wrapper containing 1-9 keypad buttons next to AI Effect Prompt
          Array.from(parent.children).forEach((child) => {
            if (child !== el && child.tagName !== 'BUTTON' && /1\s*2\s*3/.test((child.innerText || '').replace(/\s+/g, ' '))) {
              child.remove();
            }
          });
        }
      }
    });
  }
  setInterval(cleanAiPromptNumpad, 200);
  document.addEventListener('DOMContentLoaded', cleanAiPromptNumpad);
})();