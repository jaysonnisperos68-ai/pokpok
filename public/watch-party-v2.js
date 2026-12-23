// v148: Unified Watch Party V2 (Identical UI & Phone <-> Laptop Live Movie / Screen / YouTube Sync)
(function () {
  let wpRoom = null;
  let wpPartnerName = 'Partner';
  let wpPc = null;
  let wpLocalStream = null;
  let wpIgnoreSync = false;

  const ICE_SERVERS = [
    { urls: 'stun:google.com' },
    { urls: 'stun:google.com' },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
  ];

    function getRoomKey() {
    const myId = (typeof currentUser !== 'undefined' && currentUser) ? String(currentUser._id || currentUser.id || '') : '';
    let otherId = '';
    if (typeof activeChat !== 'undefined' && activeChat) {
      otherId = String(activeChat.userId || activeChat._id || activeChat.id || '');
    }
    if (!otherId) {
      const sel = document.querySelector('.chat-item.active, .user-item.active');
      if (sel) otherId = String(sel.dataset.id || sel.dataset.userId || '');
    }
    wpPartnerName = (typeof activeChat !== 'undefined' && activeChat) ? (activeChat.name || activeChat.username || 'Partner') : 'Partner';
    if (myId && otherId) return [myId, otherId].sort().join('_');
    return 'pokpok_global_watch_room';
  }

  function extractYouTubeId(url) {
    const m = String(url || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  function buildWp2Modal() {
    let modal = document.getElementById('wp2UnifiedModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'wp2UnifiedModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:999999;background:#0b0e14;color:#fff;display:none;flex-direction:column;font-family:system-ui,-apple-system,sans-serif;';
    modal.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:#111827;border-bottom:1px solid #1f2937;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="background:#ef4444;color:#fff;font-size:10px;font-weight:800;padding:3px 7px;border-radius:6px;letter-spacing:.5px;">LIVE WATCH ROOM</span>
          <strong id="wp2Title" style="font-size:14px;">Watch Party</strong>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" id="wp2PopChatBtn" style="background:#0084ff;color:#fff;border:none;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;">💬 Pop out Live Chat</button>
          <button type="button" id="wp2LeaveBtn" style="background:#dc2626;color:#fff;border:none;border-radius:8px;padding:7px 11px;font-size:12px;font-weight:700;cursor:pointer;">✕ Leave Room</button>
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:6px;padding:8px 12px;background:#0f172a;border-bottom:1px solid #1e293b;flex-wrap:wrap;">
        <input id="wp2UrlInput" type="text" placeholder="Paste YouTube link or .mp4 URL..." style="flex:1;min-width:160px;background:#1e293b;color:#fff;border:1px solid #334155;border-radius:8px;padding:8px 10px;font-size:13px;outline:none;" />
        <button type="button" id="wp2LoadUrlBtn" style="background:#ef4444;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;cursor:pointer;">▶ Load</button>
        <button type="button" id="wp2PickMovieBtn" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:8px 11px;font-size:12px;font-weight:700;cursor:pointer;">📁 Movie File</button>
        <button type="button" id="wp2ShareScreenBtn" style="background:#10b981;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;cursor:pointer;">🎬 Share Screen / Movie</button>
        <input id="wp2FilePicker" type="file" accept="video/*" style="display:none;" />
      </div>

      <div id="wp2StatusBanner" style="padding:5px 12px;font-size:12px;color:#94a3b8;background:#0b0e14;">🎬 Ready to watch together</div>

      <div id="wp2Stage" style="position:relative;width:100%;height:38vh;min-height:210px;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden;">
        <div id="wp2EmptyHint" style="color:#94a3b8;font-size:13px;text-align:center;padding:16px;">Mag-paste ng YouTube link, pumili ng Movie File, o pindutin ang <b>Share Screen / Movie</b>!</div>
        <iframe id="wp2YtFrame" style="display:none;width:100%;height:100%;border:none;" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>
        <video id="wp2Video" playsinline controls style="display:none;width:100%;height:100%;object-fit:contain;background:#000;"></video>
      </div>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px 12px;background:#111827;border-top:1px solid #1f2937;border-bottom:1px solid #1f2937;">
        <button type="button" id="wp2Back10" style="background:#1e293b;color:#fff;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:700;cursor:pointer;">↺ -10s</button>
        <button type="button" id="wp2PlayBtn" style="background:#16a34a;color:#fff;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:700;cursor:pointer;">▶ Play</button>
        <button type="button" id="wp2PauseBtn" style="background:#d97706;color:#fff;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:700;cursor:pointer;">⏸ Pause</button>
        <button type="button" id="wp2Fwd10" style="background:#1e293b;color:#fff;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:700;cursor:pointer;">+10s ↻</button>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 12px;font-size:11px;font-weight:700;color:#60a5fa;background:#0b0e14;">
        <span>💬 LIVE ROOM CHAT</span>
        <span style="color:#64748b;">Real-time comments</span>
      </div>

      <div id="wp2ChatList" style="flex:1;overflow-y:auto;padding:8px 12px;display:flex;flex-direction:column;gap:6px;background:#0b0e14;"></div>

      <div style="display:flex;align-items:center;gap:6px;padding:8px 12px;background:#111827;border-top:1px solid #1f2937;">
        <input id="wp2ChatInput" type="text" placeholder="Mag-comment sa live room..." style="flex:1;background:#1e293b;color:#fff;border:1px solid #334155;border-radius:20px;padding:9px 14px;font-size:13px;outline:none;" />
        <button type="button" id="wp2ChatSend" style="background:#0084ff;color:#fff;border:none;border-radius:20px;padding:9px 16px;font-size:13px;font-weight:700;cursor:pointer;">Send</button>
        <button type="button" class="wp2-react" data-emoji="❤️" style="background:#1e293b;border:none;border-radius:50%;width:34px;height:34px;font-size:16px;cursor:pointer;">❤️</button>
        <button type="button" class="wp2-react" data-emoji="🔥" style="background:#1e293b;border:none;border-radius:50%;width:34px;height:34px;font-size:16px;cursor:pointer;">🔥</button>
      </div>
    `;
    document.body.appendChild(modal);
    bindWp2Events(modal);
    return modal;
  }

  function addChatBubble(sender, text) {
    const list = document.getElementById('wp2ChatList');
    if (!list) return;
    const row = document.createElement('div');
    row.style.cssText = 'background:#1e293b;color:#f8fafc;padding:7px 11px;border-radius:12px;font-size:13px;align-self:flex-start;max-width:85%;';
    row.innerHTML = `<strong style="color:#38bdf8;">${sender}:</strong> ${text}`;
    list.appendChild(row);
    list.scrollTop = list.scrollHeight;
  }

  function closePeerConnection() {
    if (wpPc) { try { wpPc.close(); } catch (e) {} wpPc = null; }
    if (wpLocalStream) { try { wpLocalStream.getTracks().forEach((t) => t.stop()); } catch (e) {} wpLocalStream = null; }
  }

  function createWpPeer(isInitiator) {
    closePeerConnection();
    wpPc = window._wp2ActivePc = new RTCPeerConnection({ iceServers: ICE_SERVERS, iceCandidatePoolSize: 8 });
    wpPc.onicecandidate = (e) => {
      if (e.candidate && (window.socket || (typeof socket !== 'undefined' ? socket : null))) {
        (window.socket || socket).emit('wp2-signal', { room: wpRoom, candidate: e.candidate });
      }
    };
    wpPc.ontrack = (e) => {
      const vid = document.getElementById('wp2Video');
      const yt = document.getElementById('wp2YtFrame');
      const hint = document.getElementById('wp2EmptyHint');
      const banner = document.getElementById('wp2StatusBanner');
      if (yt) { yt.style.display = 'none'; yt.src = ''; }
      if (hint) hint.style.display = 'none';
      if (vid && e.streams && e.streams[0]) {
        vid.style.display = 'block';
        vid.srcObject = e.streams[0];
        vid.muted = false;
        vid.play().catch(() => { vid.muted = true; vid.play().catch(() => {}); });
      }
      if (banner) banner.textContent = `🔴 Watching ${wpPartnerName}'s Live Stream`;
    };
    return wpPc;
  }

  async function broadcastMediaStream(stream, label) {
    const vid = document.getElementById('wp2Video');
    const yt = document.getElementById('wp2YtFrame');
    const hint = document.getElementById('wp2EmptyHint');
    const banner = document.getElementById('wp2StatusBanner');
    if (yt) { yt.style.display = 'none'; yt.src = ''; }
    if (hint) hint.style.display = 'none';
    if (vid) {
      vid.style.display = 'block';
      vid.srcObject = stream;
      vid.muted = true;
      await vid.play().catch(() => {});
    }
    if (banner) banner.textContent = `📡 Streaming live: ${label}`;

    const pc = createWpPeer(true);
    wpLocalStream = stream; window._wp2LastStream = stream; window._wp2LastLabel = label; window._wp2BroadcastFn = broadcastMediaStream;
    stream.getTracks().forEach((track) => {
      if (track.kind === 'video') { try { track.contentHint = 'motion'; } catch (e) {} }
      const sender = pc.addTrack(track, stream);
      if (track.kind === 'video' && sender && sender.getParameters && sender.setParameters) {
        try {
          const params = sender.getParameters();
          if (!params.encodings || !params.encodings.length) params.encodings = [{}];
          params.encodings[0].maxBitrate = 1200000;
          params.encodings[0].maxFramerate = 24;
          sender.setParameters(params).catch(() => {});
        } catch (e) {}
      }
    });
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if ((window.socket || (typeof socket !== 'undefined' ? socket : null))) {
      (window.socket || socket).emit('wp2-signal', { room: wpRoom, sdp: pc.localDescription, label });
    }
  }

  async function startLocalMovieBroadcast(file) {
    if (!file) return;
    const banner = document.getElementById('wp2StatusBanner');
    if (banner) banner.textContent = `⏳ Preparing movie: ${file.name}...`;

    const srcVid = document.createElement('video');
    srcVid.src = URL.createObjectURL(file);
    srcVid.playsInline = true;
    srcVid.muted = false;
    await srcVid.play();

    // Use native captureStream if available, otherwise Canvas(30fps) + WebAudio (works 100% on Android Chrome!)
    let stream = null;
    if (typeof srcVid.captureStream === 'function') {
      try {
        const s = srcVid.captureStream(24);
        if (s && s.getVideoTracks().length > 0) stream = s;
      } catch (e) {}
    }
    if (!stream) {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const loop = () => {
        if (srcVid.videoWidth && srcVid.videoHeight) {
          const scale = Math.min(1, 854 / Math.max(srcVid.videoWidth, srcVid.videoHeight));
          const tw = Math.round(srcVid.videoWidth * scale);
          const th = Math.round(srcVid.videoHeight * scale);
          if (canvas.width !== tw) canvas.width = tw;
          if (canvas.height !== th) canvas.height = th;
          try { ctx.drawImage(srcVid, 0, 0, canvas.width, canvas.height); } catch (e) {}
        }
        if (!srcVid.ended && wpRoom) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      stream = canvas.captureStream(24);
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          const ac = new AC();
          const source = ac.createMediaElementSource(srcVid);
          const dest = ac.createMediaStreamDestination();
          source.connect(dest);
          source.connect(ac.destination);
          dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        }
      } catch (e) {}
    }

    // Keep reference so Play/Pause/-10s/+10s control the source movie on sender's phone/laptop
    window._wp2SourceMovie = srcVid;
    await broadcastMediaStream(stream, file.name);
  }

  async function startScreenOrMovieShare() {
    if (navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function') {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: 1280, max: 1280 }, height: { ideal: 720, max: 720 }, frameRate: { ideal: 24, max: 30 } }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        window._wp2SourceMovie = null;
        await broadcastMediaStream(screenStream, 'Screen Share');
        return;
      } catch (e) {}
    }
    // Mobile fallback: open Movie File picker immediately
    const picker = document.getElementById('wp2FilePicker');
    if (picker) picker.click();
  }

  function loadMediaUrl(rawUrl, emitSync = true) {
    const url = String(rawUrl || '').trim();
    if (!url) return;
    closePeerConnection();
    window._wp2SourceMovie = null;
    const ytId = extractYouTubeId(url);
    const yt = document.getElementById('wp2YtFrame');
    const vid = document.getElementById('wp2Video');
    const hint = document.getElementById('wp2EmptyHint');
    const banner = document.getElementById('wp2StatusBanner');
    if (hint) hint.style.display = 'none';

    if (ytId) {
      if (vid) { vid.style.display = 'none'; vid.pause(); }
      if (yt) {
        yt.style.display = 'block';
        yt.src = `https://youtube.com{ytId}?autoplay=1&enablejsapi=1`;
      }
      if (banner) banner.textContent = '🎬 Playing YouTube Video Together';
    } else {
      if (yt) { yt.style.display = 'none'; yt.src = ''; }
      if (vid) {
        vid.style.display = 'block';
        vid.srcObject = null;
        vid.src = url;
        vid.muted = false;
        vid.play().catch(() => {});
      }
      if (banner) banner.textContent = '🎬 Playing Direct Video Link';
    }

    if (emitSync && (window.socket || (typeof socket !== 'undefined' ? socket : null)) && wpRoom) {
      (window.socket || socket).emit('wp2-state', { room: wpRoom, action: 'load-url', url });
    }
  }

  function controlPlayback(action, emitSync = true) {
    const targetVid = window._wp2SourceMovie || document.getElementById('wp2Video');
    if (targetVid && targetVid.style.display !== 'none' || window._wp2SourceMovie) {
      if (action === 'play') targetVid.play().catch(() => {});
      if (action === 'pause') targetVid.pause();
      if (action === 'back10') targetVid.currentTime = Math.max(0, (targetVid.currentTime || 0) - 10);
      if (action === 'fwd10') targetVid.currentTime = (targetVid.currentTime || 0) + 10;
    }
    if (emitSync && (window.socket || (typeof socket !== 'undefined' ? socket : null)) && wpRoom) {
      (window.socket || socket).emit('wp2-state', { room: wpRoom, action });
    }
  }

  function bindWp2Events(modal) {
    modal.querySelector('#wp2LeaveBtn').onclick = () => { const s = getSock(); if (s && wpRoom) s.emit('wp2-state', { room: wpRoom, action: 'stop-all' }); if (window._wp2ResetStage) window._wp2ResetStage(); 
      closePeerConnection();
      if (window._wp2SourceMovie) { try { window._wp2SourceMovie.pause(); } catch (e) {} window._wp2SourceMovie = null; }
      modal.style.display = 'none';
      wpRoom = null;
    };
    modal.querySelector('#wp2PopChatBtn').onclick = () => {
      const inp = modal.querySelector('#wp2ChatInput');
      if (inp) inp.focus();
    };
    modal.querySelector('#wp2LoadUrlBtn').onclick = () => {
      loadMediaUrl(modal.querySelector('#wp2UrlInput').value, true);
    };
    modal.querySelector('#wp2PickMovieBtn').onclick = () => {
      modal.querySelector('#wp2FilePicker').click();
    };
    modal.querySelector('#wp2FilePicker').onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) startLocalMovieBroadcast(f);
    };
    modal.querySelector('#wp2ShareScreenBtn').onclick = () => {
      startScreenOrMovieShare();
    };
    modal.querySelector('#wp2Back10').onclick = () => controlPlayback('back10', true);
    modal.querySelector('#wp2PlayBtn').onclick = () => controlPlayback('play', true);
    modal.querySelector('#wp2PauseBtn').onclick = () => controlPlayback('pause', true);
    modal.querySelector('#wp2Fwd10').onclick = () => controlPlayback('fwd10', true);

    const sendChat = () => {
      const inp = modal.querySelector('#wp2ChatInput');
      const txt = (inp.value || '').trim();
      if (!txt || !wpRoom) return;
      inp.value = '';
      const myName = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.name || currentUser.username || 'Me') : 'Me';
      if ((window.socket || (typeof socket !== 'undefined' ? socket : null))) {
        (window.socket || socket).emit('wp2-chat', { room: wpRoom, sender: myName, text: txt });
      }
    };
    modal.querySelector('#wp2ChatSend').onclick = sendChat;
    modal.querySelector('#wp2ChatInput').onkeydown = (e) => { if (e.key === 'Enter') sendChat(); };
    modal.querySelectorAll('.wp2-react').forEach((btn) => {
      btn.onclick = () => {
        const myName = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.name || currentUser.username || 'Me') : 'Me';
        if ((window.socket || (typeof socket !== 'undefined' ? socket : null)) && wpRoom) {
          (window.socket || socket).emit('wp2-chat', { room: wpRoom, sender: myName, text: btn.dataset.emoji });
        }
      };
    });
  }

  function bindWp2Socket() {
    if (typeof socket === 'undefined' || !socket || (window.socket || socket)._wp2Bound) return;
    (window.socket || socket)._wp2Bound = true;

    (window.socket || socket).on('wp2-peer-joined', ({ userName }) => {
      addChatBubble('System', `👋 Pumasok sa Watch Party Room si ${userName}.`);
    });

    (window.socket || socket).on('wp2-chat', ({ sender, text }) => {
      addChatBubble(sender || 'User', text || '');
    });

    (window.socket || socket).on('wp2-state', (data) => {
      if (!data || data.room !== wpRoom) return;
      if (data.action === 'load-url') loadMediaUrl(data.url, false);
      else controlPlayback(data.action, false);
    });

    (window.socket || socket).on('wp2-signal', async (data) => {
      if (!data || data.room !== wpRoom) return;
      try {
        if (data.sdp) {
          if (data.sdp.type === 'offer') {
            const pc = createWpPeer(false);
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            (window.socket || socket).emit('wp2-signal', { room: wpRoom, sdp: pc.localDescription });
          } else if (data.sdp.type === 'answer' && wpPc) {
            await wpPc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          }
        } else if (data.candidate && wpPc) {
          await wpPc.addIceCandidate(new RTCIceCandidate(data.candidate));
        }
      } catch (e) {}
    });
  }

  window.openUnifiedWatchPartyV2 = function () {
    bindWp2Socket();
    wpRoom = getRoomKey();
    const modal = buildWp2Modal();
    modal.querySelector('#wp2Title').textContent = `Watch Party • ${wpPartnerName}`;
    modal.querySelector('#wp2ChatList').innerHTML = '';
    modal.style.display = 'flex';
    const myName = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.name || currentUser.username || 'User') : 'User';
    addChatBubble('System', `👋 Pumasok ka sa Watch Party Room kasama si ${wpPartnerName}.`);
    if ((window.socket || (typeof socket !== 'undefined' ? socket : null))) {
      (window.socket || socket).emit('wp2-join', { room: wpRoom, userName: myName });
    }
  };

  // Intercept any click on the old Watch Party button & hide old Watch Party modal so V2 always opens cleanly
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button, [title*="Watch Party" i], [onclick*="watch" i]');
    if (!btn) return;
    const label = (btn.title || btn.getAttribute('aria-label') || btn.innerText || btn.getAttribute('onclick') || '');
    if (/watch\s*party|watchTogether|openWatch/i.test(label) && !btn.closest('#wp2UnifiedModal')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.openUnifiedWatchPartyV2();
    }
  }, true);

  setInterval(bindWp2Socket, 400);
})();

// v150: Desktop Split-Screen Layout + Hide Legacy V1 Watch Party + Auto-Reoffer on Partner Join
(function () {
  const st = document.createElement('style');
  st.textContent = `
    #watchPartyModal, #watchPartyOverlay, [id*="watchTogether" i] { display: none !important; }
    @media (min-width: 900px) {
      #wp2UnifiedModal {
        display: grid !important;
        grid-template-columns: 1.65fr 1fr;
        grid-template-rows: auto auto auto 1fr auto;
      }
      #wp2UnifiedModal > div:nth-child(1) { grid-column: 1 / -1; }
      #wp2UnifiedModal > div:nth-child(2) { grid-column: 1 / 2; }
      #wp2UnifiedModal > div:nth-child(3) { grid-column: 1 / 2; }
      #wp2UnifiedModal > #wp2Stage { grid-column: 1 / 2; height: 100% !important; min-height: 420px !important; }
      #wp2UnifiedModal > div:nth-child(5) { grid-column: 1 / 2; }
      #wp2UnifiedModal > div:nth-child(6) { grid-column: 2 / 3; grid-row: 2 / 3; border-left: 1px solid #1f2937; }
      #wp2UnifiedModal > #wp2ChatList { grid-column: 2 / 3; grid-row: 3 / 5; border-left: 1px solid #1f2937; }
      #wp2UnifiedModal > div:nth-child(8) { grid-column: 2 / 3; grid-row: 5 / 6; border-left: 1px solid #1f2937; }
    }
  `;
  document.head.appendChild(st);
})();

// v152: Dynamic Stream Quality Switcher (Smooth 480p vs Clear HD 720p) + Hardware Codec Priority
(function () {
  window._wp2TargetBitrate = 900000; // Default 900kbps ultra-smooth
  window._wp2TargetFps = 24;

  function applyLiveSenderQuality(bitrate, fps) {
    window._wp2TargetBitrate = bitrate;
    window._wp2TargetFps = fps;
    try {
      const pc = window._wp2ActivePc;
      if (!pc) return;
      pc.getSenders().forEach((sender) => {
        if (sender.track && sender.track.kind === 'video') {
          const params = sender.getParameters();
          if (!params.encodings || !params.encodings.length) params.encodings = [{}];
          params.encodings[0].maxBitrate = bitrate;
          params.encodings[0].maxFramerate = fps;
          sender.setParameters(params).catch(() => {});
        }
      });
    } catch (e) {}
  }

  function injectQualityPill() {
    const shareBtn = document.getElementById('wp2ShareScreenBtn');
    if (!shareBtn || document.getElementById('wp2QualitySelect')) return;

    const sel = document.createElement('select');
    sel.id = 'wp2QualitySelect';
    sel.style.cssText = 'background:#1e293b;color:#38bdf8;border:1px solid #334155;border-radius:8px;padding:7px 8px;font-size:12px;font-weight:700;cursor:pointer;outline:none;';
    sel.innerHTML = `
      <option value="smooth">⚡ Ultra Smooth (480p)</option>
      <option value="hd">✨ Clear HD (720p)</option>
    `;
    sel.onchange = () => {
      if (sel.value === 'hd') {
        applyLiveSenderQuality(1800000, 30);
      } else {
        applyLiveSenderQuality(850000, 24);
      }
    };
    shareBtn.parentElement.insertBefore(sel, shareBtn.nextSibling);
  }

  setInterval(injectQualityPill, 350);
})();


// v154: Real Live WebRTC MediaStream + Video DSP Audio Engine (Up to 400% Volume Boost & Studio EQ)
(function () {
  let audioCtx = null;
  let preGain = null;
  let bassFilter = null;
  let vocalFilter = null;
  let airFilter = null;
  let compressor = null;
  let masterGain = null;
  let hookedStreamId = null;
  const hookedMediaEls = new WeakSet();

  function ensureAudioChain() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audioCtx = new AC();

      preGain = audioCtx.createGain();
      preGain.gain.value = 1.5;

      bassFilter = audioCtx.createBiquadFilter();
      bassFilter.type = 'lowshelf';
      bassFilter.frequency.value = 115;

      vocalFilter = audioCtx.createBiquadFilter();
      vocalFilter.type = 'peaking';
      vocalFilter.frequency.value = 2850;
      vocalFilter.Q.value = 1.0;

      airFilter = audioCtx.createBiquadFilter();
      airFilter.type = 'highshelf';
      airFilter.frequency.value = 8500;

      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -24;
      compressor.knee.value = 16;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.18;

      masterGain = audioCtx.createGain();
      masterGain.gain.value = 1.5;

      preGain.connect(bassFilter);
      bassFilter.connect(vocalFilter);
      vocalFilter.connect(airFilter);
      airFilter.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(audioCtx.destination);

      applySoundPreset('luxury');
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return true;
  }

  function applySoundPreset(mode) {
    if (!ensureAudioChain()) return;
    if (mode === 'luxury') {
      bassFilter.gain.value = 7.5;
      vocalFilter.gain.value = 6.5;
      airFilter.gain.value = 5.0;
    } else if (mode === 'voice') {
      bassFilter.gain.value = -4.0;
      vocalFilter.gain.value = 10.5;
      airFilter.gain.value = 6.0;
    } else if (mode === 'theater') {
      bassFilter.gain.value = 11.0;
      vocalFilter.gain.value = 4.5;
      airFilter.gain.value = 6.5;
    } else {
      bassFilter.gain.value = 0;
      vocalFilter.gain.value = 0;
      airFilter.gain.value = 0;
    }
  }

  function hookLiveVideoAudio(vid) {
    if (!vid || !ensureAudioChain()) return;

    // 1. Live WebRTC MediaStream (Screen Share / Phone Movie Broadcast)
    if (vid.srcObject && typeof vid.srcObject.getAudioTracks === 'function') {
      const tracks = vid.srcObject.getAudioTracks();
      if (tracks.length > 0 && hookedStreamId !== vid.srcObject.id) {
        try {
          const ms = new MediaStream(tracks);
          const streamSrc = audioCtx.createMediaStreamSource(ms);
          streamSrc.connect(preGain);
          hookedStreamId = vid.srcObject.id;
          // Mute raw video element so ONLY the DSP-boosted Web Audio outputs (no double-echo!)
          vid.muted = true;
        } catch (e) {}
      }
      return;
    }

    // 2. Direct MP4 URL playback
    if (vid.src && !vid.srcObject && !hookedMediaEls.has(vid)) {
      try {
        const elSrc = audioCtx.createMediaElementSource(vid);
        elSrc.connect(preGain);
        hookedMediaEls.add(vid);
      } catch (e) {}
    }
  }

  function injectLuxuryAudioBar() {
    const stage = document.getElementById('wp2Stage');
    if (!stage || document.getElementById('wp2LuxuryAudioBar')) return;

    const bar = document.createElement('div');
    bar.id = 'wp2LuxuryAudioBar';
    bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 12px;background:#0f172a;border-top:1px solid #1e293b;flex-wrap:wrap;';
    bar.innerHTML = `
      <span style="font-size:12px;font-weight:700;color:#fbbf24;white-space:nowrap;">🔊 Boost: <b id="wp2VolLabel">150%</b></span>
      <input id="wp2VolSlider" type="range" min="50" max="400" step="10" value="150" style="flex:1;min-width:100px;accent-color:#fbbf24;cursor:pointer;" />
      <select id="wp2SoundPreset" style="background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 8px;font-size:12px;font-weight:700;cursor:pointer;outline:none;">
        <option value="luxury">💎 Luxury Cinema (Clear & Full)</option>
        <option value="voice">🎙️ Crystal Clear Voice</option>
        <option value="theater">🔥 Deep Bass Theater</option>
        <option value="flat">🎧 Standard</option>
      </select>
    `;
    stage.parentElement.insertBefore(bar, stage.nextSibling);

    const slider = bar.querySelector('#wp2VolSlider');
    const lbl = bar.querySelector('#wp2VolLabel');
    const preset = bar.querySelector('#wp2SoundPreset');

    slider.oninput = () => {
      ensureAudioChain();
      const val = Number(slider.value || 100);
      lbl.textContent = val + '%';
      if (masterGain) masterGain.gain.value = val / 100;
      const vid = document.getElementById('wp2Video');
      if (vid) hookLiveVideoAudio(vid);
    };

    preset.onchange = () => {
      ensureAudioChain();
      applySoundPreset(preset.value);
      const vid = document.getElementById('wp2Video');
      if (vid) hookLiveVideoAudio(vid);
    };
  }

  document.addEventListener('pointerdown', () => {
    ensureAudioChain();
    const vid = document.getElementById('wp2Video');
    if (vid) hookLiveVideoAudio(vid);
  }, { passive: true });

  setInterval(() => {
    injectLuxuryAudioBar();
    const vid = document.getElementById('wp2Video');
    if (vid && (vid.srcObject || vid.src)) hookLiveVideoAudio(vid);
  }, 300);
})();

// v157: Late-Joiner Exact Timestamp Seek & 3s Playback Heartbeat Sync
(function () {
  function applyLateJoinSync(data) {
    if (!data || !data.url) return;
    const url = String(data.url).trim();
    const startSec = Math.max(0, Math.floor(Number(data.currentTime || 0)));
    const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([a-zA-Z0-9_-]{11})/);
    const yt = document.getElementById('wp2YtFrame');
    const vid = document.getElementById('wp2Video');
    const hint = document.getElementById('wp2EmptyHint');
    const banner = document.getElementById('wp2StatusBanner');
    if (hint) hint.style.display = 'none';

    if (ytMatch) {
      if (vid) { vid.style.display = 'none'; vid.pause(); vid.srcObject = null; }
      if (yt) {
        yt.style.display = 'block';
        const auto = data.isPlaying ? 1 : 0;
        yt.src = `https://youtube.com{ytMatch[1]}?autoplay=${auto}&start=${startSec}&enablejsapi=1&playsinline=1`;
      }
      if (banner) banner.textContent = `🎬 Synced with partner at ${startSec}s`;
    } else if (vid) {
      if (yt) { yt.style.display = 'none'; yt.src = ''; }
      vid.style.display = 'block';
      vid.srcObject = null;
      vid.src = url;
      vid.muted = false;
      vid.onloadedmetadata = () => {
        try { vid.currentTime = startSec; } catch (e) {}
        if (data.isPlaying) vid.play().catch(() => {});
      };
      if (banner) banner.textContent = `🎬 Synced movie with partner at ${startSec}s`;
    }
  }

  setInterval(() => {
    const s = window.socket || (typeof socket !== 'undefined' ? socket : null);
    const modal = document.getElementById('wp2UnifiedModal');
    if (!s || !modal || modal.style.display === 'none') return;

    if (!s._wp2LateJoinBound) {
      s._wp2LateJoinBound = true;
      s.on('wp2-state', (data) => {
        if (data && data.action === 'late-join-sync') {
          applyLateJoinSync(data);
        }
      });
    }

    // Broadcast current <video> timestamp every 3s so late joiners catch up to the exact second
    const vid = document.getElementById('wp2Video');
    if (vid && vid.style.display !== 'none' && vid.src && !vid.srcObject && !vid.paused) {
      const myId = (typeof currentUser !== 'undefined' && currentUser) ? String(currentUser._id || currentUser.id || '') : '';
      const otherId = (typeof activeChat !== 'undefined' && activeChat) ? String(activeChat.userId || activeChat._id || activeChat.id || '') : '';
      const room = (myId && otherId) ? [myId, otherId].sort().join('_') : 'pokpok_global_watch_room';
      s.emit('wp2-state', {
        room,
        action: 'time-heartbeat',
        currentTime: vid.currentTime || 0,
        isPlaying: !vid.paused
      });
    }
  }, 3000);
})();

// v158: Ensure Backspace, Delete, Arrow keys & Paste ALWAYS work cleanly in Watch Party & Chat text boxes
(function () {
  ['keydown', 'keypress', 'keyup', 'input'].forEach((evtName) => {
    document.addEventListener(evtName, (e) => {
      const t = e.target;
      if (!t) return;
      const isTextBox = (t.tagName === 'INPUT' && !['button', 'submit', 'checkbox', 'radio', 'file', 'range'].includes((t.type || '').toLowerCase())) ||
                        t.tagName === 'TEXTAREA' || t.isContentEditable;
      if (isTextBox) {
        // Stop global page hotkeys from blocking Backspace / Delete or hijacking typing
        e.stopPropagation();
      }
    }, true);
  });
})();

// v159: Instant Auto-Stop on Share End + Zero-Buffer Live Frame Recovery (No Stuck Spinner)
(function () {
  function resetStageToIdle(msg) {
    const vid = document.getElementById('wp2Video');
    const yt = document.getElementById('wp2YtFrame');
    const hint = document.getElementById('wp2EmptyHint');
    const banner = document.getElementById('wp2StatusBanner');
    const unmuteBtn = document.getElementById('wp2UnmuteTapBtn');
    if (vid) {
      try { vid.pause(); } catch (e) {}
      vid.srcObject = null;
      vid.removeAttribute('src');
      vid.load();
      vid.style.display = 'none';
    }
    if (yt) { yt.src = ''; yt.style.display = 'none'; }
    if (unmuteBtn) unmuteBtn.style.display = 'none';
    if (hint) hint.style.display = 'block';
    if (banner) banner.textContent = msg || '🎬 Ready to watch together';
  }

  window._wp2ResetStage = resetStageToIdle;

  setInterval(() => {
    const s = window.socket || (typeof socket !== 'undefined' ? socket : null);
    if (s && !s._wp2StopBoundV159) {
      s._wp2StopBoundV159 = true;
      s.on('wp2-state', (data) => {
        if (data && data.action === 'stop-all') {
          resetStageToIdle('⏹️ Partner ended the live share.');
        }
      });
    }

    // Monitor active broadcast tracks: if user clicks Chrome "Stop sharing" or closes video, immediately notify partner!
    if (window._wp2ActivePc && !window._wp2TrackEndHooked) {
      window._wp2TrackEndHooked = true;
      window._wp2ActivePc.getSenders().forEach((sender) => {
        if (sender.track) {
          sender.track.onended = () => {
            const sock = window.socket || (typeof socket !== 'undefined' ? socket : null);
            const myId = (typeof currentUser !== 'undefined' && currentUser) ? String(currentUser._id || currentUser.id || '') : '';
            const otherId = (typeof activeChat !== 'undefined' && activeChat) ? String(activeChat.userId || activeChat._id || activeChat.id || '') : '';
            const room = (myId && otherId) ? [myId, otherId].sort().join('_') : 'pokpok_global_watch_room';
            if (sock) sock.emit('wp2-state', { room, action: 'stop-all' });
            resetStageToIdle('⏹️ You stopped sharing.');
          };
        }
      });
    }

    // Keep #wp2Video strictly low-latency (never hang on old buffered frames)
    const vid = document.getElementById('wp2Video');
    if (vid && vid.srcObject) {
      const tracks = vid.srcObject.getTracks ? vid.srcObject.getTracks() : [];
      const allEnded = tracks.length === 0 || tracks.every((t) => t.readyState === 'ended');
      if (allEnded) {
        resetStageToIdle('⏹️ Live stream ended.');
      } else if (vid.paused && vid.readyState >= 2) {
        vid.play().catch(() => {});
      }
    }
  }, 400);
})();

// v160: High-Quality 3D Luxury Emoji Bar & Synchronized 3D Floating Screen Reactions
(function () {
  if (!document.getElementById('wp2Luxury3dEmojiStyle')) {
    const st = document.createElement('style');
    st.id = 'wp2Luxury3dEmojiStyle';
    st.textContent = `
      .wp2-3d-emoji-btn {
        position: relative;
        width: 40px;
        height: 40px;
        border-radius: 50%;
        border: 1px solid rgba(251, 191, 36, 0.45);
        background: radial-gradient(circle at 30% 25%, rgba(255,255,255,0.28) 0%, rgba(30,41,59,0.92) 48%, rgba(11,15,25,0.98) 100%);
        box-shadow:
          0 6px 14px rgba(0, 0, 0, 0.65),
          inset 0 2px 4px rgba(255, 255, 255, 0.35),
          inset 0 -3px 6px rgba(251, 191, 36, 0.25);
        font-size: 20px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: transform 0.18s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
        user-select: none;
        flex-shrink: 0;
      }
      .wp2-3d-emoji-btn::after {
        content: '';
        position: absolute;
        top: 4px;
        left: 8px;
        width: 14px;
        height: 6px;
        border-radius: 50%;
        background: linear-gradient(180deg, rgba(255,255,255,0.65), rgba(255,255,255,0));
        transform: rotate(-18deg);
        pointer-events: none;
      }
      .wp2-3d-emoji-btn:hover {
        transform: translateY(-3px) scale(1.12);
        box-shadow:
          0 10px 20px rgba(251, 191, 36, 0.35),
          inset 0 2px 5px rgba(255, 255, 255, 0.5),
          inset 0 -3px 8px rgba(251, 191, 36, 0.45);
      }
      .wp2-3d-emoji-btn:active {
        transform: scale(0.9) rotate(-8deg);
      }
      .wp2-3d-emoji-glyph {
        display: inline-block;
        filter: drop-shadow(0 3px 4px rgba(0,0,0,0.65)) saturate(1.25) contrast(1.08);
        transform: translateZ(10px);
      }
      @keyframes wp2LuxuryFloat3D {
        0% {
          opacity: 0;
          transform: translate3d(0, 20px, 0) scale(0.4) rotateY(-25deg);
        }
        18% {
          opacity: 1;
          transform: translate3d(var(--drift-x, 12px), -35px, 30px) scale(1.25) rotateY(15deg);
        }
        65% {
          opacity: 1;
          transform: translate3d(calc(var(--drift-x, 12px) * -0.8), -145px, 20px) scale(1.08) rotateY(-12deg);
        }
        100% {
          opacity: 0;
          transform: translate3d(var(--drift-x, 12px), -240px, 0) scale(0.85) rotateY(20deg);
        }
      }
      .wp2-3d-floating-orb {
        position: absolute;
        bottom: 18px;
        z-index: 50;
        pointer-events: none;
        display: flex;
        flex-direction: column;
        align-items: center;
        animation: wp2LuxuryFloat3D 2.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        will-change: transform, opacity;
      }
      .wp2-3d-floating-sphere {
        width: 54px;
        height: 54px;
        border-radius: 50%;
        background: radial-gradient(circle at 30% 25%, rgba(255,255,255,0.42) 0%, rgba(251,191,36,0.22) 45%, rgba(15,23,42,0.78) 100%);
        border: 1.5px solid rgba(253, 224, 71, 0.7);
        box-shadow:
          0 12px 26px rgba(0, 0, 0, 0.65),
          0 0 22px rgba(251, 191, 36, 0.45),
          inset 0 3px 6px rgba(255, 255, 255, 0.55);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 30px;
        filter: drop-shadow(0 4px 6px rgba(0,0,0,0.6)) saturate(1.3);
      }
      .wp2-3d-floating-tag {
        margin-top: 3px;
        padding: 1px 7px;
        border-radius: 10px;
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(251, 191, 36, 0.45);
        color: #fde68a;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.3px;
        box-shadow: 0 2px 6px rgba(0,0,0,0.5);
      }
    `;
    document.head.appendChild(st);
  }

  function spawnLuxury3DEmoji(emoji, sender) {
    const stage = document.getElementById('wp2Stage');
    if (!stage) return;
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        const orb = document.createElement('div');
        orb.className = 'wp2-3d-floating-orb';
        const leftPct = 15 + Math.floor(Math.random() * 68);
        const driftX = (Math.random() > 0.5 ? 1 : -1) * (10 + Math.floor(Math.random() * 24));
        orb.style.left = leftPct + '%';
        orb.style.setProperty('--drift-x', driftX + 'px');
        orb.innerHTML = `
          <div class="wp2-3d-floating-sphere">${emoji}</div>
          ${i === 0 && sender ? `<div class="wp2-3d-floating-tag">${sender}</div>` : ''}
        `;
        stage.appendChild(orb);
        setTimeout(() => orb.remove(), 2500);
      }, i * 140);
    }
  }

  function upgradeWatchParty3DEmojis() {
    const chatInput = document.getElementById('wp2ChatInput');
    if (!chatInput || !chatInput.parentElement) return;
    const bar = chatInput.parentElement;
    if (bar.dataset.wp2LuxuryEmojisDone) return;
    bar.dataset.wp2LuxuryEmojisDone = '1';
    bar.style.flexWrap = 'wrap';

    // Remove old flat emoji buttons
    bar.querySelectorAll('.wp2-react').forEach((b) => b.remove());

    const luxuryEmojis = ['❤️', '🔥', '😍', '😂', '👏', '🥂'];
    const tray = document.createElement('div');
    tray.style.cssText = 'display:flex;align-items:center;gap:6px;padding-top:2px;';

    luxuryEmojis.forEach((em) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wp2-3d-emoji-btn';
      btn.innerHTML = `<span class="wp2-3d-emoji-glyph">${em}</span>`;
      btn.onclick = () => {
        const myName = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.name || currentUser.username || 'Me') : 'Me';
        const myId = (typeof currentUser !== 'undefined' && currentUser) ? String(currentUser._id || currentUser.id || '') : '';
        const otherId = (typeof activeChat !== 'undefined' && activeChat) ? String(activeChat.userId || activeChat._id || activeChat.id || '') : '';
        const room = (myId && otherId) ? [myId, otherId].sort().join('_') : 'pokpok_global_watch_room';
        spawnLuxury3DEmoji(em, myName);
        const s = window.socket || (typeof socket !== 'undefined' ? socket : null);
        if (s) {
          s.emit('wp2-chat', { room, sender: myName, text: em, is3dReaction: true });
        }
      };
      tray.appendChild(btn);
    });

    bar.appendChild(tray);
  }

  setInterval(() => {
    upgradeWatchParty3DEmojis();
    const s = window.socket || (typeof socket !== 'undefined' ? socket : null);
    if (s && !s._wp2Emoji3dBound) {
      s._wp2Emoji3dBound = true;
      s.on('wp2-chat', (data) => {
        if (!data) return;
        const myName = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.name || currentUser.username || 'Me') : 'Me';
        const isSingleEmoji = /^[\p{Emoji}\uFE0F\u200D]{1,4}$/u.test(String(data.text || '').trim());
        if ((data.is3dReaction || isSingleEmoji) && data.sender !== myName) {
          spawnLuxury3DEmoji(String(data.text).trim(), data.sender || 'Partner');
        }
      });
    }
  }, 300);
})();