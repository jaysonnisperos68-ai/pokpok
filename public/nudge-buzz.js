(function () {
  let lastNudgeSentAt = 0;
  let activeAlarmInterval = null;
  let activeVibrateInterval = null;
  let activeAutoStopTimer = null;

  if (!document.getElementById('nudgeShakeCss')) {
    const st = document.createElement('style');
    st.id = 'nudgeShakeCss';
    st.textContent = `
      @keyframes pokpokNudgeShake {
        0%, 100% { transform: translate(0, 0) rotate(0deg); }
        15% { transform: translate(-11px, -6px) rotate(-1.3deg); }
        30% { transform: translate(11px, 6px) rotate(1.3deg); }
        45% { transform: translate(-12px, 4px) rotate(-1.5deg); }
        60% { transform: translate(12px, -4px) rotate(1.5deg); }
        75% { transform: translate(-7px, -5px) rotate(-0.8deg); }
        90% { transform: translate(7px, 5px) rotate(0.8deg); }
      }
      @keyframes pokpokWakeFlash {
        0%, 100% { background: rgba(185, 28, 28, 0.92); }
        50% { background: rgba(217, 119, 6, 0.94); }
      }
      .pokpok-nudging-screen {
        animation: pokpokNudgeShake 0.75s ease-in-out infinite !important;
      }
      .pokpok-wakeup-modal-bg {
        animation: pokpokWakeFlash 0.9s ease-in-out infinite !important;
      }
    `;
    document.head.appendChild(st);
  }

  function playAlarmBurst() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const pattern = [987.77, 1318.51, 987.77, 1318.51, 1567.98, 1318.51];
      pattern.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.13);
        gain.gain.setValueAtTime(0.35, ctx.currentTime + idx * 0.13);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.13 + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.13);
        osc.stop(ctx.currentTime + idx * 0.13 + 0.125);
      });
    } catch (e) {}
  }

  window.stopIncomingWakeUpAlarm = function () {
    clearInterval(activeAlarmInterval);
    clearInterval(activeVibrateInterval);
    clearTimeout(activeAutoStopTimer);
    activeAlarmInterval = null;
    activeVibrateInterval = null;
    document.body.classList.remove('pokpok-nudging-screen');
    if (navigator.vibrate) {
      try { navigator.vibrate(0); } catch (e) {}
    }
    const ov = document.getElementById('incomingWakeUpAlarmOverlay');
    if (ov) ov.remove();
  };

  function triggerContinuousWakeUpAlarm(senderName) {
    stopIncomingWakeUpAlarm();

    document.body.classList.add('pokpok-nudging-screen');
    playAlarmBurst();
    activeAlarmInterval = setInterval(playAlarmBurst, 1400);

    if (navigator.vibrate) {
      try { navigator.vibrate([450, 150, 450, 150, 600]); } catch (e) {}
      activeVibrateInterval = setInterval(() => {
        try { navigator.vibrate([450, 150, 450, 150, 600]); } catch (e) {}
      }, 1900);
    }

    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('🔔 Wake-Up Nudge!', { body: `${senderName || 'Someone'} is ringing your screen!` });
      } catch (e) {}
    }

    const safeSender = String(senderName || 'Someone').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const ov = document.createElement('div');
    ov.id = 'incomingWakeUpAlarmOverlay';
    ov.className = 'pokpok-wakeup-modal-bg';
    ov.style.cssText = 'position:fixed; inset:0; z-index:9999; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; text-align:center; color:#fff; backdrop-filter:blur(6px);';
    ov.innerHTML = `
      <div style="font-size:64px; margin-bottom:10px;">🔔⏰</div>
      <h2 style="font-size:24px; font-weight:900; margin:0 0 8px;">WAKE-UP NUDGE!</h2>
      <p style="font-size:16px; font-weight:700; margin:0 0 22px; opacity:0.95;">
        <strong>${safeSender}</strong> is buzzing you!
      </p>
      <button type="button" onclick="stopIncomingWakeUpAlarm()" style="background:#ffffff; color:#b91c1c; border:none; padding:15px 32px; border-radius:28px; font-size:17px; font-weight:900; cursor:pointer; box-shadow:0 12px 30px rgba(0,0,0,0.45);">
        🛑 Stop Alarm / I'm Awake!
      </button>
    `;
    document.body.appendChild(ov);

    // Auto-stop after 30 seconds so it never runs forever if unattended
    activeAutoStopTimer = setTimeout(stopIncomingWakeUpAlarm, 30000);
  }

  window.sendWakeUpNudge = function () {
    if (typeof activeChat === 'undefined' || !activeChat || typeof currentUser === 'undefined' || !currentUser) return;
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    const now = Date.now();
    if (now - lastNudgeSentAt < 8000) {
      const waitSec = Math.ceil((8000 - (now - lastNudgeSentAt)) / 1000);
      alert(`Maghintay muna ng ${waitSec}s bago magpadala ulit ng Wake-Up Nudge.`);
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
        text: `🔔⏰ ${currentUser.name} triggered a Continuous Wake-Up Alarm Nudge!`,
        createdAt: new Date().toISOString()
      });
    }

    document.body.classList.add('pokpok-nudging-screen');
    setTimeout(() => document.body.classList.remove('pokpok-nudging-screen'), 800);
  };

  if (typeof socket !== 'undefined' && socket) {
    socket.on('receive-nudge-buzz', ({ senderId, senderName, receiverId, room }) => {
      if (!currentUser) return;
      if (String(senderId) === String(currentUser._id)) return;
      const activeRoom = (typeof activeChat !== 'undefined' && activeChat && typeof getRoomId === 'function')
        ? getRoomId(activeChat.id)
        : '';
      if (String(receiverId) === String(currentUser._id) || (room && room === activeRoom) || room === 'global') {
        triggerContinuousWakeUpAlarm(senderName);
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
        btn.innerHTML = '<span style="font-size:18px;">🔔</span><span>Send Nudge / Wake-Up Alarm</span>';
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
(function () {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
})();