(function () {
  function extractYtId(input) {
    if (!input) return '';
    const clean = String(input).trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
    const m = clean.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : '';
  }

  function ensureV42Modals() {
    if (document.getElementById('v42ModalsRoot')) return;
    const root = document.createElement('div');
    root.id = 'v42ModalsRoot';
    root.innerHTML = `
      <!-- 1. YouTube Watch Together Floating Player -->
      <div id="watchTogetherFloatBox" style="display:none; position:fixed; top:68px; left:50%; transform:translateX(-50%); z-index:9400; width:92%; max-width:440px; background:#0f172a; color:#fff; border:2px solid #ef4444; border-radius:18px; padding:12px 14px; box-shadow:0 16px 40px rgba(0,0,0,0.75);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <span style="font-size:12.5px; font-weight:800; color:#f87171;">🎬 YOUTUBE WATCH TOGETHER</span>
          <div style="display:flex; gap:6px;">
            <button type="button" onclick="syncWatchTogetherAction('play')" style="background:#22c55e; color:#000; border:none; padding:4px 9px; border-radius:8px; font-size:11px; font-weight:800; cursor:pointer;">▶ Play</button>
            <button type="button" onclick="syncWatchTogetherAction('pause')" style="background:#f59e0b; color:#000; border:none; padding:4px 9px; border-radius:8px; font-size:11px; font-weight:800; cursor:pointer;">⏸ Pause</button>
            <button type="button" onclick="document.getElementById('watchTogetherFloatBox').style.display='none'" style="background:rgba(255,255,255,0.16); color:#fff; border:none; padding:4px 9px; border-radius:8px; font-size:11px; font-weight:700; cursor:pointer;">✕</button>
          </div>
        </div>
        <div style="display:flex; gap:6px; margin-bottom:8px;">
          <input type="text" id="watchTogetherUrlInput" placeholder="I-paste ang YouTube link o Video ID..." style="flex:1; padding:7px 10px; border-radius:9px; border:1px solid rgba(255,255,255,0.2); background:#1e293b; color:#fff; font-size:12px;">
          <button type="button" onclick="loadAndSyncWatchVideo()" style="background:#ef4444; color:#fff; border:none; padding:7px 12px; border-radius:9px; font-size:12px; font-weight:700; cursor:pointer;">Watch</button>
        </div>
        <div id="watchTogetherPlayerWrap" style="width:100%; height:210px; background:#000; border-radius:12px; overflow:hidden; display:flex; align-items:center; justify-content:center; font-size:12px; color:#94a3b8;">
          Mag-paste ng YouTube link sa itaas para sabay manood!
        </div>
        <div id="watchTogetherStatusLine" style="font-size:11px; color:#cbd5e1; margin-top:6px;">Synced sa lahat ng nasa chat room na ito.</div>
      </div>

      <!-- 2. Split Bill Modal -->
      <div class="login-overlay" id="splitBillModalOverlay" style="display:none; z-index:9785;" onclick="this.style.display='none'">
        <div class="login-card" style="max-width:400px; width:92%;" onclick="event.stopPropagation()">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(128,128,128,0.2); padding-bottom:10px;">
            <h3 style="font-size:17px;">💸 Split Bill & Expense Tracker</h3>
            <button type="button" class="dots-btn" onclick="document.getElementById('splitBillModalOverlay').style.display='none'">✕</button>
          </div>
          <input type="text" id="splitBillTitleInput" placeholder="Para saan? (hal. Samgyupsal, Grab, Kape)">
          <input type="number" id="splitBillAmountInput" placeholder="Total Amount (₱)" min="1" step="any">
          <div id="splitBillParticipantsBox" style="max-height:160px; overflow-y:auto; display:flex; flex-direction:column; gap:6px; background:var(--bg-input); padding:10px; border-radius:10px; font-size:13px;"></div>
          <button type="button" onclick="submitSplitBill()" style="background:#00a884; color:#fff; border:none; padding:11px; border-radius:10px; font-weight:700; cursor:pointer; width:100%;">💸 Post Split Bill Card</button>
        </div>
      </div>
    `;
    document.body.appendChild(root);
  }

  let currentWatchVideoId = '';

  function renderWatchIframe(videoId, autoplay) {
    const wrap = document.getElementById('watchTogetherPlayerWrap');
    if (!wrap || !videoId) return;
    currentWatchVideoId = videoId;
    const ytHost = ['www', 'youtube-nocookie', 'com'].join('.');
    const src = 'https://' + ytHost + '/embed/' + videoId + '?autoplay=' + (autoplay ? '1' : '0') + '&rel=0';
    wrap.innerHTML = `<iframe width="100%" height="210" src="${src}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="display:block;"></iframe>`;
  }

  window.openWatchTogetherModal = function () {
    ensureV42Modals();
    document.getElementById('watchTogetherFloatBox').style.display = 'block';
  };

  window.loadAndSyncWatchVideo = function () {
    const raw = document.getElementById('watchTogetherUrlInput')?.value || '';
    const vid = extractYtId(raw);
    if (!vid) {
      alert('Maglagay ng valid YouTube URL o 11-character Video ID.');
      return;
    }
    renderWatchIframe(vid, true);
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: vid,
      action: 'play',
      currentTime: 0,
      senderName: currentUser?.name || 'User'
    });
  };

  window.syncWatchTogetherAction = function (action) {
    if (!currentWatchVideoId) return;
    renderWatchIframe(currentWatchVideoId, action === 'play');
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: currentWatchVideoId,
      action,
      currentTime: 0,
      senderName: currentUser?.name || 'User'
    });
  };

  socket.on('watch-together-broadcast', ({ room, videoId, action, senderName }) => {
    if (!activeChat || room !== getRoomId(activeChat.id)) return;
    if (String(senderName) === String(currentUser?.name) && currentWatchVideoId === videoId) return;
    ensureV42Modals();
    document.getElementById('watchTogetherFloatBox').style.display = 'block';
    if (videoId) renderWatchIframe(videoId, action !== 'pause');
    const st = document.getElementById('watchTogetherStatusLine');
    if (st) st.textContent = `🎬 ${senderName || 'Friend'} ${action === 'pause' ? 'paused' : 'started'} the video.`;
  });

  // 2. Split Bill & Expense Tracker
  window.openSplitBillModal = function () {
    ensureV42Modals();
    const box = document.getElementById('splitBillParticipantsBox');
    box.innerHTML = '<strong style="font-size:11.5px; color:var(--text-sub);">SINO ANG KASALI SA HATIAN:</strong>';

    let candidates = [];
    if (!isGroupChatId(activeChat.id)) {
      candidates = [
        { userId: String(currentUser._id), name: currentUser.name + ' (Ikaw)' },
        { userId: String(activeChat.id), name: activeChat.name }
      ];
    } else {
      const grp = typeof getActiveGroupObj === 'function' ? getActiveGroupObj() : null;
      const memberIds = grp && Array.isArray(grp.members) ? grp.members.map(String) : allUsers.map((u) => String(u._id));
      candidates = memberIds.map((uid) => {
        const u = allUsers.find((x) => String(x._id) === uid);
        return { userId: uid, name: u ? u.name : (uid === String(currentUser._id) ? currentUser.name : 'User') };
      });
    }

    candidates.forEach((c) => {
      const lbl = document.createElement('label');
      lbl.style.cssText = 'display:flex; align-items:center; gap:8px; cursor:pointer;';
      lbl.innerHTML = `<input type="checkbox" class="split-bill-chk" value="${c.userId}" data-name="${c.name.replace(/"/g, '&quot;')}" checked><span>${c.name.replace(/</g, '&lt;')}</span>`;
      box.appendChild(lbl);
    });

    document.getElementById('splitBillTitleInput').value = '';
    document.getElementById('splitBillAmountInput').value = '';
    document.getElementById('splitBillModalOverlay').style.display = 'flex';
  };

  window.submitSplitBill = async function () {
    const title = (document.getElementById('splitBillTitleInput')?.value || '').trim();
    const totalAmount = Number(document.getElementById('splitBillAmountInput')?.value || 0);
    if (!title || totalAmount <= 0) {
      alert('Ilagay ang bill title at valid amount.');
      return;
    }

    const participants = Array.from(document.querySelectorAll('.split-bill-chk:checked')).map((el) => ({
      userId: el.value,
      name: el.dataset.name.replace(' (Ikaw)', '')
    }));
    if (!participants.length) {
      alert('Pumili ng kahit isang kasali sa hatian.');
      return;
    }

    const res = await fetch('/api/split-bill/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId: String(currentUser._id),
        senderName: currentUser.name,
        senderAvatar: currentUser.avatar || '',
        senderColor: currentUser.color || '#0084ff',
        receiverId: String(activeChat.id),
        title,
        totalAmount,
        participants
      })
    });
    if (res.ok) {
      document.getElementById('splitBillModalOverlay').style.display = 'none';
    }
  };

  window.toggleSplitBillPaid = async function (e, msgId) {
    if (e) e.stopPropagation();
    const res = await fetch('/api/split-bill/toggle-paid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: msgId, userId: String(currentUser._id) })
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Hindi ma-update ang status.');
      return;
    }
    renderSplitBillCardInsideBubble(msgId, data);
  };

  function buildSplitBillHtml(msgId, bill) {
    if (!bill) return '';
    const members = bill.members || [];
    const perPerson = members.length > 0 ? (bill.totalAmount / members.length) : bill.totalAmount;
    const paidCount = members.filter((m) => m.paid).length;
    const myId = String(currentUser?._id || '');
    const amMember = members.some((m) => String(m.userId) === myId);

    const rows = members.map((m) => `
      <div style="display:flex; justify-content:space-between; align-items:center; font-size:12.5px; padding:5px 8px; background:rgba(0,0,0,0.22); border-radius:8px; margin-top:4px;">
        <span>${m.paid ? '✅' : '⏳'} ${String(m.name).replace(/</g, '&lt;')}</span>
        <span style="font-weight:700;">₱${perPerson.toFixed(2)} ${m.paid ? '(Paid)' : '(Unpaid)'}</span>
      </div>
    `).join('');

    const toggleBtn = amMember
      ? `<button type="button" onclick="toggleSplitBillPaid(event, '${msgId}')" style="margin-top:8px; width:100%; background:rgba(255,255,255,0.22); border:1px solid rgba(255,255,255,0.35); color:#fff; padding:7px 10px; border-radius:10px; font-size:12px; font-weight:800; cursor:pointer;">Toggle My Share Paid / Unpaid</button>`
      : '';

    return `
      <div id="bill-box-${msgId}" onclick="event.stopPropagation()" style="min-width:240px;">
        <div style="font-size:11.5px; font-weight:800; opacity:0.9;">💸 SPLIT BILL (${paidCount}/${members.length} Paid)</div>
        <div style="font-size:15.5px; font-weight:800; margin-top:2px;">${String(bill.title).replace(/</g, '&lt;')} — ₱${Number(bill.totalAmount).toLocaleString()}</div>
        <div style="font-size:11.5px; opacity:0.85; margin-bottom:4px;">₱${perPerson.toFixed(2)} each</div>
        ${rows}
        ${toggleBtn}
      </div>
    `;
  }

  function renderSplitBillCardInsideBubble(msgId, bill) {
    if (typeof messageDataStore !== 'undefined' && messageDataStore[msgId]) {
      messageDataStore[msgId].splitBill = bill;
    }
    const existing = document.getElementById('bill-box-' + msgId);
    if (existing) {
      existing.outerHTML = buildSplitBillHtml(msgId, bill);
      return;
    }
    const bubble = document.getElementById('bubble-text-' + msgId);
    if (bubble && bill) {
      bubble.innerHTML = buildSplitBillHtml(msgId, bill);
    }
  }

  socket.on('split-bill-updated', ({ messageId, splitBill }) => {
    if (messageId && splitBill) renderSplitBillCardInsideBubble(messageId, splitBill);
  });

  // 3. Custom Chat Nicknames & Notification Mute
  function getMutedRooms() {
    try { return JSON.parse(localStorage.getItem('mutedChatRooms') || '[]'); } catch (e) { return []; }
  }
  function saveMutedRooms(arr) {
    localStorage.setItem('mutedChatRooms', JSON.stringify(arr));
  }

  window.toggleMuteActiveRoom = function () {
    if (!activeChat) return;
    const room = getRoomId(activeChat.id);
    const muted = getMutedRooms();
    const idx = muted.indexOf(room);
    if (idx > -1) {
      muted.splice(idx, 1);
      saveMutedRooms(muted);
      alert(`🔔 Unmuted notifications para sa ${activeChat.name}.`);
    } else {
      muted.push(room);
      saveMutedRooms(muted);
      alert(`🔕 Naka-mute na ang notifications para sa ${activeChat.name}.`);
    }
    updateMuteBtnLabel();
  };

  function updateMuteBtnLabel() {
    const lbl = document.getElementById('convoMuteNotifLabel');
    if (!lbl || !activeChat) return;
    const isMuted = getMutedRooms().includes(getRoomId(activeChat.id));
    lbl.textContent = isMuted ? 'Unmute Chat Notifications (Muted)' : 'Mute Chat Notifications';
  }

  window.editConvoNickname = async function () {
    if (!activeChat || isGroupChatId(activeChat.id)) {
      alert('Sa Private Chat lang maaaring mag-set ng custom nickname para sa kausap.');
      return;
    }
    const room = getRoomId(activeChat.id);
    const newNick = prompt(`Mag-set ng custom nickname para kay ${activeChat.name} (iwanang blanko para i-reset):`);
    if (newNick === null) return;

    const res = await fetch('/api/room-nickname', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        room,
        targetUserId: String(activeChat.id),
        nickname: newNick.trim()
      })
    });
    if (res.ok) {
      const data = await res.json();
      applyNicknameToHeader(data.nicknames);
    }
  };

  function applyNicknameToHeader(nicknames) {
    if (!activeChat || isGroupChatId(activeChat.id)) return;
    const custom = nicknames && nicknames[String(activeChat.id)];
    const hName = document.getElementById('headerName');
    const iName = document.getElementById('infoName');
    if (hName) hName.textContent = custom || activeChat.name;
    if (iName) iName.textContent = custom ? `${custom} (${activeChat.name})` : activeChat.name;
  }

  socket.on('room-nickname-updated', ({ room, nicknames }) => {
    if (activeChat && room === getRoomId(activeChat.id)) {
      applyNicknameToHeader(nicknames);
    }
  });

  function injectV42IntoConvoSettings() {
    ensureV42Modals();
    const box = document.getElementById('convoToolsSettingsBox');
    if (box && !document.getElementById('convoWatchTogetherBtn')) {
      const html = `
        <button type="button" id="convoWatchTogetherBtn" onclick="openWatchTogetherModal()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">🎬</span><span>YouTube Watch Together</span>
        </button>
        <button type="button" id="convoSplitBillBtn" onclick="openSplitBillModal()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">💸</span><span>Split Bill & Expense Tracker</span>
        </button>
        <button type="button" id="convoNicknameBtn" onclick="editConvoNickname()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">🏷️</span><span>Custom Chat Nickname</span>
        </button>
        <button type="button" id="convoMuteNotifBtn" onclick="toggleMuteActiveRoom()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">🔕</span><span id="convoMuteNotifLabel">Mute Chat Notifications</span>
        </button>
      `;
      box.insertAdjacentHTML('beforeend', html);
      updateMuteBtnLabel();
    }
  }

  const origOpenChat42 = window.openChat;
  if (typeof origOpenChat42 === 'function') {
    window.openChat = async function (id, name, avatar, color, statusText) {
      await origOpenChat42.apply(this, arguments);
      injectV42IntoConvoSettings();
      updateMuteBtnLabel();
      const wt = document.getElementById('watchTogetherFloatBox');
      if (wt) wt.style.display = 'none';

      try {
        const room = getRoomId(id);
        const res = await fetch(`/api/room-meta/${room}`);
        const meta = await res.json();
        if (meta && meta.nicknames) applyNicknameToHeader(meta.nicknames);
      } catch (e) {}
    };
  }

  const origAppend42 = window.appendMessageToUI;
  if (typeof origAppend42 === 'function') {
    window.appendMessageToUI = function (msg) {
      origAppend42.apply(this, arguments);
      if (msg && msg.splitBill) {
        renderSplitBillCardInsideBubble(String(msg._id), msg.splitBill);
      }
    };
  }

  window.addEventListener('DOMContentLoaded', () => setTimeout(injectV42IntoConvoSettings, 1100));
  setTimeout(injectV42IntoConvoSettings, 1200);
  setInterval(injectV42IntoConvoSettings, 2200);
})();
(function () {
  let ytPlayerInstance = null;
  let ytApiReady = false;
  let currentWatchVideoId = '';
  let ignoreNextYtState = false;

  // Load official YouTube IFrame Player API
  if (!window.YT && !document.getElementById('ytIframeApiScript')) {
    const tag = document.createElement('script');
    tag.id = 'ytIframeApiScript';
    tag.src = 'https://youtube.com';
    document.head.appendChild(tag);
  }
  const prevReady = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = function () {
    ytApiReady = true;
    if (typeof prevReady === 'function') prevReady();
  };

  function extractYtId(input) {
    if (!input) return '';
    const clean = String(input).trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
    const m = clean.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : '';
  }

  function upgradeWatchTogetherBox() {
    const box = document.getElementById('watchTogetherFloatBox');
    if (!box) return;
    box.style.cssText = 'display:' + (box.style.display || 'none') + '; position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); z-index:9550; width:95%; max-width:820px; background:#0f172a; color:#fff; border:2px solid #ef4444; border-radius:22px; padding:16px 18px; box-shadow:0 24px 60px rgba(0,0,0,0.88);';

    const headerBtns = box.querySelector('div > div');
    if (headerBtns && !document.getElementById('wtSeekBackBtn')) {
      headerBtns.innerHTML = `
        <button type="button" id="wtSeekBackBtn" onclick="syncWatchTogetherSeek(-10)" style="background:rgba(255,255,255,0.16); color:#fff; border:none; padding:6px 10px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">↺ -10s</button>
        <button type="button" onclick="syncWatchTogetherAction('play')" style="background:#22c55e; color:#000; border:none; padding:6px 13px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">▶ Resume / Play</button>
        <button type="button" onclick="syncWatchTogetherAction('pause')" style="background:#f59e0b; color:#000; border:none; padding:6px 13px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">⏸ Pause</button>
        <button type="button" id="wtSeekFwdBtn" onclick="syncWatchTogetherSeek(10)" style="background:rgba(255,255,255,0.16); color:#fff; border:none; padding:6px 10px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">+10s ↻</button>
        <button type="button" onclick="closeWatchTogetherModal()" style="background:#ef4444; color:#fff; border:none; padding:6px 11px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">✕</button>
      `;
    }

    const wrap = document.getElementById('watchTogetherPlayerWrap');
    if (wrap) {
      wrap.style.height = window.innerWidth < 640 ? '310px' : '440px';
    }
  }

  window.closeWatchTogetherModal = function () {
    if (ytPlayerInstance && typeof ytPlayerInstance.pauseVideo === 'function') {
      try { ytPlayerInstance.pauseVideo(); } catch (e) {}
    }
    const box = document.getElementById('watchTogetherFloatBox');
    if (box) box.style.display = 'none';
  };

  function mountOrLoadYtPlayer(videoId, startSeconds = 0, autoPlay = true) {
    upgradeWatchTogetherBox();
    const wrap = document.getElementById('watchTogetherPlayerWrap');
    if (!wrap || !videoId) return;

    const isSameVideo = currentWatchVideoId === videoId && ytPlayerInstance && typeof ytPlayerInstance.playVideo === 'function';
    currentWatchVideoId = videoId;

    if (isSameVideo) {
      ignoreNextYtState = true;
      if (typeof startSeconds === 'number' && startSeconds > 0 && typeof ytPlayerInstance.seekTo === 'function') {
        const diff = Math.abs((ytPlayerInstance.getCurrentTime?.() || 0) - startSeconds);
        if (diff > 1.5) ytPlayerInstance.seekTo(startSeconds, true);
      }
      if (autoPlay) ytPlayerInstance.playVideo();
      else ytPlayerInstance.pauseVideo();
      setTimeout(() => { ignoreNextYtState = false; }, 500);
      return;
    }

    wrap.innerHTML = '<div id="ytSyncPlayerDiv" style="width:100%; height:100%;"></div>';
    if (ytPlayerInstance && typeof ytPlayerInstance.destroy === 'function') {
      try { ytPlayerInstance.destroy(); } catch (e) {}
      ytPlayerInstance = null;
    }

    const createPlayer = () => {
      if (!window.YT || !window.YT.Player) {
        setTimeout(createPlayer, 250);
        return;
      }
      ytPlayerInstance = new window.YT.Player('ytSyncPlayerDiv', {
        width: '100%',
        height: '100%',
        videoId: videoId,
        playerVars: {
          autoplay: autoPlay ? 1 : 0,
          start: Math.floor(startSeconds || 0),
          rel: 0,
          modestbranding: 1,
          playsinline: 1
        },
        events: {
          onReady: (ev) => {
            if (startSeconds > 0) ev.target.seekTo(startSeconds, true);
            if (autoPlay) ev.target.playVideo();
            else ev.target.pauseVideo();
          },
          onStateChange: (ev) => {
            if (ignoreNextYtState || !activeChat) return;
            const curTime = typeof ev.target.getCurrentTime === 'function' ? ev.target.getCurrentTime() : 0;
            if (ev.data === window.YT.PlayerState.PLAYING) {
              socket.emit('watch-together-sync', {
                room: getRoomId(activeChat.id),
                videoId: currentWatchVideoId,
                action: 'play',
                currentTime: curTime,
                senderName: currentUser?.name || 'User'
              });
            } else if (ev.data === window.YT.PlayerState.PAUSED) {
              socket.emit('watch-together-sync', {
                room: getRoomId(activeChat.id),
                videoId: currentWatchVideoId,
                action: 'pause',
                currentTime: curTime,
                senderName: currentUser?.name || 'User'
              });
            }
          }
        }
      });
    };
    createPlayer();
  }

  window.openWatchTogetherModal = function () {
    const box = document.getElementById('watchTogetherFloatBox');
    if (box) {
      box.style.display = 'block';
      upgradeWatchTogetherBox();
    }
  };

  window.loadAndSyncWatchVideo = function () {
    const raw = document.getElementById('watchTogetherUrlInput')?.value || '';
    const vid = extractYtId(raw);
    if (!vid) {
      alert('Maglagay ng valid YouTube link o Video ID.');
      return;
    }
    currentWatchVideoId = '';
    mountOrLoadYtPlayer(vid, 0, true);
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: vid,
      action: 'play',
      currentTime: 0,
      senderName: currentUser?.name || 'User'
    });
  };

  window.syncWatchTogetherAction = function (action) {
    if (!currentWatchVideoId) return;
    const curTime = (ytPlayerInstance && typeof ytPlayerInstance.getCurrentTime === 'function')
      ? ytPlayerInstance.getCurrentTime()
      : 0;
    mountOrLoadYtPlayer(currentWatchVideoId, curTime, action === 'play');
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: currentWatchVideoId,
      action,
      currentTime: curTime,
      senderName: currentUser?.name || 'User'
    });
  };

  window.syncWatchTogetherSeek = function (deltaSec) {
    if (!currentWatchVideoId || !ytPlayerInstance || typeof ytPlayerInstance.getCurrentTime !== 'function') return;
    const nextTime = Math.max(0, ytPlayerInstance.getCurrentTime() + deltaSec);
    ignoreNextYtState = true;
    ytPlayerInstance.seekTo(nextTime, true);
    setTimeout(() => { ignoreNextYtState = false; }, 500);
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: currentWatchVideoId,
      action: 'play',
      currentTime: nextTime,
      senderName: currentUser?.name || 'User'
    });
  };

  socket.off('watch-together-broadcast');
  socket.on('watch-together-broadcast', ({ room, videoId, action, currentTime, senderName }) => {
    if (!activeChat || room !== getRoomId(activeChat.id)) return;
    const box = document.getElementById('watchTogetherFloatBox');
    if (box) {
      box.style.display = 'block';
      upgradeWatchTogetherBox();
    }
    if (videoId) {
      mountOrLoadYtPlayer(videoId, Number(currentTime || 0), action !== 'pause');
    }
    const st = document.getElementById('watchTogetherStatusLine');
    if (st) {
      const mm = Math.floor((currentTime || 0) / 60);
      const ss = String(Math.floor((currentTime || 0) % 60)).padStart(2, '0');
      st.textContent = `🎬 ${senderName || 'Friend'} ${action === 'pause' ? 'paused' : 'playing'} at ${mm}:${ss}`;
    }
  });

  setTimeout(upgradeWatchTogetherBox, 1500);
})();