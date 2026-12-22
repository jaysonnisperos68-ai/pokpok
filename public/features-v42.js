(function () {
  let currentWatchVideoId = '';
  let watchElapsedSec = 0;
  let watchIsPlaying = false;
  let watchTickTimer = null;

  function extractYtId(input) {
    if (!input) return '';
    const clean = String(input).trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
    const m = clean.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : '';
  }

  function applyResponsiveWatchSize() {
    const box = document.getElementById('watchTogetherFloatBox');
    const wrap = document.getElementById('watchTogetherPlayerWrap');
    if (!box || !wrap) return;
    const isMobile = window.innerWidth < 768;
    if (isMobile) {
      box.style.cssText = 'display:' + box.style.display + '; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); z-index:9550; width:96vw; max-width:96vw; background:#0f172a; color:#fff; border:2px solid #ef4444; border-radius:16px; padding:10px 12px; box-shadow:0 24px 60px rgba(0,0,0,0.88);';
      wrap.style.cssText = 'width:100%; height:38vh; min-height:230px; max-height:340px; background:#000; border-radius:12px; overflow:hidden; display:flex; align-items:center; justify-content:center; font-size:12px; color:#94a3b8;';
    } else {
      box.style.cssText = 'display:' + box.style.display + '; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); z-index:9550; width:92vw; max-width:1180px; background:#0f172a; color:#fff; border:2px solid #ef4444; border-radius:22px; padding:16px 20px; box-shadow:0 24px 60px rgba(0,0,0,0.88);';
      wrap.style.cssText = 'width:100%; height:64vh; min-height:460px; max-height:680px; background:#000; border-radius:12px; overflow:hidden; display:flex; align-items:center; justify-content:center; font-size:12px; color:#94a3b8;';
    }
  }
  window.addEventListener('resize', applyResponsiveWatchSize);

  function ensureV42Modals() {
    if (document.getElementById('v42ModalsRoot')) return;
    const root = document.createElement('div');
    root.id = 'v42ModalsRoot';
    root.innerHTML = `
      <div id="watchTogetherFloatBox" style="display:none;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
          <span style="font-size:12.5px; font-weight:800; color:#f87171;">🎬 YOUTUBE WATCH TOGETHER</span>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" onclick="syncWatchTogetherSeek(-10)" style="background:rgba(255,255,255,0.16); color:#fff; border:none; padding:6px 10px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">↺ -10s</button>
            <button type="button" onclick="syncWatchTogetherAction('play')" style="background:#22c55e; color:#000; border:none; padding:6px 13px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">▶ Resume / Play</button>
            <button type="button" onclick="syncWatchTogetherAction('pause')" style="background:#f59e0b; color:#000; border:none; padding:6px 13px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">⏸ Pause</button>
            <button type="button" onclick="syncWatchTogetherSeek(10)" style="background:rgba(255,255,255,0.16); color:#fff; border:none; padding:6px 10px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">+10s ↻</button>
            <button type="button" onclick="closeWatchTogetherModal()" style="background:#ef4444; color:#fff; border:none; padding:6px 11px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer;">✕</button>
          </div>
        </div>
        <div style="display:flex; gap:6px; margin-bottom:8px;">
          <input type="text" id="watchTogetherUrlInput" placeholder="I-paste ang YouTube link o Video ID..." style="flex:1; padding:8px 11px; border-radius:9px; border:1px solid rgba(255,255,255,0.2); background:#1e293b; color:#fff; font-size:12.5px;">
          <button type="button" onclick="loadAndSyncWatchVideo()" style="background:#ef4444; color:#fff; border:none; padding:8px 14px; border-radius:9px; font-size:12.5px; font-weight:700; cursor:pointer;">Watch</button>
        </div>
        <div id="watchTogetherPlayerWrap">Mag-paste ng YouTube link sa itaas para sabay manood!</div>
        <div id="watchTogetherStatusLine" style="font-size:11.5px; color:#cbd5e1; margin-top:6px;">Synced sa lahat ng nasa chat room na ito.</div>
      </div>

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
    applyResponsiveWatchSize();
  }

  function sendYtIframeCommand(funcName, args = []) {
    const iframe = document.getElementById('ytSyncIframe');
    if (!iframe || !iframe.contentWindow) return;
    iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: funcName, args: args }), '*');
  }

  function startWatchClock() {
    clearInterval(watchTickTimer);
    watchTickTimer = setInterval(() => { if (watchIsPlaying) watchElapsedSec += 1; }, 1000);
  }

  function loadWatchIframe(videoId, startSec = 0, autoPlay = true) {
    ensureV42Modals();
    const box = document.getElementById('watchTogetherFloatBox');
    const wrap = document.getElementById('watchTogetherPlayerWrap');
    if (!box || !wrap || !videoId) return;
    box.style.display = 'block';
    applyResponsiveWatchSize();

    const existingIframe = document.getElementById('ytSyncIframe');
    const isSameVideo = existingIframe && currentWatchVideoId === videoId;
    currentWatchVideoId = videoId;

    if (isSameVideo) {
      if (typeof startSec === 'number' && Math.abs(watchElapsedSec - startSec) > 2) {
        watchElapsedSec = Math.floor(startSec);
        sendYtIframeCommand('seekTo', [watchElapsedSec, true]);
      }
      if (autoPlay) { watchIsPlaying = true; sendYtIframeCommand('playVideo'); }
      else { watchIsPlaying = false; sendYtIframeCommand('pauseVideo'); }
      return;
    }

    watchElapsedSec = Math.floor(startSec || 0);
    watchIsPlaying = Boolean(autoPlay);
    startWatchClock();

    const ytHost = ['www', 'youtube', 'com'].join('.');
    const originParam = encodeURIComponent(window.location.origin);
    const src = `https://${ytHost}/embed/${videoId}?enablejsapi=1&origin=${originParam}&autoplay=${autoPlay ? 1 : 0}&start=${watchElapsedSec}&rel=0&playsinline=1`;
    wrap.innerHTML = `<iframe id="ytSyncIframe" width="100%" height="100%" src="${src}" title="YouTube Watch Together" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen style="display:block; width:100%; height:100%; border:none;"></iframe>`;
  }

  window.openWatchTogetherModal = function () {
    ensureV42Modals();
    const box = document.getElementById('watchTogetherFloatBox');
    if (box) { box.style.display = 'block'; applyResponsiveWatchSize(); }
  };

  window.closeWatchTogetherModal = function () {
    watchIsPlaying = false;
    sendYtIframeCommand('pauseVideo');
    const box = document.getElementById('watchTogetherFloatBox');
    if (box) box.style.display = 'none';
  };

  window.loadAndSyncWatchVideo = function () {
    const raw = document.getElementById('watchTogetherUrlInput')?.value || '';
    const vid = extractYtId(raw);
    if (!vid) { alert('Maglagay ng valid YouTube link o Video ID.'); return; }
    currentWatchVideoId = '';
    loadWatchIframe(vid, 0, true);
    socket.emit('watch-together-sync', { room: getRoomId(activeChat.id), videoId: vid, action: 'play', currentTime: 0, senderName: currentUser?.name || 'User' });
  };

  window.syncWatchTogetherAction = function (action) {
    if (!currentWatchVideoId) return;
    loadWatchIframe(currentWatchVideoId, watchElapsedSec, action === 'play');
    socket.emit('watch-together-sync', { room: getRoomId(activeChat.id), videoId: currentWatchVideoId, action, currentTime: watchElapsedSec, senderName: currentUser?.name || 'User' });
  };

  window.syncWatchTogetherSeek = function (deltaSec) {
    if (!currentWatchVideoId) return;
    watchElapsedSec = Math.max(0, watchElapsedSec + deltaSec);
    watchIsPlaying = true;
    sendYtIframeCommand('seekTo', [watchElapsedSec, true]);
    sendYtIframeCommand('playVideo');
    socket.emit('watch-together-sync', { room: getRoomId(activeChat.id), videoId: currentWatchVideoId, action: 'play', currentTime: watchElapsedSec, senderName: currentUser?.name || 'User' });
  };

  socket.on('watch-together-broadcast', ({ room, videoId, action, currentTime, senderName }) => {
    if (!activeChat || room !== getRoomId(activeChat.id)) return;
    if (videoId) loadWatchIframe(videoId, Number(currentTime || 0), action !== 'pause');
    const st = document.getElementById('watchTogetherStatusLine');
    if (st) {
      const mm = Math.floor((currentTime || 0) / 60);
      const ss = String(Math.floor((currentTime || 0) % 60)).padStart(2, '0');
      st.textContent = `🎬 ${senderName || 'Friend'} ${action === 'pause' ? 'paused' : 'playing'} at ${mm}:${ss}`;
    }
  });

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
    if (!title || totalAmount <= 0) { alert('Ilagay ang bill title at valid amount.'); return; }
    const participants = Array.from(document.querySelectorAll('.split-bill-chk:checked')).map((el) => ({ userId: el.value, name: el.dataset.name.replace(' (Ikaw)', '') }));
    if (!participants.length) { alert('Pumili ng kahit isang kasali sa hatian.'); return; }
    const res = await fetch('/api/split-bill/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderId: String(currentUser._id), senderName: currentUser.name, senderAvatar: currentUser.avatar || '', senderColor: currentUser.color || '#0084ff', receiverId: String(activeChat.id), title, totalAmount, participants })
    });
    if (res.ok) document.getElementById('splitBillModalOverlay').style.display = 'none';
  };

  window.toggleSplitBillPaid = async function (e, msgId) {
    if (e) e.stopPropagation();
    const res = await fetch('/api/split-bill/toggle-paid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: msgId, userId: String(currentUser._id) })
    });
    const data = await res.json();
    if (!res.ok) { alert(data.error || 'Hindi ma-update ang status.'); return; }
    renderSplitBillCardInsideBubble(msgId, data);
  };

  function buildSplitBillHtml(msgId, bill) {
    if (!bill) return '';
    const members = bill.members || [];
    const perPerson = members.length > 0 ? (bill.totalAmount / members.length) : bill.totalAmount;
    const paidCount = members.filter((m) => m.paid).length;
    const amMember = members.some((m) => String(m.userId) === String(currentUser?._id || ''));
    const rows = members.map((m) => `<div style="display:flex; justify-content:space-between; align-items:center; font-size:12.5px; padding:5px 8px; background:rgba(0,0,0,0.22); border-radius:8px; margin-top:4px;"><span>${m.paid ? '✅' : '⏳'} ${String(m.name).replace(/</g, '&lt;')}</span><span style="font-weight:700;">₱${perPerson.toFixed(2)} ${m.paid ? '(Paid)' : '(Unpaid)'}</span></div>`).join('');
    const toggleBtn = amMember ? `<button type="button" onclick="toggleSplitBillPaid(event, '${msgId}')" style="margin-top:8px; width:100%; background:rgba(255,255,255,0.22); border:1px solid rgba(255,255,255,0.35); color:#fff; padding:7px 10px; border-radius:10px; font-size:12px; font-weight:800; cursor:pointer;">Toggle My Share Paid / Unpaid</button>` : '';
    return `<div id="bill-box-${msgId}" onclick="event.stopPropagation()" style="min-width:240px;"><div style="font-size:11.5px; font-weight:800; opacity:0.9;">💸 SPLIT BILL (${paidCount}/${members.length} Paid)</div><div style="font-size:15.5px; font-weight:800; margin-top:2px;">${String(bill.title).replace(/</g, '&lt;')} — ₱${Number(bill.totalAmount).toLocaleString()}</div><div style="font-size:11.5px; opacity:0.85; margin-bottom:4px;">₱${perPerson.toFixed(2)} each</div>${rows}${toggleBtn}</div>`;
  }

  function renderSplitBillCardInsideBubble(msgId, bill) {
    if (typeof messageDataStore !== 'undefined' && messageDataStore[msgId]) messageDataStore[msgId].splitBill = bill;
    const existing = document.getElementById('bill-box-' + msgId);
    if (existing) { existing.outerHTML = buildSplitBillHtml(msgId, bill); return; }
    const bubble = document.getElementById('bubble-text-' + msgId);
    if (bubble && bill) bubble.innerHTML = buildSplitBillHtml(msgId, bill);
  }
  socket.on('split-bill-updated', ({ messageId, splitBill }) => { if (messageId && splitBill) renderSplitBillCardInsideBubble(messageId, splitBill); });

  function getMutedRooms() { try { return JSON.parse(localStorage.getItem('mutedChatRooms') || '[]'); } catch (e) { return []; } }
  function saveMutedRooms(arr) { localStorage.setItem('mutedChatRooms', JSON.stringify(arr)); }

  window.toggleMuteActiveRoom = function () {
    if (!activeChat) return;
    const room = getRoomId(activeChat.id);
    const muted = getMutedRooms();
    const idx = muted.indexOf(room);
    if (idx > -1) { muted.splice(idx, 1); saveMutedRooms(muted); alert(`🔔 Unmuted notifications para sa ${activeChat.name}.`); }
    else { muted.push(room); saveMutedRooms(muted); alert(`🔕 Naka-mute na ang notifications para sa ${activeChat.name}.`); }
    updateMuteBtnLabel();
  };

  function updateMuteBtnLabel() {
    const lbl = document.getElementById('convoMuteNotifLabel');
    if (!lbl || !activeChat) return;
    lbl.textContent = getMutedRooms().includes(getRoomId(activeChat.id)) ? 'Unmute Chat Notifications (Muted)' : 'Mute Chat Notifications';
  }

  window.editConvoNickname = async function () {
    if (!activeChat || isGroupChatId(activeChat.id)) { alert('Sa Private Chat lang maaaring mag-set ng custom nickname.'); return; }
    const newNick = prompt(`Mag-set ng custom nickname para kay ${activeChat.name} (iwanang blanko para i-reset):`);
    if (newNick === null) return;
    const res = await fetch('/api/room-nickname', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: getRoomId(activeChat.id), targetUserId: String(activeChat.id), nickname: newNick.trim() })
    });
    if (res.ok) { const data = await res.json(); applyNicknameToHeader(data.nicknames); }
  };

  function applyNicknameToHeader(nicknames) {
    if (!activeChat || isGroupChatId(activeChat.id)) return;
    const custom = nicknames && nicknames[String(activeChat.id)];
    const hName = document.getElementById('headerName');
    const iName = document.getElementById('infoName');
    if (hName) hName.textContent = custom || activeChat.name;
    if (iName) iName.textContent = custom ? `${custom} (${activeChat.name})` : activeChat.name;
  }
  socket.on('room-nickname-updated', ({ room, nicknames }) => { if (activeChat && room === getRoomId(activeChat.id)) applyNicknameToHeader(nicknames); });

  function injectV42IntoConvoSettings() {
    ensureV42Modals();
    const box = document.getElementById('convoToolsSettingsBox');
    if (box && !document.getElementById('convoWatchTogetherBtn')) {
      box.insertAdjacentHTML('beforeend', `
        <button type="button" id="convoWatchTogetherBtn" onclick="openWatchTogetherModal()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;"><span style="font-size:18px;">🎬</span><span>YouTube Watch Together</span></button>
        <button type="button" id="convoSplitBillBtn" onclick="openSplitBillModal()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;"><span style="font-size:18px;">💸</span><span>Split Bill & Expense Tracker</span></button>
        <button type="button" id="convoNicknameBtn" onclick="editConvoNickname()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;"><span style="font-size:18px;">🏷️</span><span>Custom Chat Nickname</span></button>
        <button type="button" id="convoMuteNotifBtn" onclick="toggleMuteActiveRoom()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;"><span style="font-size:18px;">🔕</span><span id="convoMuteNotifLabel">Mute Chat Notifications</span></button>
      `);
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
        const res = await fetch(`/api/room-meta/${getRoomId(id)}`);
        const meta = await res.json();
        if (meta && meta.nicknames) applyNicknameToHeader(meta.nicknames);
      } catch (e) {}
    };
  }

  const origAppend42 = window.appendMessageToUI;
  if (typeof origAppend42 === 'function') {
    window.appendMessageToUI = function (msg) {
      origAppend42.apply(this, arguments);
      if (msg && msg.splitBill) renderSplitBillCardInsideBubble(String(msg._id), msg.splitBill);
    };
  }

  window.addEventListener('DOMContentLoaded', () => setTimeout(injectV42IntoConvoSettings, 1000));
  setTimeout(injectV42IntoConvoSettings, 1100);
  setInterval(injectV42IntoConvoSettings, 2200);
})();

(function () {
  function ensureCenterBillOverlay() {
    if (document.getElementById('centerBillFloatOverlay')) return;
    const ov = document.createElement('div');
    ov.id = 'centerBillFloatOverlay';
    ov.style.cssText = 'display:none; position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); z-index:9510; width:calc(100% - 100px); max-width:660px; min-width:290px; background:linear-gradient(135deg, #064e3b, #0f172a); color:#fff; border:2px solid #10b981; border-radius:24px; padding:22px 24px; box-shadow:0 22px 55px rgba(0,0,0,0.85);';
    ov.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
        <span style="font-size:13px; font-weight:800; color:#34d399; letter-spacing:0.6px;">💸 SPLIT BILL</span>
        <button type="button" onclick="hideCenterSplitBillCard()" style="background:rgba(255,255,255,0.14); border:none; color:#fff; padding:6px 12px; border-radius:10px; font-size:12px; font-weight:700; cursor:pointer;">✕ Hide</button>
      </div>
      <div id="centerBillCardBody"></div>
    `;
    document.body.appendChild(ov);
  }

  function isBillDismissed(msgId) {
    try {
      const d = JSON.parse(localStorage.getItem('dismissedSplitBills') || '[]');
      return d.includes(String(msgId));
    } catch (e) { return false; }
  }

  window.hideCenterSplitBillCard = function () {
    const ov = document.getElementById('centerBillFloatOverlay');
    if (!ov) return;
    const id = ov.dataset.msgId;
    if (id) {
      try {
        const d = JSON.parse(localStorage.getItem('dismissedSplitBills') || '[]');
        if (!d.includes(String(id))) {
          d.push(String(id));
          localStorage.setItem('dismissedSplitBills', JSON.stringify(d));
        }
      } catch (e) {}
    }
    ov.style.display = 'none';
  };

  function buildLargeCenterBillHtml(msgId, bill) {
    const members = bill.members || [];
    const perPerson = members.length > 0 ? (bill.totalAmount / members.length) : bill.totalAmount;
    const paidCount = members.filter((m) => m.paid).length;
    const amMember = members.some((m) => String(m.userId) === String(currentUser?._id || ''));

    const rows = members.map((m) => `
      <div style="display:flex; justify-content:space-between; align-items:center; font-size:15.5px; font-weight:700; padding:13px 16px; background:${m.paid ? 'rgba(16,185,129,0.24)' : 'rgba(255,255,255,0.08)'}; border:${m.paid ? '1.5px solid #34d399' : '1px solid rgba(255,255,255,0.2)'}; border-radius:14px; margin-top:10px;">
        <span>${m.paid ? '✅' : '⏳'} ${String(m.name).replace(/</g, '&lt;')}</span>
        <span>₱${perPerson.toFixed(2)} ${m.paid ? '(Paid)' : '(Unpaid)'}</span>
      </div>
    `).join('');

    const toggleBtn = amMember
      ? `<button type="button" onclick="toggleSplitBillPaid(event, '${msgId}')" style="margin-top:14px; width:100%; background:#10b981; border:none; color:#042f2e; padding:13px 16px; border-radius:14px; font-size:14.5px; font-weight:800; cursor:pointer;">Toggle My Share Paid / Unpaid</button>`
      : '';

    return `
      <div style="width:100%;">
        <div style="font-size:20px; font-weight:800; line-height:1.35;">${String(bill.title).replace(/</g, '&lt;')} — ₱${Number(bill.totalAmount).toLocaleString()}</div>
        <div style="font-size:13px; opacity:0.88; margin-top:3px; margin-bottom:6px;">₱${perPerson.toFixed(2)} each • ${paidCount}/${members.length} Paid</div>
        ${rows}
        ${toggleBtn}
      </div>
    `;
  }

  window.openCenterSplitBillCard = function (msgId, bill) {
    ensureCenterBillOverlay();
    const ov = document.getElementById('centerBillFloatOverlay');
    const body = document.getElementById('centerBillCardBody');
    if (!ov || !body || !bill) return;
    ov.dataset.msgId = String(msgId);
    body.innerHTML = buildLargeCenterBillHtml(msgId, bill);
    ov.style.display = 'block';
  };

  function buildCompactBillPillHtml(msgId, bill) {
    const members = bill.members || [];
    const paidCount = members.filter((m) => m.paid).length;
    return `
      <div id="bill-box-${msgId}" onclick="event.stopPropagation(); openCenterSplitBillCard('${msgId}', messageDataStore['${msgId}'].splitBill)" style="display:inline-flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:700;">
        <span>💸 ${String(bill.title).replace(/</g, '&lt;')} (₱${Number(bill.totalAmount).toLocaleString()})</span>
        <span style="background:rgba(255,255,255,0.22); padding:3px 9px; border-radius:10px; font-size:11.5px;">Open (${paidCount}/${members.length} Paid)</span>
      </div>
    `;
  }

  function syncBillDisplays(msgId, bill) {
    if (!bill) return;
    if (typeof messageDataStore !== 'undefined' && messageDataStore[msgId]) {
      messageDataStore[msgId].splitBill = bill;
    }
    const box = document.getElementById('bill-box-' + msgId);
    if (box) {
      box.outerHTML = buildCompactBillPillHtml(msgId, bill);
    } else {
      const bubble = document.getElementById('bubble-text-' + msgId);
      if (bubble) bubble.innerHTML = buildCompactBillPillHtml(msgId, bill);
    }

    const ov = document.getElementById('centerBillFloatOverlay');
    if (ov && ov.style.display !== 'none' && ov.dataset.msgId === String(msgId)) {
      window.openCenterSplitBillCard(msgId, bill);
    }
  }

  socket.off('split-bill-updated');
  socket.on('split-bill-updated', ({ messageId, splitBill }) => {
    if (messageId && splitBill) syncBillDisplays(messageId, splitBill);
  });

  const origRenderMsgsBill = window.renderMessages;
  if (typeof origRenderMsgsBill === 'function') {
    window.renderMessages = function (messages) {
      origRenderMsgsBill.apply(this, arguments);
      const ov = document.getElementById('centerBillFloatOverlay');
      if (ov) ov.style.display = 'none';
      const bills = (messages || []).filter((m) => m && m.splitBill && m.splitBill.title);
      bills.forEach((b) => syncBillDisplays(String(b._id), b.splitBill));
      if (bills.length > 0) {
        const latest = bills[bills.length - 1];
        if (!isBillDismissed(latest._id)) {
          window.openCenterSplitBillCard(String(latest._id), latest.splitBill);
        }
      }
    };
  }

  const origAppendBill = window.appendMessageToUI;
  if (typeof origAppendBill === 'function') {
    window.appendMessageToUI = function (msg) {
      origAppendBill.apply(this, arguments);
      if (msg && msg.splitBill && msg.splitBill.title) {
        syncBillDisplays(String(msg._id), msg.splitBill);
        if (!isBillDismissed(msg._id)) {
          window.openCenterSplitBillCard(String(msg._id), msg.splitBill);
        }
      }
    };
  }
})();
(function () {
  let wtVideoMode = 'none'; // 'yt' | 'html5' | 'iframe'
  let wtCurrentUrl = '';
  let wtElapsed = 0;
  let wtPlaying = false;
  let wtClock = null;

  function parseUniversalVideo(rawUrl) {
    const clean = String(rawUrl || '').trim();
    if (!clean) return null;
    const ytMatch = clean.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch || /^[a-zA-Z0-9_-]{11}$/.test(clean)) {
      const vid = ytMatch ? ytMatch[1] : clean;
      const ytHost = ['www', 'youtube', 'com'].join('.');
      return {
        mode: 'yt',
        id: vid,
        src: `https://${ytHost}/embed/${vid}?enablejsapi=1&autoplay=1&rel=0&playsinline=1`
      };
    }
    if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(clean) || clean.startsWith('blob:') || clean.startsWith('data:video')) {
      return { mode: 'html5', id: clean, src: clean };
    }
    if (/^https?:\/\//i.test(clean)) {
      return { mode: 'iframe', id: clean, src: clean };
    }
    return null;
  }

  function ensureTikTokWatchRoom() {
    if (document.getElementById('tiktokWatchRoomOverlay')) return;

    const st = document.createElement('style');
    st.textContent = `
      @keyframes floatHeartUp {
        0% { transform: translateY(0) scale(0.8); opacity: 1; }
        100% { transform: translateY(-220px) scale(1.45); opacity: 0; }
      }
      .wt-float-emoji {
        position: absolute;
        bottom: 18px;
        right: 22px;
        font-size: 28px;
        pointer-events: none;
        animation: floatHeartUp 1.8s ease-out forwards;
        z-index: 20;
      }
      @media (min-width: 860px) {
        #wtRoomSplitBody { flex-direction: row !important; }
        #wtVideoPane { flex: 1.65 !important; height: 100% !important; }
        #wtLiveChatPane { flex: 1 !important; height: 100% !important; border-top: none !important; border-left: 1px solid rgba(255,255,255,0.14) !important; }
      }
    `;
    document.head.appendChild(st);

    const ov = document.createElement('div');
    ov.id = 'tiktokWatchRoomOverlay';
    ov.style.cssText = 'display:none; position:fixed; inset:0; z-index:9600; background:#090d16; color:#fff; flex-direction:column;';
    ov.innerHTML = `
      <!-- Top Bar -->
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; background:#0f172a; border-bottom:1px solid rgba(255,255,255,0.12); gap:8px; flex-wrap:wrap;">
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="background:#ef4444; color:#fff; font-size:11px; font-weight:800; padding:3px 8px; border-radius:6px;">LIVE WATCH ROOM</span>
          <strong id="wtRoomTitleLabel" style="font-size:14px;">Watch Party</strong>
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <button type="button" onclick="wtControlSeek(-10)" style="background:rgba(255,255,255,0.14); color:#fff; border:none; padding:6px 10px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">↺ -10s</button>
          <button type="button" onclick="wtControlPlayPause('play')" style="background:#22c55e; color:#000; border:none; padding:6px 12px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer;">▶ Play</button>
          <button type="button" onclick="wtControlPlayPause('pause')" style="background:#f59e0b; color:#000; border:none; padding:6px 12px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer;">⏸ Pause</button>
          <button type="button" onclick="wtControlSeek(10)" style="background:rgba(255,255,255,0.14); color:#fff; border:none; padding:6px 10px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">+10s ↻</button>
          <button type="button" onclick="closeTikTokWatchRoom()" style="background:#ef4444; color:#fff; border:none; padding:6px 12px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer;">✕ Leave Room</button>
        </div>
      </div>

      <!-- URL & Local Video Loader Bar -->
      <div style="display:flex; gap:6px; padding:8px 12px; background:#111827; border-bottom:1px solid rgba(255,255,255,0.1); align-items:center;">
        <input type="text" id="wtUniversalUrlInput" placeholder="Paste YouTube link, .mp4 video URL, o kahit anong embed link..." style="flex:1; padding:8px 12px; border-radius:10px; border:1px solid rgba(255,255,255,0.2); background:#1e293b; color:#fff; font-size:12.5px;">
        <button type="button" onclick="loadUniversalWatchUrl()" style="background:#ef4444; color:#fff; border:none; padding:8px 14px; border-radius:10px; font-size:12.5px; font-weight:800; cursor:pointer;">▶ Load</button>
        <label style="background:#2563eb; color:#fff; padding:8px 11px; border-radius:10px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">
          📁 Local Video
          <input type="file" id="wtLocalVideoInput" accept="video/*" style="display:none;" onchange="loadLocalWatchVideoFile(this)">
        </label>
      </div>

      <!-- Split Body: Video Screen + TikTok Live Chat -->
      <div id="wtRoomSplitBody" style="flex:1; display:flex; flex-direction:column; overflow:hidden;">
        <!-- Video Screen -->
        <div id="wtVideoPane" style="position:relative; width:100%; height:48%; min-height:230px; background:#000; display:flex; align-items:center; justify-content:center; overflow:hidden;">
          <div id="wtPlayerContainer" style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; color:#94a3b8; font-size:13px; text-align:center; padding:16px;">
            Mag-paste ng YouTube link, .mp4 URL, o pumili ng Local Video sa itaas!
          </div>
          <div id="wtSyncBanner" style="position:absolute; top:10px; left:12px; background:rgba(0,0,0,0.62); padding:4px 10px; border-radius:12px; font-size:11px; color:#e2e8f0; pointer-events:none;">
            🎬 Ready to watch together
          </div>
        </div>

        <!-- TikTok Style Live Chat Bottom/Side Pane -->
        <div id="wtLiveChatPane" style="flex:1; display:flex; flex-direction:column; background:linear-gradient(180deg, #0b1120 0%, #060913 100%); border-top:1px solid rgba(255,255,255,0.14); overflow:hidden;">
          <div style="padding:7px 14px; font-size:11.5px; font-weight:800; color:#38bdf8; border-bottom:1px solid rgba(255,255,255,0.08); display:flex; justify-content:space-between;">
            <span>💬 LIVE ROOM CHAT</span>
            <span style="opacity:0.75;">Real-time comments</span>
          </div>
          <div id="wtLiveChatFeed" style="flex:1; overflow-y:auto; padding:10px 14px; display:flex; flex-direction:column; gap:7px; font-size:13px;"></div>
          <div style="display:flex; align-items:center; gap:6px; padding:9px 12px; background:#0f172a; border-top:1px solid rgba(255,255,255,0.1);">
            <input type="text" id="wtLiveCommentInput" placeholder="Mag-comment sa live room..." onkeydown="if(event.key==='Enter'){event.preventDefault(); sendWtLiveComment();}" style="flex:1; padding:9px 13px; border-radius:20px; border:1px solid rgba(255,255,255,0.18); background:#1e293b; color:#fff; font-size:13px;">
            <button type="button" onclick="sendWtLiveComment()" style="background:#0084ff; color:#fff; border:none; padding:9px 14px; border-radius:20px; font-size:12.5px; font-weight:800; cursor:pointer;">Send</button>
            <button type="button" onclick="sendWtFloatingEmoji('❤️')" style="background:rgba(239,68,68,0.22); border:1px solid rgba(239,68,68,0.45); color:#fff; width:36px; height:36px; border-radius:50%; font-size:17px; cursor:pointer;">❤️</button>
            <button type="button" onclick="sendWtFloatingEmoji('🔥')" style="background:rgba(245,158,11,0.22); border:1px solid rgba(245,158,11,0.45); color:#fff; width:36px; height:36px; border-radius:50%; font-size:17px; cursor:pointer;">🔥</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(ov);
  }

  function startWtClock() {
    clearInterval(wtClock);
    wtClock = setInterval(() => {
      if (wtPlaying) wtElapsed += 1;
    }, 1000);
  }

  function sendYtCmd(func, args = []) {
    const ifr = document.getElementById('wtYtFrame');
    if (ifr && ifr.contentWindow) {
      ifr.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
    }
  }

  function mountUniversalPlayer(parsed, startSec = 0, autoPlay = true) {
    ensureTikTokWatchRoom();
    const container = document.getElementById('wtPlayerContainer');
    if (!container || !parsed) return;

    const isSame = wtVideoMode === parsed.mode && wtCurrentUrl === parsed.src;
    wtVideoMode = parsed.mode;
    wtCurrentUrl = parsed.src;

    if (isSame) {
      if (parsed.mode === 'yt') {
        if (Math.abs(wtElapsed - startSec) > 2) {
          wtElapsed = Math.floor(startSec);
          sendYtCmd('seekTo', [wtElapsed, true]);
        }
        if (autoPlay) { wtPlaying = true; sendYtCmd('playVideo'); }
        else { wtPlaying = false; sendYtCmd('pauseVideo'); }
      } else if (parsed.mode === 'html5') {
        const vidEl = document.getElementById('wtHtml5Video');
        if (vidEl) {
          if (Math.abs(vidEl.currentTime - startSec) > 2) vidEl.currentTime = startSec;
          if (autoPlay) { wtPlaying = true; vidEl.play().catch(()=>{}); }
          else { wtPlaying = false; vidEl.pause(); }
        }
      }
      return;
    }

    wtElapsed = Math.floor(startSec || 0);
    wtPlaying = Boolean(autoPlay);
    startWtClock();

    if (parsed.mode === 'yt') {
      const originParam = encodeURIComponent(window.location.origin);
      const fullSrc = `${parsed.src}&origin=${originParam}&start=${wtElapsed}`;
      container.innerHTML = `<iframe id="wtYtFrame" width="100%" height="100%" src="${fullSrc}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen style="width:100%; height:100%; border:none;"></iframe>`;
    } else if (parsed.mode === 'html5') {
      container.innerHTML = `<video id="wtHtml5Video" src="${parsed.src}" controls ${autoPlay ? 'autoplay' : ''} playsinline style="width:100%; height:100%; max-height:100%; background:#000;"></video>`;
      const vidEl = document.getElementById('wtHtml5Video');
      if (vidEl && wtElapsed > 0) vidEl.currentTime = wtElapsed;
    } else {
      container.innerHTML = `<iframe id="wtGenericFrame" src="${parsed.src}" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen style="width:100%; height:100%; border:none;"></iframe>`;
    }
  }

  function appendWtChatLine(senderName, text, isSystem = false) {
    const feed = document.getElementById('wtLiveChatFeed');
    if (!feed) return;
    const line = document.createElement('div');
    if (isSystem) {
      line.style.cssText = 'font-size:11.5px; color:#94a3b8; background:rgba(255,255,255,0.06); padding:4px 10px; border-radius:10px; align-self:flex-start;';
      line.textContent = text;
    } else {
      line.style.cssText = 'background:rgba(255,255,255,0.08); padding:6px 11px; border-radius:12px; align-self:flex-start; max-width:92%; word-break:break-word;';
      line.innerHTML = `<strong style="color:#38bdf8; margin-right:6px;">${String(senderName).replace(/</g, '&lt;')}:</strong><span>${String(text).replace(/</g, '&lt;')}</span>`;
    }
    feed.appendChild(line);
    feed.scrollTop = feed.scrollHeight;
  }

  function spawnFloatingEmoji(emoji) {
    const pane = document.getElementById('wtVideoPane');
    if (!pane) return;
    const el = document.createElement('div');
    el.className = 'wt-float-emoji';
    el.style.right = (16 + Math.floor(Math.random() * 45)) + 'px';
    el.textContent = emoji || '❤️';
    pane.appendChild(el);
    setTimeout(() => el.remove(), 1850);
  }

  window.openWatchTogetherModal = function () {
    ensureTikTokWatchRoom();
    const ov = document.getElementById('tiktokWatchRoomOverlay');
    const title = document.getElementById('wtRoomTitleLabel');
    if (title && activeChat) title.textContent = `Watch Party • ${activeChat.name}`;
    ov.style.display = 'flex';
    appendWtChatLine('', `👋 Pumasok ka sa Watch Party Room kasama si ${activeChat?.name || 'Room'}.`, true);
  };

  window.closeTikTokWatchRoom = function () {
    wtPlaying = false;
    sendYtCmd('pauseVideo');
    const vidEl = document.getElementById('wtHtml5Video');
    if (vidEl) vidEl.pause();
    const ov = document.getElementById('tiktokWatchRoomOverlay');
    if (ov) ov.style.display = 'none';
  };

  window.loadUniversalWatchUrl = function () {
    const raw = document.getElementById('wtUniversalUrlInput')?.value || '';
    const parsed = parseUniversalVideo(raw);
    if (!parsed) {
      alert('Maglagay ng valid YouTube URL, .mp4 video link, o embed link.');
      return;
    }
    wtCurrentUrl = '';
    mountUniversalPlayer(parsed, 0, true);
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: raw.trim(),
      action: 'play',
      currentTime: 0,
      senderName: currentUser?.name || 'User'
    });
  };

  window.loadLocalWatchVideoFile = function (input) {
    const file = input?.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    wtCurrentUrl = '';
    mountUniversalPlayer({ mode: 'html5', id: blobUrl, src: blobUrl }, 0, true);
    appendWtChatLine('', `📁 Nag-load ka ng local video: ${file.name}`, true);
  };

  window.wtControlPlayPause = function (action) {
    if (!wtCurrentUrl) return;
    const isPlay = action === 'play';
    const curSec = wtVideoMode === 'html5'
      ? Math.floor(document.getElementById('wtHtml5Video')?.currentTime || wtElapsed)
      : wtElapsed;
    mountUniversalPlayer({ mode: wtVideoMode, id: wtCurrentUrl, src: wtCurrentUrl }, curSec, isPlay);
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: document.getElementById('wtUniversalUrlInput')?.value || wtCurrentUrl,
      action,
      currentTime: curSec,
      senderName: currentUser?.name || 'User'
    });
  };

  window.wtControlSeek = function (delta) {
    if (!wtCurrentUrl) return;
    const baseSec = wtVideoMode === 'html5'
      ? Math.floor(document.getElementById('wtHtml5Video')?.currentTime || wtElapsed)
      : wtElapsed;
    const nextSec = Math.max(0, baseSec + delta);
    wtElapsed = nextSec;
    if (wtVideoMode === 'yt') {
      sendYtCmd('seekTo', [nextSec, true]);
      sendYtCmd('playVideo');
    } else if (wtVideoMode === 'html5') {
      const v = document.getElementById('wtHtml5Video');
      if (v) { v.currentTime = nextSec; v.play().catch(()=>{}); }
    }
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: document.getElementById('wtUniversalUrlInput')?.value || wtCurrentUrl,
      action: 'play',
      currentTime: nextSec,
      senderName: currentUser?.name || 'User'
    });
  };

  window.sendWtLiveComment = function () {
    const inp = document.getElementById('wtLiveCommentInput');
    const text = (inp?.value || '').trim();
    if (!text || !activeChat) return;
    inp.value = '';
    const myName = currentUser?.name || 'User';
    appendWtChatLine(myName, text, false);
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: '',
      action: 'chat',
      currentTime: 0,
      senderName: myName,
      chatText: text
    });
  };

  window.sendWtFloatingEmoji = function (emoji) {
    if (!activeChat) return;
    spawnFloatingEmoji(emoji);
    socket.emit('watch-together-sync', {
      room: getRoomId(activeChat.id),
      videoId: '',
      action: 'emoji',
      currentTime: 0,
      senderName: currentUser?.name || 'User',
      chatText: emoji
    });
  };

  socket.off('watch-together-broadcast');
  socket.on('watch-together-broadcast', ({ room, videoId, action, currentTime, senderName, chatText }) => {
    if (!activeChat || room !== getRoomId(activeChat.id)) return;
    const isMe = String(senderName) === String(currentUser?.name);

    if (action === 'chat' && chatText) {
      if (!isMe) appendWtChatLine(senderName || 'Friend', chatText, false);
      return;
    }
    if (action === 'emoji' && chatText) {
      if (!isMe) spawnFloatingEmoji(chatText);
      return;
    }

    ensureTikTokWatchRoom();
    document.getElementById('tiktokWatchRoomOverlay').style.display = 'flex';
    if (videoId) {
      const parsed = parseUniversalVideo(videoId);
      if (parsed) mountUniversalPlayer(parsed, Number(currentTime || 0), action !== 'pause');
    }
    const banner = document.getElementById('wtSyncBanner');
    if (banner) {
      banner.textContent = `🎬 ${senderName || 'Friend'} ${action === 'pause' ? 'paused' : 'playing'}`;
    }
  });
})();
(function () {
  window.loadUniversalWatchUrl = async function () {
    const raw = (document.getElementById('wtUniversalUrlInput')?.value || '').trim();
    if (!raw) { alert('Maglagay ng valid video link.'); return; }
    const container = document.getElementById('wtPlayerContainer');
    if (container) container.innerHTML = '<div style="color:#38bdf8; font-weight:700;">⏳ Kinukuha ang video stream para i-play sa loob ng room...</div>';

    try {
      const res = await fetch('/api/watch/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: raw })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Hindi ma-load ang link.');
        return;
      }
      if (data.mode === 'html5') {
        container.innerHTML = `<video id="wtHtml5Video" src="${data.src}" controls autoplay playsinline style="width:100%; height:100%; background:#000;"></video>`;
      } else {
        const originParam = data.mode === 'yt' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
        container.innerHTML = `<iframe id="${data.mode === 'yt' ? 'wtYtFrame' : 'wtGenericFrame'}" src="${data.src}${originParam}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen style="width:100%; height:100%; border:none;"></iframe>`;
      }
      socket.emit('watch-together-sync', {
        room: getRoomId(activeChat.id),
        videoId: data.src,
        action: 'play',
        currentTime: 0,
        senderName: currentUser?.name || 'User'
      });
    } catch (e) {
      alert('Error loading video stream.');
    }
  };
})();
(function () {
  let wtLocalStream = null;
  const wtHostPeers = {};
  let wtViewerPc = null;
  const rtcConfig = { iceServers: [{ urls: 'stun:google.com' }, { urls: 'stun:google.com' }] };

  function injectScreenShareButton() {
    const localLbl = document.querySelector('#tiktokWatchRoomOverlay label');
    if (localLbl && !document.getElementById('wtShareScreenBtn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'wtShareScreenBtn';
      btn.onclick = toggleWtScreenShare;
      btn.style.cssText = 'background:#10b981; color:#042f2e; border:none; padding:8px 12px; border-radius:10px; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap;';
      btn.textContent = '🖥️ Share Screen / Movie';
      localLbl.parentElement.appendChild(btn);
    }
  }

  window.stopWtScreenShare = function (silent = false) {
    if (wtLocalStream) { wtLocalStream.getTracks().forEach((t) => t.stop()); wtLocalStream = null; }
    Object.values(wtHostPeers).forEach((pc) => { try { pc.close(); } catch (e) {} });
    for (const k in wtHostPeers) delete wtHostPeers[k];
    const btn = document.getElementById('wtShareScreenBtn');
    if (btn) { btn.style.background = '#10b981'; btn.style.color = '#042f2e'; btn.textContent = '🖥️ Share Screen / Movie'; }
    if (!silent && activeChat) {
      socket.emit('wt-rtc-signal', { room: getRoomId(activeChat.id), fromUserId: String(currentUser?._id || ''), fromName: currentUser?.name || 'Host', signalType: 'stop-share' });
    }
  };

  window.toggleWtScreenShare = async function () {
    if (wtLocalStream) { stopWtScreenShare(false); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      alert('Hindi supported ang Screen Share sa browser na ito (gamitin ang Chrome/Edge sa Desktop/Laptop).');
      return;
    }
    try {
      const isMobileDev = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 820;
      let stream = null;
      if (isMobileDev) {
        try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); }
        catch (e1) { stream = await navigator.mediaDevices.getDisplayMedia({ video: true }); }
      } else {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30, max: 60 } }, audio: true });
      }
      wtLocalStream = stream;
      const container = document.getElementById('wtPlayerContainer');
      if (container) {
        container.innerHTML = '<video id="wtScreenShareVideo" autoplay muted playsinline style="width:100%; height:100%; object-fit:contain; background:#000;"></video>';
        const vEl = document.getElementById('wtScreenShareVideo');
        vEl.srcObject = stream;
        vEl.play().catch(() => {});
      }
      const btn = document.getElementById('wtShareScreenBtn');
      if (btn) { btn.style.background = '#ef4444'; btn.style.color = '#fff'; btn.textContent = '⏹ Stop Sharing'; }
      const banner = document.getElementById('wtSyncBanner');
      if (banner) banner.textContent = '🖥️ Live Screen / Movie Streaming Active';
      stream.getVideoTracks()[0].onended = () => stopWtScreenShare(false);
      const emitHostReady = () => {
        if (wtLocalStream && typeof activeChat !== 'undefined' && activeChat) {
          socket.emit('wt-rtc-signal', { room: getRoomId(activeChat.id), fromUserId: String(currentUser?._id || ''), fromName: currentUser?.name || 'Host', signalType: 'host-ready' });
        }
      };
      emitHostReady();
      if (window._wtHostHeartbeat) clearInterval(window._wtHostHeartbeat);
      window._wtHostHeartbeat = setInterval(() => {
        if (!wtLocalStream) { clearInterval(window._wtHostHeartbeat); return; }
        if (Object.keys(wtHostPeers || {}).length === 0) emitHostReady();
      }, 2500);
    } catch (err) {
      if (err && err.name !== 'NotAllowedError') {
        alert('Hindi masimulan ang Screen Share sa app/browser na ito. Buksan ang site sa Google Chrome sa phone para makapag-share screen.');
      }
    }
  };

  async function createOfferForViewer(viewerSocketId, room) {
    if (!wtLocalStream || !viewerSocketId) return;
    if (wtHostPeers[viewerSocketId]) { try { wtHostPeers[viewerSocketId].close(); } catch (e) {} }
    const pc = new RTCPeerConnection(rtcConfig);
    wtHostPeers[viewerSocketId] = pc;
    wtLocalStream.getTracks().forEach((track) => pc.addTrack(track, wtLocalStream));
    pc.onicecandidate = (ev) => {
      if (ev.candidate) socket.emit('wt-rtc-signal', { room, toSocketId: viewerSocketId, fromUserId: String(currentUser?._id || ''), fromName: currentUser?.name || 'Host', signalType: 'candidate', candidate: ev.candidate });
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('wt-rtc-signal', { room, toSocketId: viewerSocketId, fromUserId: String(currentUser?._id || ''), fromName: currentUser?.name || 'Host', signalType: 'offer', sdp: pc.localDescription });
  }

  socket.on('wt-rtc-signal', async ({ room, fromSocketId, fromName, signalType, sdp, candidate }) => {
    if (!activeChat || room !== getRoomId(activeChat.id)) return;
    if (signalType === 'host-ready') {
      const ov = document.getElementById('tiktokWatchRoomOverlay');
      if (ov) ov.style.display = 'flex';
      socket.emit('wt-rtc-signal', { room, toSocketId: fromSocketId, fromUserId: String(currentUser?._id || ''), fromName: currentUser?.name || 'Viewer', signalType: 'viewer-join' });
      return;
    }
    if (signalType === 'viewer-join' && wtLocalStream) { await createOfferForViewer(fromSocketId, room); return; }
    if (signalType === 'offer') {
      const ov = document.getElementById('tiktokWatchRoomOverlay');
      if (ov) ov.style.display = 'flex';
      if (wtViewerPc) { try { wtViewerPc.close(); } catch (e) {} }
      wtViewerPc = new RTCPeerConnection(rtcConfig);
      wtViewerPc.ontrack = (ev) => {
        const container = document.getElementById('wtPlayerContainer');
        if (container && ev.streams && ev.streams[0]) {
          container.innerHTML = '<video id="wtRemoteStreamVideo" autoplay playsinline controls style="width:100%; height:100%; object-fit:contain; background:#000;"></video>';
          const vid = document.getElementById('wtRemoteStreamVideo');
          vid.srcObject = ev.streams[0];
          vid.play().catch(() => {});
        }
        const banner = document.getElementById('wtSyncBanner');
        if (banner) banner.textContent = `🖥️ Watching ${fromName || 'Host'}'s Live Screen`;
      };
      wtViewerPc.onicecandidate = (ev) => {
        if (ev.candidate) socket.emit('wt-rtc-signal', { room, toSocketId: fromSocketId, fromUserId: String(currentUser?._id || ''), fromName: currentUser?.name || 'Viewer', signalType: 'candidate', candidate: ev.candidate });
      };
      await wtViewerPc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await wtViewerPc.createAnswer();
      await wtViewerPc.setLocalDescription(answer);
      socket.emit('wt-rtc-signal', { room, toSocketId: fromSocketId, fromUserId: String(currentUser?._id || ''), fromName: currentUser?.name || 'Viewer', signalType: 'answer', sdp: wtViewerPc.localDescription });
      return;
    }
    if (signalType === 'answer' && wtHostPeers[fromSocketId]) { await wtHostPeers[fromSocketId].setRemoteDescription(new RTCSessionDescription(sdp)); return; }
    if (signalType === 'candidate' && candidate) {
      const targetPc = wtHostPeers[fromSocketId] || wtViewerPc;
      if (targetPc) { try { await targetPc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (e) {} }
      return;
    }
    if (signalType === 'stop-share') {
      if (wtViewerPc) { try { wtViewerPc.close(); } catch (e) {} wtViewerPc = null; }
      const banner = document.getElementById('wtSyncBanner');
      if (banner) banner.textContent = `⏹ ${fromName || 'Host'} stopped screen sharing.`;
    }
  });

  const origOpenWt = window.openWatchTogetherModal;
  window.openWatchTogetherModal = function () {
    if (typeof origOpenWt === 'function') origOpenWt();
    injectScreenShareButton();
    if (activeChat) socket.emit('wt-rtc-signal', { room: getRoomId(activeChat.id), fromUserId: String(currentUser?._id || ''), fromName: currentUser?.name || 'Viewer', signalType: 'viewer-join' });
  };

  const origCloseWt = window.closeTikTokWatchRoom;
  window.closeTikTokWatchRoom = function () {
    stopWtScreenShare(false);
    if (wtViewerPc) { try { wtViewerPc.close(); } catch (e) {} wtViewerPc = null; }
    if (typeof origCloseWt === 'function') origCloseWt();
  };

  setInterval(injectScreenShareButton, 1800);
})();
(function () {
  let pipWindowRef = null;

  function injectPopoutChatButton() {
    const shareBtn = document.getElementById('wtShareScreenBtn');
    if (shareBtn && !document.getElementById('wtPopoutChatBtn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'wtPopoutChatBtn';
      btn.onclick = openFloatingLiveChatWindow;
      btn.style.cssText = 'background:#38bdf8; color:#0f172a; border:none; padding:8px 12px; border-radius:10px; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap;';
      btn.textContent = '📌 Pop-out Live Chat';
      shareBtn.parentElement.appendChild(btn);
    }
  }

  function renderHtmlIntoPip(win) {
    if (!win || win.closed) return;
    const doc = win.document;
    doc.title = '💬 Watch Party Live Chat';
    doc.body.style.cssText = 'margin:0; padding:0; background:#090d16; color:#fff; font-family:system-ui,-apple-system,sans-serif; display:flex; flex-direction:column; height:100vh; overflow:hidden;';
    doc.body.innerHTML = `
      <div style="padding:8px 12px; background:#0f172a; border-bottom:1px solid rgba(255,255,255,0.12); display:flex; justify-content:space-between; align-items:center;">
        <span style="font-size:12px; font-weight:800; color:#38bdf8;">💬 LIVE ROOM CHAT</span>
        <span style="font-size:10.5px; color:#94a3b8;">Always on top</span>
      </div>
      <div id="pipChatFeed" style="flex:1; overflow-y:auto; padding:10px; display:flex; flex-direction:column; gap:6px; font-size:12.5px;"></div>
      <div style="display:flex; gap:5px; padding:8px; background:#0f172a; border-top:1px solid rgba(255,255,255,0.1);">
        <input id="pipChatInput" type="text" placeholder="Reply habang nanonood..." style="flex:1; padding:7px 10px; border-radius:16px; border:1px solid rgba(255,255,255,0.2); background:#1e293b; color:#fff; font-size:12px; outline:none;">
        <button id="pipSendBtn" type="button" style="background:#0084ff; color:#fff; border:none; padding:7px 12px; border-radius:16px; font-size:12px; font-weight:800; cursor:pointer;">Send</button>
      </div>
    `;

    const mainFeed = document.getElementById('wtLiveChatFeed');
    const pipFeed = doc.getElementById('pipChatFeed');
    if (mainFeed && pipFeed) {
      pipFeed.innerHTML = mainFeed.innerHTML;
      pipFeed.scrollTop = pipFeed.scrollHeight;
    }

    const sendFromPip = () => {
      const inp = doc.getElementById('pipChatInput');
      const val = (inp?.value || '').trim();
      if (!val) return;
      inp.value = '';
      const mainInp = document.getElementById('wtLiveCommentInput');
      if (mainInp) {
        mainInp.value = val;
        if (typeof window.sendWtLiveComment === 'function') window.sendWtLiveComment();
      }
    };

    doc.getElementById('pipSendBtn').onclick = sendFromPip;
    doc.getElementById('pipChatInput').onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); sendFromPip(); }
    };
  }

  window.openFloatingLiveChatWindow = async function () {
    try {
      if (pipWindowRef && !pipWindowRef.closed) {
        pipWindowRef.focus();
        return;
      }
      if ('documentPictureInPicture' in window) {
        pipWindowRef = await window.documentPictureInPicture.requestWindow({ width: 340, height: 440 });
        renderHtmlIntoPip(pipWindowRef);
        return;
      }
      pipWindowRef = window.open('', 'WatchPartyLiveChatPopout', 'width=340,height=440,left=30,top=80,resizable=yes,scrollbars=yes');
      if (pipWindowRef) {
        renderHtmlIntoPip(pipWindowRef);
      } else {
        alert('I-allow ang pop-ups sa browser para lumabas ang floating Live Chat window.');
      }
    } catch (err) {
      alert('Hindi mabuksan ang floating chat: ' + err.message);
    }
  };

  setInterval(() => {
    injectPopoutChatButton();
    if (pipWindowRef && !pipWindowRef.closed) {
      const mainFeed = document.getElementById('wtLiveChatFeed');
      const pipFeed = pipWindowRef.document.getElementById('pipChatFeed');
      if (mainFeed && pipFeed && pipFeed.innerHTML !== mainFeed.innerHTML) {
        pipFeed.innerHTML = mainFeed.innerHTML;
        pipFeed.scrollTop = pipFeed.scrollHeight;
      }
    }
  }, 600);
})();
(function () {
  function setupMobileInfoDrawer() {
    const isMobile = window.innerWidth <= 920;
    const infoPanel = document.querySelector('.info-panel');
    const searchBtn = document.querySelector('button[onclick="openSearchGalleryModal()"]');
    if (!infoPanel || !searchBtn) return;

    let toggleBtn = document.getElementById('mobileInfoDrawerBtn');
    if (!toggleBtn) {
      toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.id = 'mobileInfoDrawerBtn';
      toggleBtn.className = 'call-icon-btn';
      toggleBtn.title = 'Conversation Tools & Info';
      toggleBtn.style.cssText = 'font-size:17px; font-weight:800;';
      toggleBtn.textContent = 'ℹ️';
      toggleBtn.onclick = () => {
        const isOpen = infoPanel.classList.contains('mobile-open');
        if (isOpen) {
          infoPanel.classList.remove('mobile-open');
          infoPanel.style.display = 'none';
        } else {
          infoPanel.classList.add('mobile-open');
          infoPanel.style.cssText = 'display:flex !important; position:fixed; inset:0; z-index:9450; width:100vw; max-width:100vw; height:100vh; overflow-y:auto; background:var(--bg-panel); padding:18px 16px 40px; flex-direction:column;';
        }
      };
      searchBtn.parentElement.appendChild(toggleBtn);
    }

    if (!document.getElementById('mobileCloseInfoBtn')) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.id = 'mobileCloseInfoBtn';
      closeBtn.textContent = '✕ Close Tools';
      closeBtn.style.cssText = 'display:none; align-self:flex-end; background:#ef4444; color:#fff; border:none; padding:7px 14px; border-radius:10px; font-size:12.5px; font-weight:800; cursor:pointer; margin-bottom:10px;';
      closeBtn.onclick = () => {
        infoPanel.classList.remove('mobile-open');
        infoPanel.style.display = 'none';
      };
      infoPanel.insertBefore(closeBtn, infoPanel.firstChild);
    }

    const closeBtn = document.getElementById('mobileCloseInfoBtn');
    if (isMobile) {
      toggleBtn.style.display = 'inline-flex';
      if (closeBtn) closeBtn.style.display = 'inline-block';
      if (!infoPanel.classList.contains('mobile-open')) {
        infoPanel.style.display = 'none';
      }
    } else {
      toggleBtn.style.display = 'none';
      if (closeBtn) closeBtn.style.display = 'none';
      infoPanel.classList.remove('mobile-open');
      infoPanel.style.cssText = '';
    }
  }

  window.addEventListener('resize', setupMobileInfoDrawer);
  window.addEventListener('DOMContentLoaded', () => setTimeout(setupMobileInfoDrawer, 700));
  setTimeout(setupMobileInfoDrawer, 900);
  setInterval(setupMobileInfoDrawer, 2000);
})();
(function () {
  function applyPhoneWatchPartyLayout() {
    const oldSt = document.getElementById('wtMobileResponsiveCss');
    if (oldSt) oldSt.remove();

    const st = document.createElement('style');
    st.id = 'wtMobileResponsiveCss';
    st.textContent = `
      @media (max-width: 859px) {
        #tiktokWatchRoomOverlay {
          display: flex;
          flex-direction: column !important;
          overflow: hidden !important;
        }
        /* 1. Compact Top Title + Leave Row */
        #tiktokWatchRoomOverlay > div:nth-child(1) {
          order: 1 !important;
          padding: 6px 10px !important;
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
        }
        /* Move playback buttons out of top bar into bottom-of-video strip */
        #tiktokWatchRoomOverlay > div:nth-child(1) > div:nth-child(2) {
          display: flex !important;
          gap: 4px !important;
        }
        #tiktokWatchRoomOverlay > div:nth-child(1) > div:nth-child(2) button:not(:last-child) {
          display: none !important;
        }
        /* 2. Compact URL Bar right above video */
        #tiktokWatchRoomOverlay > div:nth-child(2) {
          order: 2 !important;
          padding: 5px 10px !important;
          display: flex !important;
          gap: 5px !important;
          align-items: center !important;
        }
        #wtUniversalUrlInput {
          flex: 1 !important;
          padding: 6px 10px !important;
          font-size: 12px !important;
        }
        #tiktokWatchRoomOverlay > div:nth-child(2) > button,
        #tiktokWatchRoomOverlay > div:nth-child(2) > label {
          padding: 6px 9px !important;
          font-size: 11px !important;
          white-space: nowrap !important;
        }
        #wtPopoutChatBtn {
          display: none !important;
        }
        /* 3. Split Body: Landscape Video -> Landscape Controls Bar -> Landscape Live Chat */
        #wtRoomSplitBody {
          order: 3 !important;
          flex: 1 !important;
          display: flex !important;
          flex-direction: column !important;
          overflow: hidden !important;
        }
        #wtVideoPane {
          order: 1 !important;
          width: 100% !important;
          height: auto !important;
          aspect-ratio: 16 / 9 !important;
          min-height: 195px !important;
          max-height: 40vh !important;
          flex-shrink: 0 !important;
        }
        #wtPhoneControlStrip {
          order: 2 !important;
          display: grid !important;
          grid-template-columns: repeat(4, 1fr) !important;
          gap: 5px !important;
          padding: 6px 10px !important;
          background: #0f172a !important;
          border-top: 1px solid rgba(255,255,255,0.12) !important;
          border-bottom: 1px solid rgba(255,255,255,0.12) !important;
          flex-shrink: 0 !important;
        }
        #wtPhoneControlStrip button {
          padding: 7px 4px !important;
          border-radius: 8px !important;
          border: none !important;
          font-size: 11.5px !important;
          font-weight: 800 !important;
          cursor: pointer !important;
          text-align: center !important;
        }
        /* 4. Landscape Live Chat at Bottom */
        #wtLiveChatPane {
          order: 3 !important;
          flex: 1 1 auto !important;
          min-height: 0 !important;
          display: flex !important;
          flex-direction: column !important;
        }
        #wtLiveChatPane > div:first-child {
          padding: 4px 10px !important;
          font-size: 10.5px !important;
        }
        #wtLiveChatFeed {
          flex: 1 !important;
          padding: 6px 10px !important;
          gap: 4px !important;
          font-size: 12px !important;
        }
        #wtLiveChatPane > div:last-child {
          padding: 6px 8px !important;
          gap: 5px !important;
        }
        #wtLiveCommentInput {
          padding: 7px 11px !important;
          font-size: 12px !important;
        }
      }
      @media (min-width: 860px) {
        #wtPhoneControlStrip {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(st);

    const splitBody = document.getElementById('wtRoomSplitBody');
    if (splitBody && !document.getElementById('wtPhoneControlStrip')) {
      const strip = document.createElement('div');
      strip.id = 'wtPhoneControlStrip';
      strip.innerHTML = `
        <button type="button" onclick="wtControlSeek(-10)" style="background:rgba(255,255,255,0.15); color:#fff;">↺ -10s</button>
        <button type="button" onclick="wtControlPlayPause('play')" style="background:#22c55e; color:#000;">▶ Play</button>
        <button type="button" onclick="wtControlPlayPause('pause')" style="background:#f59e0b; color:#000;">⏸ Pause</button>
        <button type="button" onclick="wtControlSeek(10)" style="background:rgba(255,255,255,0.15); color:#fff;">+10s ↻</button>
      `;
      splitBody.appendChild(strip);
    }
  }

  setInterval(applyPhoneWatchPartyLayout, 1200);
})();
(function () {
  function compactMobileWatchUrlBar() {
    const isMob = window.innerWidth <= 859;
    const loadBtn = document.querySelector('button[onclick="loadUniversalWatchUrl()"]');
    const localLbl = document.querySelector('#tiktokWatchRoomOverlay label');
    const shareBtn = document.getElementById('wtShareScreenBtn');
    if (loadBtn) {
      loadBtn.innerHTML = isMob ? '▶' : '▶ Load';
      loadBtn.title = 'Load Video Link';
      if (isMob) loadBtn.style.padding = '7px 12px';
    }
    if (localLbl) {
      const inp = localLbl.querySelector('input');
      localLbl.innerHTML = isMob ? '📁' : '📁 Local Video';
      if (inp) localLbl.appendChild(inp);
      localLbl.title = 'Choose Local Video';
      if (isMob) localLbl.style.padding = '7px 11px';
    }
    if (shareBtn && !shareBtn.textContent.includes('Stop')) {
      shareBtn.textContent = isMob ? '🖥️ Share' : '🖥️ Share Screen / Movie';
      if (isMob) shareBtn.style.padding = '7px 10px';
    }
  }
  window.addEventListener('resize', compactMobileWatchUrlBar);
  setInterval(compactMobileWatchUrlBar, 1000);
})();
(function () {
  if (!document.getElementById('uiCleanV55Styles')) {
    const st = document.createElement('style');
    st.id = 'uiCleanV55Styles';
    st.textContent = `
      /* 1. Single-line header name & status so it NEVER overlaps header icons */
      .chat-header-info {
        min-width: 0 !important;
        flex: 1 1 auto !important;
        overflow: hidden !important;
      }
      #headerName {
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        display: block !important;
        font-size: 15.5px !important;
      }
      #headerStatus {
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        display: block !important;
        font-size: 11.5px !important;
        opacity: 0.85 !important;
        max-width: 100% !important;
      }

      /* 2. Cleaner mobile header with only Call, Video, and Info/Tools */
      @media (max-width: 920px) {
        .chat-header {
          padding: 8px 10px !important;
          gap: 8px !important;
        }
        #privacyBlurHeaderBtn,
        button[onclick="openSearchGalleryModal()"],
        button[onclick="openChatSettingsModal()"] {
          display: none !important;
        }
      }

      /* 3. Slimmer AI Smart Replies bar */
      #aiSmartRepliesBar {
        padding: 5px 10px !important;
        gap: 6px !important;
        scrollbar-width: none !important;
      }
      #aiSmartRepliesBar::-webkit-scrollbar {
        display: none !important;
      }
      #aiSmartRepliesBar button {
        padding: 5px 10px !important;
        font-size: 11.5px !important;
        border-radius: 14px !important;
      }

      /* 4. Subtle dark contrast over animated wallpapers & aligned input bar */
      #messagesArea {
        background-color: rgba(10, 15, 28, 0.34) !important;
        background-blend-mode: darken !important;
      }
      .msg-time {
        text-shadow: 0 1px 3px rgba(0,0,0,0.85) !important;
        font-weight: 600 !important;
      }
      .chat-input-area {
        padding: 7px 10px !important;
        gap: 6px !important;
        align-items: center !important;
      }
      #messageInput {
        height: 38px !important;
        padding: 0 14px !important;
        font-size: 13.5px !important;
      }
      .send-btn {
        height: 38px !important;
        padding: 0 16px !important;
        font-size: 13.5px !important;
      }
    `;
    document.head.appendChild(st);
  }

  function addMovedHeaderToolsToInfoDrawer() {
    const box = document.getElementById('convoToolsSettingsBox');
    if (box && !document.getElementById('convoPrivacyBlurBtn')) {
      box.insertAdjacentHTML('afterbegin', `
        <button type="button" id="convoSearchChatBtn" onclick="document.getElementById('mobileCloseInfoBtn')?.click(); openSearchGalleryModal();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">🔍</span><span>Search Messages & Media</span>
        </button>
        <button type="button" id="convoSettingsGearBtn" onclick="document.getElementById('mobileCloseInfoBtn')?.click(); openChatSettingsModal();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">⚙️</span><span>Chat Theme, Wallpaper & Settings</span>
        </button>
        <button type="button" id="convoPrivacyBlurBtn" onclick="document.body.classList.toggle('privacy-blur-active');" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">🕶️</span><span>Toggle Privacy Screen Blur</span>
        </button>
      `);
    }
  }

  setInterval(addMovedHeaderToolsToInfoDrawer, 1500);
})();
(function () {
  const st = document.createElement('style');
  st.textContent = `
    @media (max-width: 920px) {
      .chat-header {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        padding-right: 10px !important;
      }
      .chat-header-left, .chat-user-info, .header-user-meta {
        min-width: 0 !important;
        flex: 1 1 auto !important;
        max-width: calc(100vw - 175px) !important;
        overflow: hidden !important;
      }
      #headerStatus, .chat-header small, .chat-header .status-text {
        display: block !important;
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        max-width: 100% !important;
      }
      .chat-header-actions, .header-actions {
        position: static !important;
        flex-shrink: 0 !important;
        display: flex !important;
        align-items: center !important;
        gap: 6px !important;
      }
      .chat-header button[title*="Settings"],
      .chat-header button[onclick*="Settings"] {
        display: none !important;
      }
    }
  `;
  document.head.appendChild(st);
})();
(function () {
  const origRender57 = window.renderMessages;
  if (typeof origRender57 === 'function') {
    window.renderMessages = function (messages) {
      origRender57.apply(this, arguments);
      const pollOv = document.getElementById('centerPollFloatOverlay');
      if (pollOv) pollOv.style.display = 'none';
      const billOv = document.getElementById('centerBillFloatOverlay');
      if (billOv) billOv.style.display = 'none';
    };
  }
})();
(function () {
  function syncMyStatusToChatsHeader() {
    const titleEl = document.querySelector('.sidebar-header h2, .sidebar-header h1, .chats-header h2');
    if (titleEl && typeof currentUser !== 'undefined' && currentUser) {
      const myStatus = (currentUser.customStatus || '').trim();
      titleEl.textContent = myStatus ? myStatus : (currentUser.name || 'Online');
      titleEl.style.cssText = 'font-size:13.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:170px; margin:0;';
    }
    // Fix chat header overlap by reserving space on the right for buttons
    const hdr = document.querySelector('.chat-header');
    if (hdr && window.innerWidth <= 920) {
      const children = Array.from(hdr.children);
      if (children.length >= 2) {
        const textWrap = children[children.length - 2];
        if (textWrap && textWrap.tagName !== 'BUTTON') {
          textWrap.style.cssText = 'min-width:0; flex:1; max-width:calc(100vw - 210px); overflow:hidden;';
        }
      }
    }
  }
  setInterval(syncMyStatusToChatsHeader, 800);
})();
(function () {
  const hideInfoCss = document.createElement('style');
  hideInfoCss.textContent = '#mobileInfoDrawerBtn, #mobileCloseInfoBtn { display: none !important; visibility: hidden !important; pointer-events: none !important; }';
  document.head.appendChild(hideInfoCss);

  function mountToolsInSettingsModal() {
    const infoBtn = document.getElementById('mobileInfoDrawerBtn');
    if (infoBtn) infoBtn.remove();

    const modal = document.getElementById('chatSettingsModal')
               || document.getElementById('chatSettingsOverlay')
               || Array.from(document.querySelectorAll('.login-overlay')).find((el) => (el.textContent || '').includes('Chat Settings') || (el.textContent || '').includes('Wallpaper'));

    if (!modal) return;
    const card = modal.querySelector('.login-card') || modal.firstElementChild;
    if (!card || document.getElementById('cleanSettingsConvoTools')) return;

    const muteLabel = (function () {
      try {
        const r = typeof getRoomId === 'function' && activeChat ? getRoomId(activeChat.id) : '';
        const m = JSON.parse(localStorage.getItem('mutedChatRooms') || '[]');
        return m.includes(r) ? 'Unmute Chat Notifications (Muted)' : 'Mute Chat Notifications';
      } catch (e) { return 'Mute Chat Notifications'; }
    })();

    const closeModalJs = `document.getElementById('${modal.id}').style.display='none';`;

    const sec = document.createElement('div');
    sec.id = 'cleanSettingsConvoTools';
    sec.style.cssText = 'width:100%; display:flex; flex-direction:column; gap:8px; margin-top:12px; padding-top:12px; border-top:1px solid rgba(128,128,128,0.28); text-align:left;';
    sec.innerHTML = `
      <strong style="font-size:11.5px; color:var(--text-sub); letter-spacing:0.5px;">CONVERSATION TOOLS</strong>
      <button type="button" onclick="${closeModalJs} openSearchGalleryModal();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">🔍</span><span>Search Messages & Media</span>
      </button>
      <button type="button" onclick="${closeModalJs} document.body.classList.toggle('privacy-blur-active');" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">🕶️</span><span>Toggle Privacy Screen Blur</span>
      </button>
      <button type="button" onclick="${closeModalJs} openWatchTogetherModal();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">🎬</span><span>Watch Party Room & Live Chat</span>
      </button>
      <button type="button" onclick="${closeModalJs} openSplitBillModal();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">💸</span><span>Split Bill & Expense Tracker</span>
      </button>
      <button type="button" onclick="${closeModalJs} openCreatePollModal();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">📊</span><span>Create Live Chat Poll</span>
      </button>
      <button type="button" onclick="${closeModalJs} document.getElementById('miniGamesOverlay').style.display='flex';" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">🎮</span><span>Mini Chat Games (TTT / RPS)</span>
      </button>
      <button type="button" onclick="${closeModalJs} openAiImageGenModal();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">🎨</span><span>AI Image & Sticker Generator</span>
      </button>
      <button type="button" onclick="${closeModalJs} openScheduleMessageModal();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">⏰</span><span>Schedule Message (Send Later)</span>
      </button>
      <button type="button" onclick="${closeModalJs} openAiCatchupModal();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">📝</span><span>AI Chat Summary & Catch-Up</span>
      </button>
      <button type="button" onclick="${closeModalJs} toggleChatPinLock();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">🔒</span><span>Secret Chat 4-Digit PIN Lock</span>
      </button>
      <button type="button" onclick="${closeModalJs} editConvoNickname();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">🏷️</span><span>Custom Chat Nickname</span>
      </button>
      <button type="button" onclick="${closeModalJs} toggleMuteActiveRoom();" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
        <span style="font-size:18px;">🔕</span><span>${muteLabel}</span>
      </button>
    `;
    card.appendChild(sec);
  }

  const origOpenSet = window.openChatSettingsModal;
  if (typeof origOpenSet === 'function') {
    window.openChatSettingsModal = function () {
      const res = origOpenSet.apply(this, arguments);
      setTimeout(mountToolsInSettingsModal, 40);
      return res;
    };
  }

  setInterval(mountToolsInSettingsModal, 500);
})();