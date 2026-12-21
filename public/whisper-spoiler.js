(function () {
  function ensureWhisperModal() {
    if (document.getElementById('whisperModalOverlay')) return;
    const ov = document.createElement('div');
    ov.id = 'whisperModalOverlay';
    ov.className = 'login-overlay';
    ov.style.cssText = 'display:none; z-index:9795;';
    ov.onclick = () => { ov.style.display = 'none'; };
    ov.innerHTML = `
      <div class="login-card" style="max-width:400px; width:92%; text-align:left;" onclick="event.stopPropagation()">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(128,128,128,0.2); padding-bottom:10px; margin-bottom:10px;">
          <h3 style="font-size:17px; margin:0;">🤫 Whisper / Spoiler Message</h3>
          <button type="button" class="dots-btn" onclick="document.getElementById('whisperModalOverlay').style.display='none'">✕</button>
        </div>
        <label style="font-size:12px; font-weight:700; color:var(--text-sub);">HINT / LABEL (Kita agad bago buksan)</label>
        <input type="text" id="whisperHintInput" placeholder="hal. Secret lang natin 🤫 o Spoiler Alert!" style="margin-top:4px; margin-bottom:10px;">
        <label style="font-size:12px; font-weight:700; color:var(--text-sub);">HIDDEN MESSAGE (Naka-blur hanggang i-tap)</label>
        <textarea id="whisperSecretInput" rows="3" placeholder="I-type ang sikreto o surprise message dito..." style="width:100%; margin-top:4px; margin-bottom:12px; padding:10px; border-radius:10px; border:1px solid rgba(128,128,128,0.3); background:var(--bg-input); color:var(--text-main); font-family:inherit; font-size:13.5px; resize:none;"></textarea>
        <button type="button" onclick="submitWhisperMessage()" style="background:linear-gradient(135deg,#8b5cf6,#6d28d9); color:#fff; border:none; padding:11px; border-radius:11px; font-size:14px; font-weight:800; cursor:pointer; width:100%;">
          🤫 Send Whisper Message
        </button>
      </div>
    `;
    document.body.appendChild(ov);
  }

  window.openWhisperModal = function () {
    ensureWhisperModal();
    document.getElementById('whisperHintInput').value = '';
    document.getElementById('whisperSecretInput').value = '';
    document.getElementById('whisperModalOverlay').style.display = 'flex';
  };

  window.submitWhisperMessage = function () {
    const hint = (document.getElementById('whisperHintInput')?.value || '').trim() || 'Secret Whisper 🤫';
    const secret = (document.getElementById('whisperSecretInput')?.value || '').trim();
    if (!secret) {
      alert('I-type muna ang hidden message.');
      return;
    }
    if (typeof activeChat === 'undefined' || !activeChat || typeof currentUser === 'undefined' || !currentUser) return;

    const payload = `[WHISPER_MSG]|${encodeURIComponent(hint)}|${encodeURIComponent(secret)}`;
    const msgObj = {
      senderId: String(currentUser._id),
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar || '',
      senderColor: currentUser.color || '#8b5cf6',
      receiverId: String(activeChat.id),
      room: typeof getRoomId === 'function' ? getRoomId(activeChat.id) : String(activeChat.id),
      text: payload,
      createdAt: new Date().toISOString()
    };

    if (typeof socket !== 'undefined' && socket) {
      socket.emit('send-message', msgObj);
    }
    document.getElementById('whisperModalOverlay').style.display = 'none';
  };

  window.toggleWhisperReveal = function (cardEl) {
    const textEl = cardEl.querySelector('.whisper-secret-body');
    const badgeEl = cardEl.querySelector('.whisper-toggle-badge');
    if (!textEl || !badgeEl) return;
    const isHidden = textEl.dataset.revealed !== '1';
    if (isHidden) {
      textEl.dataset.revealed = '1';
      textEl.style.filter = 'none';
      textEl.style.opacity = '1';
      badgeEl.textContent = '🙈 Tap to Hide';
    } else {
      textEl.dataset.revealed = '0';
      textEl.style.filter = 'blur(7px)';
      textEl.style.opacity = '0.65';
      badgeEl.textContent = '👁️ Tap to Reveal';
    }
  };

  function upgradeWhisperBubbles() {
    document.querySelectorAll('[id^="bubble-text-"]').forEach((el) => {
      if (el.dataset.whisperRendered === '1') return;
      const rawText = (el.textContent || '').trim();
      if (!rawText.startsWith('[WHISPER_MSG]|')) return;

      const parts = rawText.split('|');
      const hint = decodeURIComponent(parts[1] || 'Secret Whisper 🤫').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const secret = decodeURIComponent(parts[2] || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');

      el.dataset.whisperRendered = '1';
      el.innerHTML = `
        <div onclick="event.stopPropagation(); toggleWhisperReveal(this)" style="min-width:220px; max-width:320px; background:linear-gradient(135deg,#1e1b4b,#312e81); border:1.5px solid #a78bfa; border-radius:15px; padding:11px 13px; color:#fff; cursor:pointer; user-select:none;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:11px; font-weight:800; color:#c4b5fd; letter-spacing:0.4px;">
            <span>🤫 ${hint}</span>
            <span class="whisper-toggle-badge" style="background:rgba(255,255,255,0.16); padding:2px 8px; border-radius:8px; font-size:10.5px; white-space:nowrap;">👁️ Tap to Reveal</span>
          </div>
          <div class="whisper-secret-body" data-revealed="0" style="margin-top:8px; font-size:14px; font-weight:600; line-height:1.4; color:#f8fafc; filter:blur(7px); opacity:0.65; transition:filter 0.25s ease, opacity 0.25s ease; word-break:break-word;">
            ${secret}
          </div>
        </div>
      `;
    });
  }

  function injectWhisperButton() {
    const targets = [
      document.getElementById('cleanSettingsConvoTools'),
      document.getElementById('convoToolsSettingsBox')
    ];
    targets.forEach((box) => {
      if (box && !box.querySelector('.whisper-tool-btn')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'whisper-tool-btn';
        btn.style.cssText = 'display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;';
        btn.innerHTML = '<span style="font-size:18px;">🤫</span><span>Whisper / Spoiler Message</span>';
        btn.onclick = () => {
          document.querySelectorAll('.login-overlay').forEach((ov) => {
            if (ov.id !== 'whisperModalOverlay') ov.style.display = 'none';
          });
          openWhisperModal();
        };
        box.insertBefore(btn, box.children[2] || null);
      }
    });
  }

  setInterval(() => {
    injectWhisperButton();
    upgradeWhisperBubbles();
  }, 500);
})();