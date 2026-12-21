(function () {
  let lastNudgeSentAt = 0;

  // 1. Inject screen shake CSS animation
  if (!document.getElementById('nudgeShakeCss')) {
    const st = document.createElement('style');
    st.id = 'nudgeShakeCss';
    st.textContent = `
      @keyframes pokpokNudgeShake {
        0%, 100% { transform: translate(0, 0) rotate(0deg); }
        10% { transform: translate(-10px, -6px) rotate(-1.2deg); }
        20% { transform: translate(10px, 6px) rotate(1.2deg); }
        30% { transform: translate(-12px, 4px) rotate(-1.5deg); }
        40% { transform: translate(12px, -4px) rotate(1.5deg); }
        50% { transform: translate(-8px, -6px) rotate(-1deg); }
        60% { transform: translate(8px, 6px) rotate(1deg); }
        70% { transform: translate(-6px, 3px) rotate(-0.6deg); }
        80% { transform: translate(6px, -3px) rotate(0.6deg); }
        90% { transform: translate(-3px, 2px) rotate(0deg); }
      }
      .pokpok-nudging-screen {
        animation: pokpokNudgeShake 0.85s ease-in-out 2 !important;
      }
    `;
    document.head.appendChild(st);
  }

  // 2. Loud Wake-Up Ring / Chime using Web Audio API
  function playLoudNudgeRing() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [880, 1174.66, 880, 1318.51, 1046.5, 1318.51];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
        gain.gain.setValueAtTime(0.32, ctx.currentTime + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.13);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.14);
        osc.stop(ctx.currentTime + idx * 0.14 + 0.135);
      });
    } catch (e) {}
  }

  // 3. Trigger visual shake + vibration + sound + banner
  function triggerIncomingNudgeEffect(senderName) {
    document.body.classList.remove('pokpok-nudging-screen');
    void document.body.offsetWidth;
    document.body.classList.add('pokpok-nudging-screen');
    setTimeout(() => document.body.classList.remove('pokpok-nudging-screen'), 1900);

    if (navigator.vibrate) {
      try { navigator.vibrate([300, 120, 300, 120, 450]); } catch (e) {}
    }
    playLoudNudgeRing();

    const oldBanner = document.getElementById('incomingNudgeAlertBanner');
    if (oldBanner) oldBanner.remove();

    const banner = document.createElement('div');
    banner.id = 'incomingNudgeAlertBanner';
    banner.style.cssText = 'position:fixed; top:14px; left:50%; transform:translateX(-50%); z-index:9995; background:linear-gradient(135deg,#f59e0b,#dc2626); color:#fff; padding:12px 18px; border-radius:20px; font-size:13.5px; font-weight:900; box-shadow:0 12px 30px rgba(0,0,0,0.55); border:2px solid #fef08a; display:flex; align-items:center; gap:10px; cursor:pointer; max-width:92vw;';
    banner.innerHTML = `<span style="font-size:20px;">🔔</span><span>${String(senderName || 'Someone').replace(/</g, '&lt;')} sent you a Wake-Up Nudge!</span><span style="background:rgba(0,0,0,0.3); padding:2px 8px; border-radius:10px; font-size:11px;">OK</span>`;
    banner.onclick = () => banner.remove();
    document.body.appendChild(banner);
    setTimeout(() => { if (banner.parentElement) banner.remove(); }, 7000);
  }

  // 4. Send Nudge action
  window.sendWakeUpNudge = function () {
    if (typeof activeChat === 'undefined' || !activeChat || typeof currentUser === 'undefined' || !currentUser) return;
    const now = Date.now();
    if (now - lastNudgeSentAt < 8000) {
      const waitSec = Math.ceil((8000 - (now - lastNudgeSentAt)) / 1000);
      alert(`Maghintay muna ng ${waitSec}s bago magpadala ulit ng Nudge.`);
      return;
    }
    lastNudgeSentAt = now;

    const room = typeof getRoomId === 'function' ? getRoomId(activeChat.id) : String(activeChat.id);
    if (typeof socket !== 'undefined' && socket) {
      socket.emit('send-nudge-buzz', {
        room,
        senderId: String(currentUser._id),
        senderName: currentUser.name || 'User',
        receiverId: String(activeChat.id)
      });
      socket.emit('send-message', {
        senderId: String(currentUser._id),
        senderName: currentUser.name,
        senderAvatar: currentUser.avatar || '',
        senderColor: currentUser.color || '#f59e0b',
        receiverId: String(activeChat.id),
        room,
        text: `🔔 ${currentUser.name} sent a Wake-Up Nudge!`,
        createdAt: new Date().toISOString()
      });
    }

    // Subtle local feedback shake so sender knows it fired
    document.body.classList.remove('pokpok-nudging-screen');
    void document.body.offsetWidth;
    document.body.classList.add('pokpok-nudging-screen');
    setTimeout(() => document.body.classList.remove('pokpok-nudging-screen'), 900);
  };

  if (typeof socket !== 'undefined' && socket) {
    socket.on('receive-nudge-buzz', ({ senderId, senderName, receiverId, room }) => {
      if (!currentUser) return;
      if (String(senderId) === String(currentUser._id)) return;
      const activeRoom = (typeof activeChat !== 'undefined' && activeChat && typeof getRoomId === 'function')
        ? getRoomId(activeChat.id)
        : '';
      if (String(receiverId) === String(currentUser._id) || (room && room === activeRoom) || room === 'global') {
        triggerIncomingNudgeEffect(senderName);
      }
    });
  }

  function injectNudgeToolButton() {
    const targets = [
      document.getElementById('cleanSettingsConvoTools'),
      document.getElementById('convoToolsSettingsBox')
    ];
    targets.forEach((box) => {
      if (box && !box.querySelector('.nudge-buzz-tool-btn')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nudge-buzz-tool-btn';
        btn.style.cssText = 'display:flex; align-items:center; gap:10px; background:linear-gradient(135deg,rgba(245,158,11,0.22),rgba(220,38,38,0.22)); color:var(--text-main); border:1px solid rgba(245,158,11,0.45); padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:800; cursor:pointer; width:100%;';
        btn.innerHTML = '<span style="font-size:18px;">🔔</span><span>Send Nudge / Wake-Up Buzz</span>';
        btn.onclick = () => {
          document.querySelectorAll('.login-overlay').forEach((ov) => { ov.style.display = 'none'; });
          sendWakeUpNudge();
        };
        box.insertBefore(btn, box.children[1] || null);
      }
    });
  }

  setInterval(injectNudgeToolButton, 500);
})();