(function () {
  if (!document.getElementById('featuresV34Styles')) {
    const st = document.createElement('style');
    st.id = 'featuresV34Styles';
    st.textContent = `
      body.privacy-blur-active #messagesArea .msg-bubble,
      body.privacy-blur-active .chat-meta p {
        filter: blur(7px);
        transition: filter 0.2s ease;
      }
      body.privacy-blur-active #messagesArea .msg-bubble:hover,
      body.privacy-blur-active .chat-meta:hover p {
        filter: none;
      }
      .stories-strip {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        overflow-x: auto;
        border-bottom: 1px solid var(--border);
        background: var(--bg-panel);
      }
      .story-pill {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        cursor: pointer;
        flex-shrink: 0;
        width: 58px;
      }
      .story-ring {
        width: 48px;
        height: 48px;
        border-radius: 50%;
        padding: 2px;
        background: linear-gradient(135deg, #0084ff, #e91e63, #ff9800);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .story-ring-inner {
        width: 100%;
        height: 100%;
        border-radius: 50%;
        background: var(--bg-panel);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        font-weight: 700;
        color: #fff;
      }
      .ttt-grid {
        display: grid;
        grid-template-columns: repeat(3, 62px);
        gap: 6px;
        margin-top: 8px;
      }
      .ttt-cell {
        width: 62px;
        height: 62px;
        border-radius: 12px;
        border: 1px solid rgba(255,255,255,0.28);
        background: rgba(0,0,0,0.28);
        color: #fff;
        font-size: 26px;
        font-weight: 800;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
    `;
    document.head.appendChild(st);
  }

  let cachedStories = [];
  let activeViewedStory = null;
  let unlockedPinRooms = new Set();
  let pendingUnlockRoom = '';

  function ensureV34Modals() {
    if (document.getElementById('v34ModalsRoot')) return;
    const root = document.createElement('div');
    root.id = 'v34ModalsRoot';
    root.innerHTML = `
      <div class="login-overlay" id="aiCatchupOverlay" style="display:none; z-index:9760;" onclick="this.style.display='none'">
        <div class="login-card" style="max-width:430px; width:92%;" onclick="event.stopPropagation()">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(128,128,128,0.2); padding-bottom:10px;">
            <h3 style="font-size:17px;">✨ AI Chat Summary & Catch-Up</h3>
            <button type="button" class="dots-btn" onclick="document.getElementById('aiCatchupOverlay').style.display='none'">✕</button>
          </div>
          <div id="aiCatchupBody" style="font-size:13.5px; line-height:1.55; white-space:pre-line; background:var(--bg-input); padding:14px; border-radius:12px; margin-top:8px; max-height:320px; overflow-y:auto;">Loading summary...</div>
        </div>
      </div>

      <div class="login-overlay" id="createStoryOverlay" style="display:none; z-index:9765;" onclick="this.style.display='none'">
        <div class="login-card" style="max-width:400px; width:92%;" onclick="event.stopPropagation()">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(128,128,128,0.2); padding-bottom:10px;">
            <h3 style="font-size:17px;">📸 Add to 24-Hour My Day</h3>
            <button type="button" class="dots-btn" onclick="document.getElementById('createStoryOverlay').style.display='none'">✕</button>
          </div>
          <input type="text" id="storyCaptionInput" placeholder="Ano ang kwento mo ngayon? (Optional caption)">
          <input type="file" id="storyPhotoFileInput" accept="image/*" style="font-size:12px;">
          <button type="button" onclick="submitNewStory()" style="background:#0084ff; color:#fff; border:none; padding:11px; border-radius:10px; font-weight:700; cursor:pointer; width:100%;">🚀 Post Story (24h)</button>
        </div>
      </div>

      <div class="login-overlay" id="viewStoryOverlay" style="display:none; z-index:9770;" onclick="this.style.display='none'">
        <div class="login-card" style="max-width:400px; width:92%; background:#111827; color:#fff;" onclick="event.stopPropagation()">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong id="storyViewerAuthor" style="font-size:14px;">User</strong>
            <button type="button" class="dots-btn" style="color:#fff;" onclick="document.getElementById('viewStoryOverlay').style.display='none'">✕</button>
          </div>
          <div id="storyViewerContent" style="min-height:240px; border-radius:16px; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:18px; text-align:center; margin:8px 0; overflow:hidden;"></div>
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; color:#9ca3af;">
            <span id="storyViewersCount">👁️ 0 views</span>
            <div style="display:flex; gap:8px;">
              <button type="button" onclick="reactToActiveStory('❤️')" style="background:none; border:none; font-size:20px; cursor:pointer;">❤️</button>
              <button type="button" onclick="reactToActiveStory('🔥')" style="background:none; border:none; font-size:20px; cursor:pointer;">🔥</button>
              <button type="button" onclick="reactToActiveStory('😆')" style="background:none; border:none; font-size:20px; cursor:pointer;">😆</button>
            </div>
          </div>
          <div id="storyViewersNames" style="font-size:11.5px; color:#d1d5db; margin-top:4px;"></div>
        </div>
      </div>

      <div class="login-overlay" id="miniGamesOverlay" style="display:none; z-index:9775;" onclick="this.style.display='none'">
        <div class="login-card" style="max-width:360px; width:90%;" onclick="event.stopPropagation()">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(128,128,128,0.2); padding-bottom:10px;">
            <h3 style="font-size:17px;">🎮 Start Mini Chat Game</h3>
            <button type="button" class="dots-btn" onclick="document.getElementById('miniGamesOverlay').style.display='none'">✕</button>
          </div>
          <button type="button" onclick="launchChatGame('ttt')" style="background:#0084ff; color:#fff; border:none; padding:12px; border-radius:12px; font-weight:700; cursor:pointer; width:100%; margin-top:6px;">❌⭕ Tic-Tac-Toe (2 Players)</button>
          <button type="button" onclick="launchChatGame('rps')" style="background:#8e24aa; color:#fff; border:none; padding:12px; border-radius:12px; font-weight:700; cursor:pointer; width:100%;">✊✋✌️ Rock-Paper-Scissors</button>
        </div>
      </div>

      <div class="login-overlay" id="scheduleMsgOverlay" style="display:none; z-index:9780;" onclick="this.style.display='none'">
        <div class="login-card" style="max-width:400px; width:92%; max-height:85vh; overflow-y:auto;" onclick="event.stopPropagation()">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(128,128,128,0.2); padding-bottom:10px;">
            <h3 style="font-size:17px;">⏰ Schedule Message (Send Later)</h3>
            <button type="button" class="dots-btn" onclick="document.getElementById('scheduleMsgOverlay').style.display='none'">✕</button>
          </div>
          <input type="text" id="schedTextInput" placeholder="Message na ipapadala mamaya...">
          <input type="datetime-local" id="schedDateTimeInput">
          <button type="button" onclick="submitScheduledMessage()" style="background:#00a884; color:#fff; border:none; padding:10px; border-radius:10px; font-weight:700; cursor:pointer; width:100%;">⏰ Schedule Send</button>
          <div style="margin-top:10px; border-top:1px solid rgba(128,128,128,0.2); padding-top:8px;">
            <strong style="font-size:12px; color:var(--text-sub);">PENDING SCHEDULED MESSAGES:</strong>
            <div id="pendingScheduledList" style="display:flex; flex-direction:column; gap:6px; margin-top:6px;"></div>
          </div>
        </div>
      </div>

      <div class="login-overlay" id="pinLockOverlay" style="display:none; z-index:9850;">
        <div class="login-card" style="max-width:340px; width:88%; text-align:center;">
          <h3 id="pinLockModalTitle" style="font-size:17px;">🔒 Locked Private Chat</h3>
          <p id="pinLockModalDesc" style="font-size:12.5px; color:var(--text-sub);">Ilagay ang 4-digit PIN para buksan ang chat na ito.</p>
          <input type="password" id="chatPinInput" maxlength="4" inputmode="numeric" placeholder="••••" style="text-align:center; font-size:22px; letter-spacing:8px; font-weight:800;">
          <div style="display:flex; gap:8px;">
            <button type="button" onclick="cancelPinUnlock()" style="flex:1; background:var(--bg-input); color:var(--text-main); border:none; padding:10px; border-radius:10px; font-weight:700; cursor:pointer;">Cancel</button>
            <button type="button" onclick="confirmPinUnlock()" style="flex:1; background:#0084ff; color:#fff; border:none; padding:10px; border-radius:10px; font-weight:700; cursor:pointer;">Unlock</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(root);
  }

  function injectToolbarButtons() {
    ensureV34Modals();

    const searchBtn = document.querySelector('button[onclick="openSearchGalleryModal()"]');
    if (searchBtn && !document.getElementById('aiCatchupHeaderBtn')) {
      const wrap = searchBtn.parentElement;

      const catchBtn = document.createElement('button');
      catchBtn.type = 'button';
      catchBtn.id = 'aiCatchupHeaderBtn';
      catchBtn.className = 'call-icon-btn';
      catchBtn.title = 'AI Chat Summary & Catch-Up';
      catchBtn.style.fontSize = '16px';
      catchBtn.textContent = '📝';
      catchBtn.onclick = openAiCatchupModal;

      const blurBtn = document.createElement('button');
      blurBtn.type = 'button';
      blurBtn.id = 'privacyBlurHeaderBtn';
      blurBtn.className = 'call-icon-btn';
      blurBtn.title = 'Toggle Privacy Screen Blur';
      blurBtn.style.fontSize = '16px';
      blurBtn.textContent = '🕶️';
      blurBtn.onclick = () => {
        document.body.classList.toggle('privacy-blur-active');
        blurBtn.style.opacity = document.body.classList.contains('privacy-blur-active') ? '1' : '0.75';
      };

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.id = 'chatPinHeaderBtn';
      pinBtn.className = 'call-icon-btn';
      pinBtn.title = 'Set / Remove 4-Digit Chat PIN Lock';
      pinBtn.style.fontSize = '16px';
      pinBtn.textContent = '🔒';
      pinBtn.onclick = toggleChatPinLock;

      wrap.insertBefore(catchBtn, searchBtn);
      wrap.insertBefore(blurBtn, searchBtn);
      wrap.insertBefore(pinBtn, searchBtn);
    }

    const pollBtn = document.querySelector('button[onclick="openCreatePollModal()"]');
    if (pollBtn && !document.getElementById('miniGamesInputBtn')) {
      const form = pollBtn.parentElement;

      const gameBtn = document.createElement('button');
      gameBtn.type = 'button';
      gameBtn.id = 'miniGamesInputBtn';
      gameBtn.className = 'call-icon-btn';
      gameBtn.title = 'Mini Chat Games';
      gameBtn.style.cssText = 'font-size:17px; padding:5px 6px;';
      gameBtn.textContent = '🎮';
      gameBtn.onclick = () => {
        ensureV34Modals();
        document.getElementById('miniGamesOverlay').style.display = 'flex';
      };

      const schedBtn = document.createElement('button');
      schedBtn.type = 'button';
      schedBtn.id = 'scheduleMsgInputBtn';
      schedBtn.className = 'call-icon-btn';
      schedBtn.title = 'Schedule Message (Send Later)';
      schedBtn.style.cssText = 'font-size:17px; padding:5px 6px;';
      schedBtn.textContent = '⏰';
      schedBtn.onclick = openScheduleMessageModal;

      form.insertBefore(gameBtn, pollBtn);
      form.insertBefore(schedBtn, pollBtn);
    }

    const chatList = document.querySelector('.chat-list');
    if (chatList && !document.getElementById('storiesStripBar')) {
      const strip = document.createElement('div');
      strip.id = 'storiesStripBar';
      strip.className = 'stories-strip';
      chatList.parentElement.insertBefore(strip, chatList);
      loadStoriesStrip();
    }
  }

  window.openAiCatchupModal = async function () {
    ensureV34Modals();
    const ov = document.getElementById('aiCatchupOverlay');
    const body = document.getElementById('aiCatchupBody');
    body.textContent = '✨ Binabasa at binubuod ng AI ang conversation...';
    ov.style.display = 'flex';

    try {
      const room = getRoomId(activeChat.id);
      const res = await fetch('/api/ai-catchup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room, userName: currentUser?.name || 'User' })
      });
      const data = await res.json();
      body.textContent = data.summary || 'Walang summary available.';
    } catch (e) {
      body.textContent = 'Hindi ma-load ang AI summary ngayon.';
    }
  };

  window.loadStoriesStrip = async function () {
    const strip = document.getElementById('storiesStripBar');
    if (!strip) return;
    try {
      const res = await fetch('/api/stories');
      cachedStories = await res.json();
    } catch (e) {
      cachedStories = [];
    }

    strip.innerHTML = `
      <div class="story-pill" onclick="document.getElementById('createStoryOverlay').style.display='flex'">
        <div class="story-ring" style="background:#0084ff;">
          <div class="story-ring-inner" style="background:#0084ff; font-size:22px;">+</div>
        </div>
        <span style="font-size:11px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:56px;">My Day</span>
      </div>
    `;

    cachedStories.forEach((st) => {
      const pill = document.createElement('div');
      pill.className = 'story-pill';
      pill.onclick = () => openStoryViewer(st);
      const inner = st.image
        ? `<img src="${st.image}" style="width:100%; height:100%; object-fit:cover;">`
        : `<div style="width:100%; height:100%; background:${st.userColor || '#8e24aa'}; display:flex; align-items:center; justify-content:center;">${(st.userName || '?').charAt(0).toUpperCase()}</div>`;
      pill.innerHTML = `
        <div class="story-ring"><div class="story-ring-inner">${inner}</div></div>
        <span style="font-size:11px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:56px;">${(st.userName || 'User').replace(/</g, '&lt;')}</span>
      `;
      strip.appendChild(pill);
    });
  };

  window.submitNewStory = async function () {
    const text = (document.getElementById('storyCaptionInput')?.value || '').trim();
    const file = document.getElementById('storyPhotoFileInput')?.files?.[0];
    if (!text && !file) {
      alert('Maglagay ng caption o pumili ng photo para sa My Day.');
      return;
    }

    const postStoryPayload = async (imageDataUrl) => {
      await fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: String(currentUser._id),
          userName: currentUser.name,
          userAvatar: currentUser.avatar || '',
          userColor: currentUser.color || '#0084ff',
          text,
          image: imageDataUrl || ''
        })
      });
      document.getElementById('storyCaptionInput').value = '';
      document.getElementById('storyPhotoFileInput').value = '';
      document.getElementById('createStoryOverlay').style.display = 'none';
      loadStoriesStrip();
    };

    if (!file) {
      await postStoryPayload('');
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const max = 900;
        let w = img.width, h = img.height;
        if (w > max || h > max) {
          if (w > h) { h = Math.round((h * max) / w); w = max; }
          else { w = Math.round((w * max) / h); h = max; }
        }
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        await postStoryPayload(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  window.openStoryViewer = async function (st) {
    activeViewedStory = st;
    document.getElementById('storyViewerAuthor').textContent = `📸 ${st.userName}'s Story`;
    const box = document.getElementById('storyViewerContent');
    box.style.background = st.bgGradient || 'linear-gradient(135deg, #1e293b, #0f172a)';
    box.innerHTML = (st.image ? `<img src="${st.image}" style="max-width:100%; max-height:260px; border-radius:12px; margin-bottom:8px;">` : '') +
      (st.text ? `<div style="font-size:17px; font-weight:700;">${st.text.replace(/</g, '&lt;')}</div>` : '');

    document.getElementById('viewStoryOverlay').style.display = 'flex';
    try {
      const res = await fetch(`/api/stories/${st._id}/view`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: String(currentUser._id), userName: currentUser.name })
      });
      const updated = await res.json();
      const viewers = updated.viewers || [];
      const reacts = (updated.reactions || []).map((r) => `${r.userName} ${r.emoji}`).join(', ');
      document.getElementById('storyViewersCount').textContent = `👁️ ${viewers.length} view${viewers.length === 1 ? '' : 's'}`;
      document.getElementById('storyViewersNames').textContent =
        (viewers.length ? 'Seen by: ' + viewers.map((v) => v.userName).join(', ') : '') +
        (reacts ? ' • Reactions: ' + reacts : '');
    } catch (e) {}
  };

  window.reactToActiveStory = async function (emoji) {
    if (!activeViewedStory) return;
    await fetch(`/api/stories/${activeViewedStory._id}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: String(currentUser._id), userName: currentUser.name, emoji })
    });
    if(typeof window.show3DLuxuryStoryEmoji==='function') window.show3DLuxuryStoryEmoji(emoji);
  };

  socket.on('stories-updated', () => loadStoriesStrip());

  window.launchChatGame = async function (gameType) {
    document.getElementById('miniGamesOverlay').style.display = 'none';
    const gRes = await fetch('/api/games/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId: String(currentUser._id),
        senderName: currentUser.name,
        senderAvatar: currentUser.avatar || '',
        senderColor: currentUser.color || '#0084ff',
        receiverId: String(activeChat.id),
        gameType
      })
    }); if (!gRes.ok) { const ge = await gRes.json().catch(()=>({})); alert(ge.error || 'Game error'); }
  };

  window.sendGameMove = async function (e, msgId, payload) {
    if (e) e.stopPropagation();
    try {
      const res = await fetch('/api/games/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: msgId,
          userId: String(currentUser._id),
          userName: currentUser.name,
          ...payload
        })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Invalid move');
        return;
      }
      renderGameCardInsideBubble(msgId, data);
    } catch (err) {}
  };

  function buildGameHtml(msgId, g) {
    if (!g) return '';
    if (g.type === 'ttt') {
      const statusText = g.winner
        ? (g.winner === 'draw' ? '🤝 Draw Game!' : `🏆 Winner: ${g.winner}!`)
        : `Turn: ${g.turn} (${g.turn === 'X' ? g.xPlayer?.name : (g.oPlayer?.name || 'Anyone')})`;
      const cells = (g.board || []).map((val, i) =>
        `<button type="button" class="ttt-cell" onclick="sendGameMove(event, '${msgId}', { cellIndex: ${i} })">${val === 'X' ? '❌' : (val === 'O' ? '⭕' : '')}</button>`
      ).join('');
      return `
        <div id="game-box-${msgId}" onclick="event.stopPropagation()">
          <div style="font-size:12px; font-weight:800; opacity:0.9;">❌⭕ TIC-TAC-TOE</div>
          <div style="font-size:13px; font-weight:700; margin-top:2px;">${statusText}</div>
          <div class="ttt-grid">${cells}</div>
        </div>
      `;
    }

    const icons = { rock: '✊', paper: '✋', scissors: '✌️' };
    const p1Done = Boolean(g.p1?.choice);
    const p2Done = Boolean(g.p2?.choice);
    const bothDone = p1Done && p2Done;
    const statusLine = bothDone
      ? `${g.p1.name}: ${icons[g.p1.choice]} vs ${g.p2.name}: ${icons[g.p2.choice]} → ${g.winner === 'draw' ? '🤝 Draw!' : '🏆 ' + g.winner + ' Wins!'}`
      : `P1 (${g.p1?.name}): ${p1Done ? '✅ Ready' : '⏳ Choosing'} • P2 (${g.p2?.name || 'Open'}): ${p2Done ? '✅ Ready' : '⏳ Choosing'}`;

    const btns = bothDone ? '' : `
      <div style="display:flex; gap:8px; margin-top:8px;">
        <button type="button" onclick="sendGameMove(event, '${msgId}', { choice: 'rock' })" style="flex:1; padding:9px; border-radius:10px; border:1px solid rgba(255,255,255,0.3); background:rgba(0,0,0,0.28); color:#fff; font-size:20px; cursor:pointer;">✊</button>
        <button type="button" onclick="sendGameMove(event, '${msgId}', { choice: 'paper' })" style="flex:1; padding:9px; border-radius:10px; border:1px solid rgba(255,255,255,0.3); background:rgba(0,0,0,0.28); color:#fff; font-size:20px; cursor:pointer;">✋</button>
        <button type="button" onclick="sendGameMove(event, '${msgId}', { choice: 'scissors' })" style="flex:1; padding:9px; border-radius:10px; border:1px solid rgba(255,255,255,0.3); background:rgba(0,0,0,0.28); color:#fff; font-size:20px; cursor:pointer;">✌️</button>
      </div>
    `;

    return `
      <div id="game-box-${msgId}" onclick="event.stopPropagation()" style="min-width:225px;">
        <div style="font-size:12px; font-weight:800; opacity:0.9;">✊✋✌️ ROCK-PAPER-SCISSORS</div>
        <div style="font-size:12.5px; font-weight:700; margin-top:4px;">${statusLine}</div>
        ${btns}
      </div>
    `;
  }

  function renderGameCardInsideBubble(msgId, gameData) {
    if (typeof messageDataStore !== 'undefined' && messageDataStore[msgId]) {
      messageDataStore[msgId].gameData = gameData;
    }
    const existing = document.getElementById('game-box-' + msgId);
    if (existing) {
      existing.outerHTML = buildGameHtml(msgId, gameData);
      return;
    }
    const bubble = document.getElementById('bubble-text-' + msgId);
    if (bubble && gameData) {
      bubble.innerHTML = buildGameHtml(msgId, gameData);
    }
  }

  socket.on('game-updated', ({ messageId, gameData }) => {
    if (messageId && gameData) renderGameCardInsideBubble(messageId, gameData);
  });

  window.openScheduleMessageModal = async function () {
    ensureV34Modals();
    const draft = (document.getElementById('messageInput')?.value || '').trim();
    document.getElementById('schedTextInput').value = draft;
    const soon = new Date(Date.now() + 5 * 60000);
    const localIso = new Date(soon.getTime() - soon.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    document.getElementById('schedDateTimeInput').value = localIso;
    document.getElementById('scheduleMsgOverlay').style.display = 'flex';
    loadPendingScheduledList();
  };

  async function loadPendingScheduledList() {
    const box = document.getElementById('pendingScheduledList');
    if (!box) return;
    try {
      const res = await fetch(`/api/scheduled-messages/${currentUser._id}`);
      const list = await res.json();
      if (!list.length) {
        box.innerHTML = '<span style="font-size:12px; color:var(--text-sub);">Walang pending scheduled messages.</span>';
        return;
      }
      box.innerHTML = list.map((item) => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; background:var(--bg-input); border-radius:10px; font-size:12px;">
          <div>
            <div style="font-weight:700;">${item.text.replace(/</g, '&lt;')}</div>
            <div style="color:#0084ff; font-size:11px;">⏰ ${new Date(item.sendAt).toLocaleString()}</div>
          </div>
          <button type="button" onclick="cancelScheduledItem('${item._id}')" style="background:#e41e3f; color:#fff; border:none; padding:4px 8px; border-radius:7px; font-size:11px; cursor:pointer;">Cancel</button>
        </div>
      `).join('');
    } catch (e) {}
  }

  window.submitScheduledMessage = async function () {
    const text = (document.getElementById('schedTextInput')?.value || '').trim();
    const dt = document.getElementById('schedDateTimeInput')?.value;
    if (!text || !dt) {
      alert('Ilagay ang message at petsa/oras.');
      return;
    }
    const res = await fetch('/api/scheduled-messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId: String(currentUser._id),
        senderName: currentUser.name,
        senderAvatar: currentUser.avatar || '',
        senderColor: currentUser.color || '#0084ff',
        receiverId: String(activeChat.id),
        text,
        sendAt: new Date(dt).toISOString()
      })
    });
    if (res.ok) {
      document.getElementById('messageInput').value = '';
      document.getElementById('schedTextInput').value = '';
      loadPendingScheduledList();
      alert('✅ Scheduled! Kusang ipapadala ng server sa itinakdang oras.');
    }
  };

  window.cancelScheduledItem = async function (id) {
    await fetch(`/api/scheduled-messages/${id}`, { method: 'DELETE' });
    loadPendingScheduledList();
  };

  socket.on('scheduled-delivered', () => { try { const c = new (window.AudioContext || window.webkitAudioContext)(); const o = c.createOscillator(); o.frequency.value = 880; o.connect(c.destination); o.start(); o.stop(c.currentTime + 0.35); } catch(e){} loadPendingScheduledList(); }); setInterval(() => { const ov = document.getElementById('scheduleMsgOverlay'); if (ov && ov.style.display !== 'none') loadPendingScheduledList(); }, 4000);

  function getPinMap() {
    try { return JSON.parse(localStorage.getItem('chatPinLocks') || '{}'); } catch (e) { return {}; }
  }
  function savePinMap(map) {
    localStorage.setItem('chatPinLocks', JSON.stringify(map));
  }

  window.toggleChatPinLock = function () {
    if (!activeChat || isGroupChatId(activeChat.id)) {
      alert('Sa Private Chat lang maaaring mag-set ng 4-digit PIN lock.');
      return;
    }
    const room = getRoomId(activeChat.id);
    const pins = getPinMap();
    if (pins[room]) {
      if (confirm('Alisin ang 4-digit PIN lock sa chat na ito?')) {
        delete pins[room];
        savePinMap(pins);
        alert('🔓 Naalis na ang PIN lock.');
      }
      return;
    }
    const newPin = prompt(`Mag-set ng 4-digit PIN para i-lock ang chat kay ${activeChat.name}:`);
    if (!newPin || !/^\d{4}$/.test(newPin.trim())) {
      alert('Dapat eksaktong 4 na numero (hal. 1234).');
      return;
    }
    pins[room] = newPin.trim();
    unlockedPinRooms.add(room);
    savePinMap(pins);
    alert('🔒 Naka-lock na ang chat na ito gamit ang 4-digit PIN!');
  };

  window.cancelPinUnlock = function () {
    document.getElementById('messagesArea').style.filter = 'none'; document.getElementById('pinLockOverlay').style.display = 'none';
    openChat('global', 'Global Messenger Room', '', '#0084ff', '');
  };

  window.confirmPinUnlock = function () {
    const entered = (document.getElementById('chatPinInput')?.value || '').trim();
    const pins = getPinMap();
    if (pendingUnlockRoom && pins[pendingUnlockRoom] === entered) {
      unlockedPinRooms.add(pendingUnlockRoom);
      document.getElementById('messagesArea').style.filter = 'none'; document.getElementById('pinLockOverlay').style.display = 'none';
    } else {
      alert('❌ Maling PIN!');
    }
  };

  const origOpenChat = window.openChat;
  if (typeof origOpenChat === 'function') {
    window.openChat = async function (id, name, avatar, color, statusText) {
      injectToolbarButtons();
      await origOpenChat.apply(this, arguments);
      if (!isGroupChatId(id)) {
        const room = getRoomId(id);
        const pins = getPinMap();
        if (pins[room] && !unlockedPinRooms.has(room)) {
          pendingUnlockRoom = room;
          document.getElementById('chatPinInput').value = '';
          document.getElementById('pinLockModalTitle').textContent = `🔒 Locked: ${name}`;
          document.getElementById('messagesArea').style.filter = 'blur(16px)'; document.getElementById('pinLockOverlay').style.display = 'flex';
        }
      }
    };
  }

  const origAppend = window.appendMessageToUI;
  if (typeof origAppend === 'function') {
    window.appendMessageToUI = function (msg) {
      origAppend.apply(this, arguments);
      if (msg && msg.gameData) {
        renderGameCardInsideBubble(String(msg._id), msg.gameData);
      }
    };
  }

  window.addEventListener('DOMContentLoaded', () => setTimeout(injectToolbarButtons, 400));
  setTimeout(injectToolbarButtons, 500);
})();
(function () {
  function moveToolsToConvoSettings() {
    const infoPanel = document.querySelector('.info-panel');
    if (!infoPanel) return;

    const btnSelectors = [
      'button[onclick="openAiImageGenModal()"]',
      '#miniGamesInputBtn',
      '#scheduleMsgInputBtn',
      'button[onclick="openCreatePollModal()"]'
    ];
    btnSelectors.forEach((sel) => {
      const el = document.querySelector(sel);
      if (el) el.style.display = 'none';
    });

    if (!document.getElementById('convoToolsSettingsBox')) {
      const box = document.createElement('div');
      box.id = 'convoToolsSettingsBox';
      box.style.cssText = 'width:100%; display:flex; flex-direction:column; gap:8px; margin-top:12px; padding-top:12px; border-top:1px solid var(--border); text-align:left;';
      box.innerHTML = `
        <strong style="font-size:11.5px; color:var(--text-sub); letter-spacing:0.5px;">CONVERSATION TOOLS</strong>
        <button type="button" onclick="openAiImageGenModal()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">🎨</span><span>AI Image & Sticker Generator</span>
        </button>
        <button type="button" onclick="document.getElementById('miniGamesOverlay').style.display='flex'" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">🎮</span><span>Mini Chat Games (TTT / RPS)</span>
        </button>
        <button type="button" onclick="openScheduleMessageModal()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">⏰</span><span>Schedule Message (Send Later)</span>
        </button>
        <button type="button" onclick="openCreatePollModal()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">📊</span><span>Create Live Chat Poll</span>
        </button>
      `;
      infoPanel.appendChild(box);
    }
  }

  window.addEventListener('DOMContentLoaded', () => setTimeout(moveToolsToConvoSettings, 650));
  setTimeout(moveToolsToConvoSettings, 800);
  setInterval(moveToolsToConvoSettings, 2000);
})();
(function () {
  function moveHeaderToolsToConvoSettings() {
    const catchHeaderBtn = document.getElementById('aiCatchupHeaderBtn');
    const pinHeaderBtn = document.getElementById('chatPinHeaderBtn');
    if (catchHeaderBtn) catchHeaderBtn.style.display = 'none';
    if (pinHeaderBtn) pinHeaderBtn.style.display = 'none';

    const box = document.getElementById('convoToolsSettingsBox');
    if (box && !document.getElementById('convoAiCatchupBtn')) {
      const extraHtml = `
        <button type="button" id="convoAiCatchupBtn" onclick="openAiCatchupModal()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">📝</span><span>AI Chat Summary & Catch-Up</span>
        </button>
        <button type="button" id="convoPinLockBtn" onclick="toggleChatPinLock()" style="display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;">
          <span style="font-size:18px;">🔒</span><span>Secret Chat 4-Digit PIN Lock</span>
        </button>
      `;
      box.insertAdjacentHTML('beforeend', extraHtml);
    }
  }

  window.addEventListener('DOMContentLoaded', () => setTimeout(moveHeaderToolsToConvoSettings, 900));
  setTimeout(moveHeaderToolsToConvoSettings, 1000);
  setInterval(moveHeaderToolsToConvoSettings, 2000);
})();
