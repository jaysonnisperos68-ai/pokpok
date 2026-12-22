const socket = io({
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 4000
});
const ADMIN_EMAIL = 'jaysonnisperos68@gmail.com';

let currentUser = JSON.parse(localStorage.getItem('messengerUser')) || null;
let allUsers = [];
let userGroups = [];
let onlineUserIds = [];
let activeChat = { id: 'global', name: 'Global Messenger Room', avatar: '', color: '#0084ff' };
let currentRoomRelation = { status: 'accepted', requesterId: '', receiverId: '', blockedBy: '' };
let currentRoomTheme = { bubbleColor: '#0084ff', bgStyle: '', bgImage: '', customHtml: '', aiPrompt: '', effectType: '', effectEmoji: '', ringtone: 'classic', ringtoneAudio: '' };
let preferredTranslateLang = localStorage.getItem('preferredTranslateLang') || 'auto';
let aiCanvasAnimId = null;
let authMode = 'login';
let forwardMessageText = '';
let activeReplyQuote = null;
let activeSheetMessage = null;
let currentPinnedMsgId = '';
let gpsWatchId = null;
let liveGpsEnabled = localStorage.getItem('liveGpsEnabled') === 'true';
let latestGpsData = null;
let liveSyncTimer = null;
var typingTimeout = null;
var isCurrentlyTyping = false;

function isGroupChatId(id) {
  return id === 'global' || String(id).startsWith('group_');
}

function getActiveGroupObj() {
  if (!activeChat || !isGroupChatId(activeChat.id)) return null;
  return userGroups.find((g) => String(g.groupId) === String(activeChat.id)) || null;
}

window.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('darkMode') === 'true') document.body.classList.add('dark-mode');
  const langSel = document.getElementById('preferredTranslateLangSelect');
  if (langSel) langSel.value = preferredTranslateLang;
  if (currentUser && currentUser._id) initAppAfterAuth();
});

function savePreferredTranslateLang(lang) {
  preferredTranslateLang = lang || 'auto';
  localStorage.setItem('preferredTranslateLang', preferredTranslateLang);
}

function setAuthMode(mode) {
  authMode = mode;
  document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
  document.getElementById('tabRegister').classList.toggle('active', mode === 'register');
  document.getElementById('nameInput').style.display = mode === 'register' ? 'block' : 'none';
  document.getElementById('authSubmitBtn').textContent = mode === 'register' ? 'Register' : 'Log In';
  document.getElementById('authError').textContent = '';
}

function togglePasswordVisibility() {
  const pw = document.getElementById('passwordInput');
  pw.type = pw.type === 'password' ? 'text' : 'password';
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('nameInput').value.trim();
  const email = document.getElementById('emailInput').value.trim();
  const password = document.getElementById('passwordInput').value;
  const errEl = document.getElementById('authError');
  errEl.textContent = '';

  const endpoint = authMode === 'register' ? '/api/register' : '/api/login';
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.error || 'May error sa pag-login.';
      return;
    }
    currentUser = data.user;
    localStorage.setItem('messengerUser', JSON.stringify(currentUser));
    initAppAfterAuth();
  } catch (err) {
    errEl.textContent = 'Hindi makakonekta sa server.';
  }
});

function logoutAccount() {
  if (!confirm('Mag-log out sa account?')) return;
  stopLiveGpsWatcher();
  if (liveSyncTimer) clearInterval(liveSyncTimer);
  localStorage.removeItem('messengerUser');
  location.reload();
}

function toggleDarkMode() {
  document.body.classList.toggle('dark-mode');
  localStorage.setItem('darkMode', document.body.classList.contains('dark-mode'));
}

function startSilentRealtimeSync() {
  if (liveSyncTimer) clearInterval(liveSyncTimer);
  liveSyncTimer = setInterval(async () => {
    if (!currentUser || !currentUser._id || !activeChat || document.hidden) return;
    try {
      const room = getRoomId(activeChat.id);
      const res = await fetch(`/api/messages/${room}`);
      if (!res.ok) return;
      const messages = await res.json();
      if (!Array.isArray(messages)) return;

      let addedNew = false;
      let latestIncomingMsg = null;
      messages.forEach((msg) => {
        const id = String(msg._id || '');
        if (id && !document.getElementById(`msg-row-${id}`)) {
          document.getElementById(`typing-${msg.senderId}`)?.remove();
          appendMessageToUI(msg);
          addedNew = true;
          if (String(msg.senderId) !== String(currentUser._id) && msg.text && !msg.poll) {
            latestIncomingMsg = msg;
          }
        }
      });

      if (latestIncomingMsg) {
        loadAndRenderSmartReplies(latestIncomingMsg.text, latestIncomingMsg.senderName);
      }

      if (addedNew && (isGroupChatId(activeChat.id) || currentRoomRelation.status === 'accepted')) {
        socket.emit('mark-seen', { room, userId: currentUser._id });
      }
    } catch (e) {}
  }, 2500);
}

async function initAppAfterAuth() {
  document.getElementById('loginOverlay').style.display = 'none';
  document.getElementById('myNameTag').textContent = currentUser.name;
  renderAvatarElement(document.getElementById('headerMyAvatar'), currentUser.name, currentUser.avatar, currentUser.color);
  updateAwayModeUI();
  if (liveGpsEnabled) startLiveGpsWatcher();

  socket.emit('register-user', String(currentUser._id));
  await loadUsers();
  await loadUserGroups();
  await openChat('global', 'Global Messenger Room', '', '#0084ff', '');
  document.body.classList.remove('mobile-chat-open');
  startSilentRealtimeSync();
}

function renderAvatarElement(el, name, avatar, color = '#0084ff') {
  if (!el) return;
  if (avatar) {
    el.innerHTML = `<img src="${avatar}" alt="${name}" style="width:100%; height:100%; object-fit:cover; border-radius:50%;">`;
    el.style.background = 'transparent';
  } else {
    el.textContent = (name || '?').charAt(0).toUpperCase();
    el.style.background = color;
  }
}

async function loadUsers() {
  try {
    const res = await fetch('/api/users');
    allUsers = await res.json();
    const me = allUsers.find((u) => String(u._id) === String(currentUser?._id));
    if (me && currentUser.isAway === undefined) {
      currentUser.isAway = Boolean(me.isAway);
      currentUser.awayReason = me.awayReason || '';
      currentUser.awayCooldownMs = me.awayCooldownMs ?? 600000;
      currentUser.secretaryName = me.secretaryName || '';
      localStorage.setItem('messengerUser', JSON.stringify(currentUser));
      updateAwayModeUI();
    }
    renderUsersList();
  } catch (e) {}
}

async function loadUserGroups() {
  if (!currentUser || !currentUser._id) return;
  try {
    const res = await fetch(`/api/groups/${currentUser._id}`);
    userGroups = await res.json();
    renderCustomGroupsList();
    applyGroupMuteUI();
  } catch (e) {}
}

function renderCustomGroupsList() {
  const container = document.getElementById('customGroupsList');
  if (!container) return;
  container.innerHTML = '';

  userGroups
    .filter((g) => g.groupId !== 'global')
    .forEach((g) => {
      const item = document.createElement('div');
      item.className = `chat-item ${activeChat.id === String(g.groupId) ? 'active' : ''}`;
      item.id = `item-${g.groupId}`;
      item.onclick = () => openChat(String(g.groupId), g.name, '', g.color || '#0084ff', '');

      const isAdmin = (g.admins || []).map(String).includes(String(currentUser._id));
      const memberCount = (g.members || []).length;
      item.innerHTML = `
        <div class="avatar" style="background:${g.color || '#0084ff'}; font-size:16px;">👥</div>
        <div class="chat-meta">
          <h4>${g.name.replace(/</g, '&lt;')}</h4>
          <p style="color:var(--text-sub);">${memberCount} members${isAdmin ? ' • 👑 Admin' : ''}</p>
        </div>
      `;
      container.appendChild(item);
    });
}

function renderUsersList() {
  const container = document.getElementById('onlineUsersList');
  if (!container) return;
  container.innerHTML = '';

  allUsers.forEach((u) => {
    if (String(u._id) === String(currentUser._id)) return;
    const isOnline = onlineUserIds.includes(String(u._id));
    const item = document.createElement('div');
    item.className = `chat-item ${activeChat.id === String(u._id) ? 'active' : ''}`;
    item.id = `item-${u._id}`;
    item.onclick = () => openChat(String(u._id), u.name, u.avatar || '', u.color || '#0084ff', isOnline ? 'Active now' : 'Offline');

    const statusLine = u.isAway
      ? `<p style="color:#ffab00; font-weight:600;">🤖 Busy: ${(u.awayReason || 'Away').replace(/</g, '&lt;')}</p>`
      : isOnline
        ? `<p style="color:#76ff03; font-weight:600; text-shadow:0 0 8px rgba(118,255,3,0.85); display:flex; align-items:center; gap:5px;"><span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#76ff03; box-shadow:0 0 8px #76ff03;"></span>Online</p>`
        : `<p style="color:var(--text-sub);">Offline</p>`;

    item.innerHTML = `
      <div class="avatar" style="background:${u.avatar ? 'transparent' : (u.color || '#0084ff')}; position:relative;">
        ${u.avatar ? `<img src="${u.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">` : u.name.charAt(0).toUpperCase()}
        ${isOnline ? '<span style="position:absolute;bottom:0;right:0;width:10px;height:10px;background:#76ff03;box-shadow:0 0 6px #76ff03;border-radius:50%;border:2px solid #fff;"></span>' : ''}
      </div>
      <div class="chat-meta">
        <h4>${u.name}</h4>
        ${statusLine}
      </div>
    `;
    container.appendChild(item);
  });

  const onlineCount = Math.max(1, onlineUserIds.length);
  const globeIcon = document.getElementById('globeStatusIcon');

  if (globeIcon) {
    globeIcon.title = `${onlineCount} Online`;
    if (onlineCount >= 2) {
      globeIcon.style.cssText = 'display:inline-flex; align-items:center; justify-content:center; width:38px; height:38px; border-radius:50%; background:radial-gradient(circle, #ffe600 0%, #ffaa00 65%, rgba(255,140,0,0.4) 100%); box-shadow:0 0 14px #ffd700, 0 0 26px #ff8f00, inset 0 0 8px #fff59d; filter:sepia(100%) saturate(600%) brightness(1.15) hue-rotate(5deg) drop-shadow(0 0 8px #ffd700); transform:scale(1.16); transition:all 0.3s ease;';
    } else {
      globeIcon.style.cssText = 'display:inline-flex; align-items:center; justify-content:center; width:38px; height:38px; border-radius:50%; filter:grayscale(85%) opacity(0.55); transform:scale(1); transition:all 0.3s ease;';
    }
  }

  const headerNameEl = document.getElementById('headerName');
  if (activeChat.id === 'global' && headerNameEl) {
    if (onlineCount >= 2) {
      headerNameEl.innerHTML = `<span style="color:#76ff03; text-shadow:0 0 10px rgba(118,255,3,0.9); font-weight:700;">● ${onlineCount} Online</span>`;
    } else {
      headerNameEl.textContent = `● ${onlineCount} Online`;
    }
  }
}

(function injectBubbleAndReactionCSS() {
  if (document.getElementById('bubbleReactionStyles')) return;
  const style = document.createElement('style');
  style.id = 'bubbleReactionStyles';
  style.textContent = `
    :root { --chat-bubble-bg: #0084ff; }
    .msg-bubble {
      padding: 10px 15px;
      border-radius: 18px;
      font-size: 14.5px;
      line-height: 1.35;
      max-width: 280px;
      word-wrap: break-word;
      user-select: none;
      -webkit-user-select: none;
      box-shadow: 0 1px 2px rgba(0,0,0,0.08);
    }
    .msg-row.me .msg-bubble {
      background: var(--chat-bubble-bg, #0084ff);
      color: #ffffff;
      border-bottom-right-radius: 4px;
    }
    .msg-row.them .msg-bubble {
      background: color-mix(in srgb, var(--chat-bubble-bg, #0084ff) 22%, #e4e6eb);
      color: #050505;
      border-bottom-left-radius: 4px;
    }
    body.dark-mode .msg-row.them .msg-bubble {
      background: color-mix(in srgb, var(--chat-bubble-bg, #0084ff) 32%, #2c2d2f);
      color: #ffffff;
    }
    .emoji-picker-bar {
      display: none;
      position: fixed;
      background: #242526;
      border: 1px solid rgba(255,255,255,0.16);
      border-radius: 30px;
      padding: 6px 12px;
      gap: 8px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.45);
      z-index: 9800;
    }
    .emoji-picker-bar button {
      background: none;
      border: none;
      font-size: 22px;
      cursor: pointer;
      padding: 2px 4px;
      transition: transform 0.12s;
    }
    .emoji-picker-bar button:hover {
      transform: scale(1.25);
    }
    .msg-reactions-pill {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      background: #ffffff;
      border: 1px solid rgba(0,0,0,0.12);
      border-radius: 12px;
      padding: 1px 7px;
      font-size: 12px;
      margin-top: -6px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.18);
      z-index: 5;
    }
    body.dark-mode .msg-reactions-pill {
      background: #3a3b3c;
      border-color: #4e4f50;
      color: #fff;
    }
    .smart-chip-btn {
      background: var(--bg-input, #e4e6eb);
      color: var(--text-main, #050505);
      border: 1px solid rgba(0, 132, 255, 0.35);
      border-radius: 18px;
      padding: 6px 12px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
      transition: transform 0.12s, background 0.15s;
    }
    .smart-chip-btn:hover {
      background: #0084ff;
      color: #fff;
      transform: scale(1.03);
    }
  `;
  document.head.appendChild(style);
})();
const messageDataStore = {};
let longPressTimer = null;
let justLongPressed = false;
let isPolishingDraft = false;
let currentSearchGalleryTab = 'search';
let currentAiGenStyle = 'art';
let generatedAiImagePngUrl = '';

function openCreatePollModal() {
  const modal = document.getElementById('createPollOverlay');
  if (!modal) return;
  document.getElementById('pollQuestionInput').value = '';
  document.querySelectorAll('.poll-option-input').forEach((inp) => (inp.value = ''));
  modal.style.display = 'flex';
}

function closeCreatePollModal() {
  const modal = document.getElementById('createPollOverlay');
  if (modal) modal.style.display = 'none';
}

async function submitCreatePoll() {
  const question = (document.getElementById('pollQuestionInput')?.value || '').trim();
  const options = Array.from(document.querySelectorAll('.poll-option-input'))
    .map((inp) => inp.value.trim())
    .filter(Boolean);

  if (!question || options.length < 2) {
    alert('Maglagay ng tanong at kahit 2 options para sa poll.');
    return;
  }

  closeCreatePollModal();
  const payload = {
    senderId: String(currentUser._id),
    senderName: currentUser.name,
    senderAvatar: currentUser.avatar || '',
    senderColor: currentUser.color || '#0084ff',
    receiverId: String(activeChat.id),
    text: `📊 Poll: ${question}`,
    poll: {
      question,
      options: options.map((opt) => ({ text: opt, voters: [] }))
    }
  };

  try {
    fetch('/api/push/notify-message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => {});
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.status === 403) {
      const errData = await res.json();
      alert(errData.error || 'Action not allowed.');
    }
  } catch (e) {
    alert('Hindi naipadala ang poll.');
  }
}

async function voteOnPoll(e, msgId, optionIndex) {
  e.stopPropagation();
  if (justLongPressed || !msgId || !currentUser) return;
  try {
    const res = await fetch('/api/polls/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messageId: msgId,
        optionIndex,
        userId: String(currentUser._id)
      })
    });
    if (res.ok) {
      const updatedPoll = await res.json();
      updatePollBubbleUI(msgId, updatedPoll);
    }
  } catch (err) {}
}

function renderPollHtml(msgId, poll) {
  if (!poll || !poll.question || !Array.isArray(poll.options)) return '';
  const myId = String(currentUser._id);
  const totalVotes = poll.options.reduce((sum, opt) => sum + (opt.voters ? opt.voters.length : 0), 0);

  const optionsHtml = poll.options.map((opt, idx) => {
    const voters = (opt.voters || []).map(String);
    const count = voters.length;
    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
    const isSelected = voters.includes(myId);

    return `
      <button type="button" onclick="voteOnPoll(event, '${msgId}', ${idx})" style="position:relative; width:100%; text-align:left; background:rgba(0,0,0,0.22); border:${isSelected ? '2px solid #76ff03' : '1px solid rgba(255,255,255,0.22)'}; border-radius:10px; padding:8px 10px; color:inherit; cursor:pointer; overflow:hidden; margin-top:6px;">
        <div style="position:absolute; top:0; left:0; bottom:0; width:${pct}%; background:${isSelected ? 'rgba(118,255,3,0.28)' : 'rgba(255,255,255,0.16)'}; transition:width 0.25s ease; pointer-events:none;"></div>
        <div style="position:relative; z-index:2; display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12.5px; font-weight:600;">
          <span>${isSelected ? '✅ ' : ''}${opt.text.replace(/</g, '&lt;')}</span>
          <span style="font-size:11px; opacity:0.9;">${count} (${pct}%)</span>
        </div>
      </button>
    `;
  }).join('');

  return `
    <div id="poll-box-${msgId}" style="min-width:225px; max-width:265px;">
      <div style="font-size:11px; font-weight:800; opacity:0.85; letter-spacing:0.4px; margin-bottom:2px;">📊 LIVE POLL</div>
      <div style="font-size:14px; font-weight:700; margin-bottom:4px;">${poll.question.replace(/</g, '&lt;')}</div>
      ${optionsHtml}
      <div style="font-size:10.5px; opacity:0.8; margin-top:6px; text-align:right;">${totalVotes} total vote${totalVotes === 1 ? '' : 's'} • Tap to vote</div>
    </div>
  `;
}

function updatePollBubbleUI(msgId, poll) {
  if (messageDataStore[msgId]) messageDataStore[msgId].poll = poll;
  const box = document.getElementById(`poll-box-${msgId}`);
  if (box) {
    box.outerHTML = renderPollHtml(msgId, poll);
  }
}

socket.on('poll-updated', ({ messageId, poll }) => {
  if (messageId && poll) updatePollBubbleUI(messageId, poll);
});

function openSearchGalleryModal() {
  const modal = document.getElementById('searchGalleryOverlay');
  if (!modal) return;
  document.getElementById('chatKeywordSearchInput').value = '';
  modal.style.display = 'flex';
  switchSearchGalleryTab('search');
}

function closeSearchGalleryModal() {
  const modal = document.getElementById('searchGalleryOverlay');
  if (modal) modal.style.display = 'none';
}

function switchSearchGalleryTab(tab) {
  currentSearchGalleryTab = tab;
  const tabs = { search: 'sgTabSearch', photos: 'sgTabPhotos', links: 'sgTabLinks' };
  Object.entries(tabs).forEach(([key, elId]) => {
    const btn = document.getElementById(elId);
    if (!btn) return;
    btn.style.background = key === tab ? '#0084ff' : 'var(--bg-input)';
    btn.style.color = key === tab ? '#fff' : 'var(--text-main)';
  });

  const searchWrap = document.getElementById('sgSearchInputWrap');
  if (searchWrap) searchWrap.style.display = tab === 'search' ? 'block' : 'none';

  const body = document.getElementById('sgResultsBody');
  const msgs = Object.values(messageDataStore);

  if (tab === 'search') {
    filterChatSearchResults(document.getElementById('chatKeywordSearchInput')?.value || '');
  } else if (tab === 'photos') {
    const photos = msgs.filter((m) => m.image);
    if (!photos.length) {
      body.innerHTML = '<p style="text-align:center; font-size:13px; color:var(--text-sub); padding:20px;">Walang shared photos sa chat na ito.</p>';
      return;
    }
    body.innerHTML = `<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px;">
      ${photos.map((m) => `<img src="${m.image}" onclick="closeSearchGalleryModal(); openChatPhotoModal('${m.image}')" style="width:100%; height:95px; object-fit:cover; border-radius:8px; cursor:zoom-in;">`).join('')}
    </div>`;
  } else if (tab === 'links') {
    const linkItems = [];
    msgs.forEach((m) => {
      const matches = (m.text || '').match(/https?:\/\/[^\s]+/gi);
      if (matches) {
        matches.forEach((u) => linkItems.push({ url: u, senderName: m.senderName, msgId: m._id }));
      }
    });
    if (!linkItems.length) {
      body.innerHTML = '<p style="text-align:center; font-size:13px; color:var(--text-sub); padding:20px;">Walang shared links sa chat na ito.</p>';
      return;
    }
    body.innerHTML = `<div style="display:flex; flex-direction:column; gap:6px;">
      ${linkItems.map((item) => `
        <a href="${item.url}" target="_blank" rel="noopener noreferrer" style="display:block; padding:8px 10px; background:var(--bg-input); border-radius:10px; text-decoration:none; color:var(--text-main);">
          <div style="font-size:11px; color:#0084ff; font-weight:700;">${(item.senderName || 'User').replace(/</g, '&lt;')}</div>
          <div style="font-size:12.5px; word-break:break-all; margin-top:2px;">🔗 ${item.url}</div>
        </a>
      `).join('')}
    </div>`;
  }
}

function filterChatSearchResults(keyword) {
  const body = document.getElementById('sgResultsBody');
  if (!body) return;
  const q = (keyword || '').trim().toLowerCase();
  const msgs = Object.values(messageDataStore).filter((m) => m.text);

  if (!q) {
    body.innerHTML = `<p style="text-align:center; font-size:12.5px; color:var(--text-sub); padding:18px;">May ${msgs.length} text messages sa chat na ito. Mag-type ng keyword sa itaas.</p>`;
    return;
  }

  const hits = msgs.filter((m) => m.text.toLowerCase().includes(q));
  if (!hits.length) {
    body.innerHTML = '<p style="text-align:center; font-size:13px; color:var(--text-sub); padding:18px;">Walang nahanap na tugma.</p>';
    return;
  }

  body.innerHTML = `<div style="display:flex; flex-direction:column; gap:6px;">
    ${hits.map((m) => `
      <button type="button" onclick="jumpToSearchedMessage('${m._id}')" style="text-align:left; padding:8px 10px; background:var(--bg-input); border:none; border-radius:10px; color:var(--text-main); cursor:pointer;">
        <div style="display:flex; justify-content:space-between; font-size:11px; color:#0084ff; font-weight:700;">
          <span>${(m.senderName || 'User').replace(/</g, '&lt;')}</span>
          <span style="color:var(--text-sub); font-weight:400;">${formatMessageTime(m.createdAt)}</span>
        </div>
        <div style="font-size:13px; margin-top:2px;">${m.text.replace(/</g, '&lt;')}</div>
      </button>
    `).join('')}
  </div>`;
}

function jumpToSearchedMessage(msgId) {
  closeSearchGalleryModal();
  const row = document.getElementById(`msg-row-${msgId}`);
  if (row) {
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.style.outline = '2px solid #0084ff';
    row.style.borderRadius = '14px';
    setTimeout(() => { row.style.outline = 'none'; }, 2000);
  }
}

function openAiImageGenModal() {
  const modal = document.getElementById('aiImageGenOverlay');
  if (!modal) return;
  document.getElementById('aiImagePromptInput').value = '';
  document.getElementById('aiImagePreviewBox').style.display = 'none';
  document.getElementById('sendAiImgBtn').style.display = 'none';
  generatedAiImagePngUrl = '';
  setAiGenStyle('art');
  modal.style.display = 'flex';
}

function closeAiImageGenModal() {
  const modal = document.getElementById('aiImageGenOverlay');
  if (modal) modal.style.display = 'none';
}

function setAiGenStyle(style) {
  currentAiGenStyle = style;
  const artBtn = document.getElementById('aiGenStyleArt');
  const stBtn = document.getElementById('aiGenStyleSticker');
  if (artBtn) {
    artBtn.style.background = style === 'art' ? '#0084ff' : 'var(--bg-input)';
    artBtn.style.color = style === 'art' ? '#fff' : 'var(--text-main)';
  }
  if (stBtn) {
    stBtn.style.background = style === 'sticker' ? '#0084ff' : 'var(--bg-input)';
    stBtn.style.color = style === 'sticker' ? '#fff' : 'var(--text-main)';
  }
}

function convertSvgUrlToPngDataUrl(svgDataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      canvas.getContext('2d').drawImage(img, 0, 0, 512, 512);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(svgDataUrl);
    img.src = svgDataUrl;
  });
}

async function generateAiImagePreview() {
  const prompt = (document.getElementById('aiImagePromptInput')?.value || '').trim();
  if (!prompt) {
    alert('Mag-type muna ng description para iguhit ng AI.');
    return;
  }

  const genBtn = document.getElementById('generateAiImgBtn');
  if (genBtn) {
    genBtn.textContent = '✨ Drawing...';
    genBtn.disabled = true;
  }

  try {
    const res = await fetch('/api/ai-generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, style: currentAiGenStyle })
    });
    const data = await res.json();
    if (res.ok && data.imageDataUrl) {
      const pngUrl = await convertSvgUrlToPngDataUrl(data.imageDataUrl);
      generatedAiImagePngUrl = pngUrl;
      document.getElementById('aiGeneratedPreviewImg').src = pngUrl;
      document.getElementById('aiImagePreviewBox').style.display = 'block';
      document.getElementById('sendAiImgBtn').style.display = 'block';
    } else {
      alert('Hindi nagawa ang AI image.');
    }
  } catch (e) {
    alert('Error sa pag-generate ng AI image.');
  } finally {
    if (genBtn) {
      genBtn.textContent = '✨ Generate';
      genBtn.disabled = false;
    }
  }
}

async function sendGeneratedAiImage() {
  if (!generatedAiImagePngUrl) return;
  const imgToSend = generatedAiImagePngUrl;
  closeAiImageGenModal();

  const payload = {
    senderId: String(currentUser._id),
    senderName: currentUser.name,
    senderAvatar: currentUser.avatar || '',
    senderColor: currentUser.color || '#0084ff',
    receiverId: String(activeChat.id),
    text: '',
    image: imgToSend
  };

  try {
    fetch('/api/push/notify-message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => {});
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.status === 403) {
      const errData = await res.json();
      alert(errData.error || 'Action not allowed.');
    }
  } catch (e) {
    socket.emit('send-message', payload);
  }
}

function openCreateGroupModal() {
  const modal = document.getElementById('createGroupOverlay');
  const list = document.getElementById('createGroupMembersList');
  const inp = document.getElementById('newGroupNameInput');
  if (!modal || !list) return;
  if (inp) inp.value = '';
  list.innerHTML = '';

  allUsers.forEach((u) => {
    if (String(u._id) === String(currentUser._id)) return;
    const row = document.createElement('label');
    row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; padding:8px 10px; background:var(--bg-input); border-radius:10px; cursor:pointer;';
    row.innerHTML = `
      <span style="font-size:13.5px; font-weight:600;">${u.name.replace(/</g, '&lt;')}</span>
      <input type="checkbox" class="gc-member-checkbox" value="${u._id}" style="width:18px; height:18px; accent-color:#0084ff;">
    `;
    list.appendChild(row);
  });

  modal.style.display = 'flex';
}

function closeCreateGroupModal() {
  const modal = document.getElementById('createGroupOverlay');
  if (modal) modal.style.display = 'none';
}

async function submitCreateGroup() {
  const name = (document.getElementById('newGroupNameInput')?.value || '').trim();
  if (!name) {
    alert('Maglagay muna ng pangalan ng Group Chat.');
    return;
  }
  const checked = Array.from(document.querySelectorAll('.gc-member-checkbox:checked')).map((cb) => cb.value);
  try {
    const res = await fetch('/api/groups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        creatorId: String(currentUser._id),
        members: checked
      })
    });
    const created = await res.json();
    if (!res.ok) {
      alert(created.error || 'Hindi nagawa ang group chat.');
      return;
    }
    closeCreateGroupModal();
    await loadUserGroups();
    await openChat(String(created.groupId), created.name, '', created.color || '#0084ff', '');
  } catch (e) {
    alert('Error sa paggawa ng group chat.');
  }
}

function applyGroupMuteUI() {
  const grp = getActiveGroupObj();
  const mutedBanner = document.getElementById('groupMutedBanner');
  const chatForm = document.getElementById('chatForm');
  if (!mutedBanner || !chatForm) return;

  if (!grp) {
    mutedBanner.style.display = 'none';
    return;
  }

  const isMuted = (grp.mutedMembers || []).map(String).includes(String(currentUser._id));
  mutedBanner.style.display = isMuted ? 'block' : 'none';
  chatForm.style.display = isMuted ? 'none' : 'flex';
}

async function openGroupManageModal() {
  if (!isGroupChatId(activeChat.id)) return;
  await loadUserGroups();
  const grp = getActiveGroupObj();
  if (!grp) return;

  const myId = String(currentUser._id);
  const isCustomGc = grp.groupId !== 'global';
  const isAdmin = (grp.admins || []).map(String).includes(myId);

  document.getElementById('groupManageModalTitle').textContent = `🛡️ ${grp.name}`;
  const renameSec = document.getElementById('groupRenameSection');
  const addSec = document.getElementById('groupAddMemberSection');
  const clearBtn = document.getElementById('clearGroupHistoryBtn');
  const leaveBtn = document.getElementById('leaveGroupBtn');

  if (renameSec) {
    renameSec.style.display = (isCustomGc && isAdmin) ? 'flex' : 'none';
    document.getElementById('renameGroupInput').value = grp.name;
  }
  if (clearBtn) clearBtn.style.display = isAdmin ? 'block' : 'none';
  if (leaveBtn) leaveBtn.style.display = isCustomGc ? 'block' : 'none';

  const memberIds = (grp.members || []).map(String);
  const adminIds = (grp.admins || []).map(String);
  const mutedIds = (grp.mutedMembers || []).map(String);

  const nonMembers = allUsers.filter((u) => !memberIds.includes(String(u._id)));
  const addSel = document.getElementById('addGroupMemberSelect');
  if (addSec && addSel) {
    if (isCustomGc && isAdmin && nonMembers.length > 0) {
      addSec.style.display = 'flex';
      addSel.innerHTML = nonMembers.map((u) => `<option value="${u._id}">${u.name.replace(/</g, '&lt;')}</option>`).join('');
    } else {
      addSec.style.display = 'none';
    }
  }

  const roleList = document.getElementById('groupMembersRoleList');
  roleList.innerHTML = '';

  memberIds.forEach((uid) => {
    const u = allUsers.find((x) => String(x._id) === uid);
    const displayName = u ? u.name : (uid === myId ? currentUser.name : 'User');
    const isTargetCreator = uid === String(grp.creatorId);
    const isTargetAdmin = adminIds.includes(uid);
    const isTargetMuted = mutedIds.includes(uid);

    let roleBadge = '<span style="font-size:10.5px; color:var(--text-sub);">Member</span>';
    if (isTargetCreator) roleBadge = '<span style="font-size:10.5px; color:#f59e0b; font-weight:700;">👑 Creator</span>';
    else if (isTargetAdmin) roleBadge = '<span style="font-size:10.5px; color:#38bdf8; font-weight:700;">🛡️ Admin</span>';
    if (isTargetMuted) roleBadge += ' <span style="font-size:10.5px; color:#ff4d4f; font-weight:700;">• 🔇 Muted</span>';

    let actionButtons = '';
    if (isAdmin && uid !== myId && !isTargetCreator) {
      const adminBtn = isTargetAdmin
        ? `<button type="button" onclick="performGroupAdminAction('demote-admin', '${uid}')" style="background:var(--bg-main); color:#f59e0b; border:1px solid var(--border); padding:4px 7px; border-radius:7px; font-size:11px; cursor:pointer;">Demote</button>`
        : `<button type="button" onclick="performGroupAdminAction('promote-admin', '${uid}')" style="background:#0084ff; color:#fff; border:none; padding:4px 7px; border-radius:7px; font-size:11px; cursor:pointer;">Make Admin</button>`;

      const muteBtn = !isTargetAdmin
        ? (isTargetMuted
            ? `<button type="button" onclick="performGroupAdminAction('unmute-member', '${uid}')" style="background:#00a884; color:#fff; border:none; padding:4px 7px; border-radius:7px; font-size:11px; cursor:pointer;">Unmute</button>`
            : `<button type="button" onclick="performGroupAdminAction('mute-member', '${uid}')" style="background:var(--bg-main); color:#ff9800; border:1px solid var(--border); padding:4px 7px; border-radius:7px; font-size:11px; cursor:pointer;">Mute</button>`)
        : '';

      const kickBtn = isCustomGc
        ? `<button type="button" onclick="performGroupAdminAction('remove-member', '${uid}')" style="background:#e41e3f; color:#fff; border:none; padding:4px 7px; border-radius:7px; font-size:11px; cursor:pointer;">Kick</button>`
        : '';

      actionButtons = `<div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:flex-end;">${adminBtn}${muteBtn}${kickBtn}</div>`;
    }

    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; background:var(--bg-input); border-radius:10px;';
    row.innerHTML = `
      <div style="overflow:hidden;">
        <div style="font-size:13px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${displayName.replace(/</g, '&lt;')}${uid === myId ? ' (You)' : ''}</div>
        <div>${roleBadge}</div>
      </div>
      ${actionButtons}
    `;
    roleList.appendChild(row);
  });

  document.getElementById('groupManageOverlay').style.display = 'flex';
}

function closeGroupManageModal() {
  const modal = document.getElementById('groupManageOverlay');
  if (modal) modal.style.display = 'none';
}

async function performGroupAdminAction(action, targetUserId = '', newName = '') {
  if (!isGroupChatId(activeChat.id)) return;
  try {
    const res = await fetch(`/api/groups/${activeChat.id}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorId: String(currentUser._id),
        action,
        targetUserId,
        newName
      })
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Action failed.');
      return;
    }
    await loadUserGroups();
    if (action === 'leave') {
      closeGroupManageModal();
      await openChat('global', 'Global Messenger Room', '', '#0084ff', '');
      return;
    }
    if (action === 'rename' && data.name) {
      activeChat.name = data.name;
      document.getElementById('headerName').textContent = data.name;
      document.getElementById('infoName').textContent = data.name;
    }
    await openGroupManageModal();
  } catch (e) {
    alert('Error sa pag-update ng group.');
  }
}

function renameActiveGroup() {
  const val = (document.getElementById('renameGroupInput')?.value || '').trim();
  if (!val) return;
  performGroupAdminAction('rename', '', val);
}

function addMemberToActiveGroup() {
  const uid = document.getElementById('addGroupMemberSelect')?.value;
  if (!uid) return;
  performGroupAdminAction('add-member', uid);
}

function clearGroupChatMessages() {
  if (!confirm('Sigurado ka bang buburahin ang LAHAT ng messages sa group chat na ito?')) return;
  performGroupAdminAction('clear-messages');
}

function leaveCurrentGroup() {
  if (!confirm(`Umalis sa "${activeChat.name}"?`)) return;
  performGroupAdminAction('leave');
}

socket.on('group-updated', async (updatedGrp) => {
  await loadUserGroups();
  if (activeChat && String(activeChat.id) === String(updatedGrp.groupId)) {
    const stillMember = updatedGrp.groupId === 'global' || (updatedGrp.members || []).map(String).includes(String(currentUser._id));
    if (!stillMember) {
      alert(`Inalis ka na sa group chat na "${updatedGrp.name}".`);
      closeGroupManageModal();
      await openChat('global', 'Global Messenger Room', '', '#0084ff', '');
      return;
    }
    if (updatedGrp.groupId !== 'global') {
      activeChat.name = updatedGrp.name;
      document.getElementById('headerName').textContent = updatedGrp.name;
      document.getElementById('infoName').textContent = updatedGrp.name;
      document.getElementById('headerStatus').style.display = 'block';
      document.getElementById('headerStatus').textContent = `${(updatedGrp.members || []).length} members`;
    }
    applyGroupMuteUI();
  }
});

socket.on('group-messages-cleared', ({ room }) => {
  if (activeChat && String(activeChat.id) === String(room)) {
    document.getElementById('messagesArea').innerHTML = '';
  }
});

function toggleTonePolisherBar(forceState = null) {
  const bar = document.getElementById('tonePolisherBar');
  if (!bar) return;
  const input = document.getElementById('messageInput');
  const nextShow = forceState !== null ? forceState : bar.style.display === 'none';

  if (nextShow && input && !input.value.trim()) {
    alert('Mag-type muna ng draft message bago pindutin ang ✨ AI Polisher!');
    input.focus();
    return;
  }

  bar.style.display = nextShow ? 'flex' : 'none';
}

async function polishDraftMessage(tone) {
  if (isPolishingDraft) return;
  const input = document.getElementById('messageInput');
  const bar = document.getElementById('tonePolisherBar');
  if (!input) return;

  const rawText = input.value.trim();
  if (!rawText) {
    alert('Mag-type muna ng mensahe sa input box.');
    return;
  }

  isPolishingDraft = true;
  const origPlaceholder = input.placeholder;
  input.disabled = true;
  input.value = '✨ Polishing your message...';

  try {
    const res = await fetch('/api/ai-polish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: rawText, tone })
    });
    const data = await res.json();
    input.value = (res.ok && data.polished) ? data.polished : rawText;
    if (bar) bar.style.display = 'none';
  } catch (e) {
    input.value = rawText;
    alert('Hindi ma-polish ang mensahe ngayon.');
  } finally {
    isPolishingDraft = false;
    input.disabled = false;
    input.placeholder = origPlaceholder;
    input.focus();
  }
}

function hideSmartReplies() {
  const bar = document.getElementById('smartReplyChipsBar');
  if (bar) {
    bar.style.display = 'none';
    bar.innerHTML = '';
  }
}

async function loadAndRenderSmartReplies(text, senderName) {
  const bar = document.getElementById('smartReplyChipsBar');
  if (!bar || !text || text.length > 250 || /^🤖\s*(Gemini AI:|\[AI Auto-Reply\]:)/i.test(text)) return;
  try {
    const res = await fetch('/api/ai-smart-replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, senderName })
    });
    const data = await res.json();
    const replies = Array.isArray(data.replies) ? data.replies : [];
    if (!replies.length) {
      hideSmartReplies();
      return;
    }
    bar.innerHTML = `<span style="font-size:11px; color:var(--text-sub); font-weight:700; flex-shrink:0;">✨ AI:</span>`;
    replies.forEach((replyText) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'smart-chip-btn';
      btn.textContent = replyText;
      btn.onclick = () => {
        const input = document.getElementById('messageInput');
        if (input) {
          input.value = replyText;
          hideSmartReplies();
          document.getElementById('chatForm').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      };
      bar.appendChild(btn);
    });
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = 'background:none; border:none; color:var(--text-sub); font-size:14px; cursor:pointer; margin-left:auto; padding:0 4px;';
    closeBtn.onclick = hideSmartReplies;
    bar.appendChild(closeBtn);
    bar.style.display = 'flex';
  } catch (e) {}
}

function startBubblePress(e, msgId, bubbleEl) {
  justLongPressed = false;
  clearTimeout(longPressTimer);
  longPressTimer = setTimeout(() => {
    justLongPressed = true;
    showEmojiPickerAndActionSheet(msgId, bubbleEl);
  }, 420);
}

function cancelBubblePress() {
  clearTimeout(longPressTimer);
}

function showEmojiPickerAndActionSheet(msgId, bubbleEl) {
  document.querySelectorAll('.emoji-picker-bar').forEach((el) => (el.style.display = 'none'));
  document.querySelectorAll('.msg-dropdown-menu').forEach((el) => (el.style.display = 'none'));

  const picker = document.getElementById(`picker-${msgId}`);
  if (picker && bubbleEl) {
    const rect = bubbleEl.getBoundingClientRect();
    picker.style.display = 'flex';
    if (rect.top < 125) {
      picker.style.top = `${Math.min(rect.bottom + 8, window.innerHeight - 175)}px`;
    } else {
      picker.style.top = `${rect.top - 52}px`;
    }
    const leftPos = Math.min(Math.max(12, rect.left), window.innerWidth - 275);
    picker.style.left = `${leftPos}px`;
  }

  const msgObj = messageDataStore[msgId];
  if (msgObj) {
    activeSheetMessage = msgObj;
    const sheetOverlay = document.getElementById('mediaActionSheetOverlay');
    const delBtn = document.getElementById('sheetDeleteBtn');
    if (delBtn) {
      const grp = getActiveGroupObj();
      const isGroupAdmin = grp && (grp.admins || []).map(String).includes(String(currentUser._id));
      const canDelete = String(msgObj.senderId) === String(currentUser._id) || isGroupAdmin;
      delBtn.style.opacity = canDelete ? '1' : '0.35';
      delBtn.style.pointerEvents = canDelete ? 'auto' : 'none';
    }
    if (sheetOverlay) sheetOverlay.style.display = 'flex';
  }
}

function closeMediaActionSheet() {
  const sheetOverlay = document.getElementById('mediaActionSheetOverlay');
  if (sheetOverlay) sheetOverlay.style.display = 'none';
  document.querySelectorAll('.emoji-picker-bar').forEach((el) => (el.style.display = 'none'));
}

function setReplyQuote(msgObj) {
  if (!msgObj) return;
  const previewText = msgObj.text || (msgObj.image ? '📷 Photo' : 'Message');
  activeReplyQuote = {
    msgId: String(msgObj._id || ''),
    senderName: msgObj.senderName || 'User',
    text: previewText.slice(0, 120)
  };
  const bar = document.getElementById('replyPreviewBar');
  if (bar) {
    document.getElementById('replyPreviewSender').textContent = `Replying to ${activeReplyQuote.senderName}`;
    document.getElementById('replyPreviewBody').textContent = activeReplyQuote.text;
    bar.style.display = 'flex';
  }
  document.getElementById('messageInput')?.focus();
}

function cancelReplyQuote() {
  activeReplyQuote = null;
  const bar = document.getElementById('replyPreviewBar');
  if (bar) bar.style.display = 'none';
}

async function translateMessageBubble(msgId, text) {
  const slot = document.getElementById(`trans-slot-${msgId}`);
  if (!slot || !text) return;
  const targetLang = preferredTranslateLang || 'auto';
  const labelHint = targetLang === 'auto' ? 'Translating...' : `Translating to ${targetLang}...`;
  slot.style.display = 'block';
  slot.textContent = `🌐 ${labelHint}`;
  try {
    const res = await fetch('/api/ai-translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetLang })
    });
    const data = await res.json();
    const tag = targetLang === 'auto' ? '🌐' : `🌐 (${targetLang})`;
    slot.textContent = `${tag} ${data.translation || 'Hindi maisalin.'}`;
  } catch (e) {
    slot.textContent = '🌐 Error sa pagsasalin.';
  }
}

async function handleMediaSheetAction(action) {
  const msgObj = activeSheetMessage;
  closeMediaActionSheet();
  if (!msgObj) return;
  const msgId = String(msgObj._id || '');

  if (action === 'reply') {
    setReplyQuote(msgObj);
    return;
  }

  if (action === 'translate') {
    if (!msgObj.text) {
      alert('Walang text na isasalin sa message na ito.');
      return;
    }
    await translateMessageBubble(msgId, msgObj.text);
    return;
  }

  if (action === 'forward') {
    const fwdContent = msgObj.text || (msgObj.image ? '[Shared Photo]' : '');
    if (fwdContent) openForwardModal(fwdContent);
    return;
  }

  if (action === 'save') {
    if (msgObj.image) {
      const a = document.createElement('a');
      a.href = msgObj.image;
      a.download = `messenger-photo-${Date.now()}.jpg`;
      a.click();
      return;
    }
    if (msgObj.text) {
      navigator.clipboard?.writeText(msgObj.text).then(() => {
        alert('Saved / Copied to clipboard: ' + msgObj.text);
      }).catch(() => {
        prompt('Copy link / text:', msgObj.text);
      });
    }
    return;
  }

  if (action === 'share') {
    const shareText = msgObj.text || 'Shared from Messenger App';
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Messenger App', text: shareText, url: /^https?:\/\//i.test(shareText) ? shareText : undefined });
        return;
      } catch (e) {}
    }
    navigator.clipboard?.writeText(shareText).then(() => {
      alert('Link / message copied for sharing!');
    }).catch(() => {});
    return;
  }

  if (action === 'pin') {
    if (!msgId) return;
    socket.emit('pin-message', { messageId: msgId, room: getRoomId(activeChat.id) });
    return;
  }

  if (action === 'delete') {
    const grp = getActiveGroupObj();
    const isGroupAdmin = grp && (grp.admins || []).map(String).includes(String(currentUser._id));
    if (!msgId || (String(msgObj.senderId) !== String(currentUser._id) && !isGroupAdmin)) return;
    deleteMessageConfirm(msgId);
  }
}

document.addEventListener('click', (e) => {
  if (justLongPressed) {
    justLongPressed = false;
    return;
  }
  if (!e.target.closest('.msg-bubble') && !e.target.closest('.emoji-picker-bar') && !e.target.closest('.msg-action-group') && !e.target.closest('#mediaActionSheetOverlay')) {
    document.querySelectorAll('.emoji-picker-bar').forEach((el) => (el.style.display = 'none'));
    document.querySelectorAll('.msg-dropdown-menu').forEach((el) => (el.style.display = 'none'));
  }
});

function sendReaction(e, msgId, emoji) {
  e.stopPropagation();
  closeMediaActionSheet();
  if (!msgId || !currentUser) return;
  socket.emit('react-message', {
    messageId: msgId,
    userId: String(currentUser._id),
    emoji,
    room: getRoomId(activeChat.id)
  });
}

function renderReactionsHtml(msgId, reactions) {
  if (!reactions || reactions.length === 0) return `<div id="react-box-${msgId}"></div>`;
  const uniqueEmojis = [...new Set(reactions.map((r) => r.emoji))];
  return `<div id="react-box-${msgId}"><div class="msg-reactions-pill">${uniqueEmojis.join('')} ${reactions.length > 1 ? reactions.length : ''}</div></div>`;
}

socket.on('message-reacted', ({ messageId, reactions }) => {
  const box = document.getElementById(`react-box-${messageId}`);
  if (box) {
    box.outerHTML = renderReactionsHtml(messageId, reactions);
  }
});

socket.on('message-pinned', ({ room, message }) => {
  if (room === getRoomId(activeChat.id) && message) {
    showPinnedBanner(message);
  }
});

function showPinnedBanner(msg) {
  const bar = document.getElementById('pinnedMessageBar');
  const txt = document.getElementById('pinnedMessageText');
  if (!bar || !txt || !msg) return;
  currentPinnedMsgId = String(msg._id || '');
  const label = msg.text || (msg.image ? '📷 Pinned Photo' : 'Pinned Message');
  txt.textContent = `📌 Pinned: ${label}`;
  bar.style.display = 'flex';
}

function dismissPinnedBanner() {
  const bar = document.getElementById('pinnedMessageBar');
  if (bar) bar.style.display = 'none';
}

function scrollToPinnedMessage() {
  if (!currentPinnedMsgId) return;
  const target = document.getElementById(`msg-row-${currentPinnedMsgId}`);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function getRoomId(targetId) {
  if (isGroupChatId(targetId)) return String(targetId);
  return [String(currentUser._id), String(targetId)].sort().join('_');
}

async function loadChatRelation(room) {
  try {
    const res = await fetch(`/api/chat-relation/${room}`);
    const rel = await res.json();
    currentRoomRelation = rel;
    applyChatRelationUI(rel);
  } catch (e) {
    currentRoomRelation = { status: 'accepted' };
    applyChatRelationUI(currentRoomRelation);
  }
}

function applyChatRelationUI(rel) {
  const reqBar = document.getElementById('messageRequestBar');
  const outBanner = document.getElementById('outgoingRequestBanner');
  const blockedBar = document.getElementById('blockedChatBar');
  const chatForm = document.getElementById('chatForm');
  const audioBtn = document.getElementById('audioCallHeaderBtn');
  const videoBtn = document.getElementById('videoCallHeaderBtn');
  const headerStatus = document.getElementById('headerStatus');

  if (!reqBar || !chatForm) return;

  if (isGroupChatId(activeChat.id)) {
    reqBar.style.display = 'none';
    if (outBanner) outBanner.style.display = 'none';
    if (blockedBar) blockedBar.style.display = 'none';
    applyGroupMuteUI();
    return;
  }

  document.getElementById('groupMutedBanner').style.display = 'none';

  const status = rel?.status || 'none';
  const isAccepted = status === 'accepted';
  const isBlocked = status === 'blocked';
  const isIncomingRequest = status === 'pending' && String(rel.receiverId) === String(currentUser._id);
  const isOutgoingRequest = (status === 'pending' && String(rel.requesterId) === String(currentUser._id)) || status === 'none';

  if (audioBtn) {
    audioBtn.style.opacity = isAccepted ? '1' : '0.35';
    audioBtn.title = isAccepted ? 'Voice Call' : 'Accept message request first to call';
  }
  if (videoBtn) {
    videoBtn.style.opacity = isAccepted ? '1' : '0.35';
    videoBtn.title = isAccepted ? 'Video Call' : 'Accept message request first to video call';
  }

  if (headerStatus && !isGroupChatId(activeChat.id)) {
    if (!isAccepted) {
      headerStatus.style.display = 'block';
      headerStatus.textContent = isBlocked ? 'Blocked' : 'Message Request';
    } else {
      const targetUser = allUsers.find((u) => String(u._id) === String(activeChat.id));
      const isOnline = onlineUserIds.includes(String(activeChat.id));
      headerStatus.style.display = 'block';
      if (targetUser && targetUser.isAway) {
        headerStatus.textContent = `🤖 Busy: ${targetUser.awayReason || 'Away'}`;
      } else {
        headerStatus.textContent = isOnline ? 'Active now' : 'Offline';
      }
    }
  }

  if (isBlocked) {
    reqBar.style.display = 'none';
    if (outBanner) outBanner.style.display = 'none';
    chatForm.style.display = 'none';
    if (blockedBar) {
      blockedBar.style.display = 'block';
      const iBlocked = String(rel.blockedBy) === String(currentUser._id);
      document.getElementById('blockedChatText').textContent = iBlocked
        ? `You blocked messages and calls from ${activeChat.name}.`
        : 'You cannot reply or call in this conversation.';
      document.getElementById('unblockChatBtn').style.display = iBlocked ? 'inline-block' : 'none';
    }
    return;
  }

  if (blockedBar) blockedBar.style.display = 'none';

  if (isIncomingRequest) {
    reqBar.style.display = 'block';
    if (outBanner) outBanner.style.display = 'none';
    chatForm.style.display = 'none';
    const promptEl = document.getElementById('messageRequestPromptText');
    if (promptEl) {
      promptEl.textContent = `If you accept, ${activeChat.name} will be able to call you and see information like your active status and when you've read messages.`;
    }
  } else {
    reqBar.style.display = 'none';
    chatForm.style.display = 'flex';
    if (outBanner) {
      outBanner.style.display = (status === 'pending' && isOutgoingRequest) ? 'block' : 'none';
    }
  }
}

async function handleChatRelationAction(action) {
  if (!activeChat || isGroupChatId(activeChat.id)) return;
  if (action === 'delete' && !confirm(`Delete message request from ${activeChat.name}?`)) return;
  if (action === 'block' && !confirm(`Block ${activeChat.name}? Hindi na siya makakapag-message o makakatawag sa iyo.`)) return;

  const room = getRoomId(activeChat.id);
  try {
    const res = await fetch('/api/chat-relation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        room,
        action,
        userId: String(currentUser._id),
        targetId: String(activeChat.id)
      })
    });
    const updated = await res.json();
    currentRoomRelation = updated;
    applyChatRelationUI(updated);

    if (action === 'delete') {
      document.getElementById('messagesArea').innerHTML = '';
      goBackToChats();
    } else if (action === 'accept') {
      socket.emit('mark-seen', { room, userId: currentUser._id });
    }
  } catch (e) {}
}

socket.on('chat-relation-updated', (updated) => {
  if (activeChat && !isGroupChatId(activeChat.id) && updated.room === getRoomId(activeChat.id)) {
    currentRoomRelation = updated;
    applyChatRelationUI(updated);
    fetch(`/api/messages/${updated.room}`).then((r) => r.json()).then(renderMessages);
  }
});

async function openChat(id, name, avatar, color, statusText) {
  activeChat = { id: String(id), name, avatar, color }; window._roomCache = window._roomCache || {}; const _cRoom = getRoomId(id); if (window._roomCache[_cRoom]) { renderMessages(window._roomCache[_cRoom]); } else { document.getElementById('messagesArea').innerHTML = ''; }
  const _msgBox = document.getElementById('messagesArea'); if (_msgBox) _msgBox.innerHTML = '';
  Object.keys(messageDataStore).forEach((k) => delete messageDataStore[k]);
  cancelReplyQuote();
  hideSmartReplies();
  toggleTonePolisherBar(false);
  dismissPinnedBanner();
  document.body.classList.add('mobile-chat-open');

  document.querySelectorAll('.chat-item').forEach((el) => el.classList.remove('active'));
  const activeItem = document.getElementById(id === 'global' ? 'item-global' : `item-${id}`);
  if (activeItem) activeItem.classList.add('active');

  const isGlobal = id === 'global';
  const isCustomGroup = String(id).startsWith('group_');
  const isGroup = isGlobal || isCustomGroup;

  document.getElementById('globeBarWrap').style.display = isGlobal ? 'flex' : 'none';
  document.getElementById('groupManageHeaderBtn').style.display = isGroup ? 'inline-flex' : 'none';
  document.getElementById('privateCallBtns').style.display = isGroup ? 'none' : 'flex';
  document.getElementById('headerAvatar').style.display = isGlobal ? 'none' : 'flex';
  document.getElementById('infoAvatar').style.display = isGlobal ? 'none' : 'flex';

  if (isGlobal) {
    currentRoomRelation = { status: 'accepted' };
    applyChatRelationUI(currentRoomRelation);
    const badge = document.getElementById('badge-global');
    if (badge) badge.style.display = 'none';
    const onlineCount = Math.max(1, onlineUserIds.length);
    const headerNameEl = document.getElementById('headerName');
    if (onlineCount >= 2) {
      headerNameEl.innerHTML = `<span style="color:#76ff03; text-shadow:0 0 10px rgba(118,255,3,0.9); font-weight:700;">● ${onlineCount} Online</span>`;
    } else {
      headerNameEl.textContent = `● ${onlineCount} Online`;
    }
    document.getElementById('headerStatus').style.display = 'none';
    document.getElementById('infoName').textContent = 'Global Messenger Room';
    document.getElementById('infoDesc').textContent = 'Lahat ng online ay kasali sa room na ito.';
    applyRoomThemeToUI({ bubbleColor: '#0084ff', bgStyle: '', bgImage: '', customHtml: '', aiPrompt: '', effectType: '', effectEmoji: '', ringtone: 'classic', ringtoneAudio: '' });
  } else if (isCustomGroup) {
    currentRoomRelation = { status: 'accepted' };
    applyChatRelationUI(currentRoomRelation);
    const grp = getActiveGroupObj();
    renderAvatarElement(document.getElementById('headerAvatar'), name, '', color || '#0084ff');
    renderAvatarElement(document.getElementById('infoAvatar'), name, '', color || '#0084ff');
    document.getElementById('headerName').textContent = grp ? grp.name : name;
    document.getElementById('headerStatus').style.display = 'block';
    document.getElementById('headerStatus').textContent = `${(grp?.members || []).length} members • Tap 🛡️ to manage`;
    document.getElementById('infoName').textContent = grp ? grp.name : name;
    document.getElementById('infoDesc').textContent = 'Custom Group Chat • Tap 🛡️ sa header para mag-manage ng members at admins.';
    applyRoomThemeToUI({ bubbleColor: color || '#0084ff', bgStyle: '', bgImage: '', customHtml: '', aiPrompt: '', effectType: '', effectEmoji: '', ringtone: 'classic', ringtoneAudio: '' });
  } else {
    renderAvatarElement(document.getElementById('headerAvatar'), name, avatar, color);
    renderAvatarElement(document.getElementById('infoAvatar'), name, avatar, color);
    document.getElementById('headerName').textContent = name;
    document.getElementById('infoName').textContent = name;
    await loadChatRelation(getRoomId(id));
    await loadRoomTheme(getRoomId(id));
  }

  const room = getRoomId(id);
  const res = await fetch(`/api/messages/${room}`);
  const messages = await res.json();
  if (String(activeChat.id) !== String(id)) return;
  if (room !== getRoomId(activeChat.id)) return; renderMessages(messages);
  if (isGroup || currentRoomRelation.status === 'accepted') {
    socket.emit('mark-seen', { room, userId: currentUser._id });
  }
}

function renderMessages(messages) { try { if (activeChat && Array.isArray(messages)) { window._roomCache = window._roomCache || {}; window._roomCache[getRoomId(activeChat.id)] = messages; } } catch(e) {}
  const area = document.getElementById('messagesArea');
  area.innerHTML = '';
  const _v85Room = getRoomId(activeChat.id), _v85Me = String(currentUser?._id || ''), _v85To = String(activeChat?.id || '');
  messages = (Array.isArray(messages) ? messages : []).filter((m) => m && (isGroupChatId(_v85To) ? String(m.room || m.receiverId || '') === _v85To : ((String(m.senderId || '') === _v85Me && String(m.receiverId || '') === _v85To) || (String(m.senderId || '') === _v85To && String(m.receiverId || '') === _v85Me))));

  if (!isGroupChatId(activeChat.id) && currentRoomRelation.status !== 'accepted') {
    const intro = document.createElement('div');
    intro.style.cssText = 'text-align:center; padding:22px 16px 18px; display:flex; flex-direction:column; align-items:center; gap:6px;';
    const avatarHtml = activeChat.avatar
      ? `<img src="${activeChat.avatar}" style="width:76px; height:76px; border-radius:50%; object-fit:cover;">`
      : `<div style="width:76px; height:76px; border-radius:50%; background:${activeChat.color}; color:#fff; font-size:30px; font-weight:700; display:flex; align-items:center; justify-content:center;">${activeChat.name.charAt(0).toUpperCase()}</div>`;
    intro.innerHTML = `
      ${avatarHtml}
      <h3 style="font-size:18px; margin-top:4px;">${activeChat.name}</h3>
      <p style="font-size:12px; color:var(--text-sub);">You're not connected yet • Calls are disabled until accepted</p>
    `;
    area.appendChild(intro);
  }

  let latestPinned = null;
  messages.forEach((msg) => {
    if (msg.pinned) latestPinned = msg;
    appendMessageToUI(msg);
  });
  if (latestPinned) showPinnedBanner(latestPinned);
  area.scrollTop = area.scrollHeight;
}

function toggleMsgActions(msgId) {
  if (justLongPressed) return;
  document.querySelectorAll('.emoji-picker-bar').forEach((el) => (el.style.display = 'none'));
  document.querySelectorAll('.msg-action-group').forEach((el) => {
    if (el.id !== `actions-${msgId}`) el.style.display = 'none';
  });
  document.querySelectorAll('.msg-dropdown-menu').forEach((el) => (el.style.display = 'none'));
  const target = document.getElementById(`actions-${msgId}`);
  if (target) {
    target.style.display = target.style.display === 'flex' ? 'none' : 'flex';
  }
}

function toggleThreeDotsMenu(e, msgId) {
  e.stopPropagation();
  const menu = document.getElementById(`menu-${msgId}`);
  document.querySelectorAll('.msg-dropdown-menu').forEach((el) => {
    if (el.id !== `menu-${msgId}`) el.style.display = 'none';
  });
  if (menu) {
    menu.style.display = menu.style.display === 'flex' ? 'none' : 'flex';
  }
}

function copyMessageText(msgId) {
  document.querySelectorAll('.msg-dropdown-menu').forEach((el) => (el.style.display = 'none'));
  const msgObj = messageDataStore[msgId];
  const text = msgObj?.text || document.getElementById(`bubble-text-${msgId}`)?.textContent.trim() || '';
  if (!text) return;
  navigator.clipboard?.writeText(text).then(() => {
    alert('Copied: ' + text);
  }).catch(() => {
    prompt('Copy text:', text);
  });
}

function editMessagePrompt(msgId) {
  document.querySelectorAll('.msg-dropdown-menu').forEach((el) => (el.style.display = 'none'));
  const bubble = document.getElementById(`bubble-text-${msgId}`);
  const currentText = messageDataStore[msgId]?.text || (bubble ? bubble.textContent : '');
  const updated = prompt('Edit message:', currentText);
  if (updated !== null && updated.trim() !== '' && updated.trim() !== currentText) {
    socket.emit('edit-message', {
      messageId: msgId,
      newText: updated.trim(),
      room: getRoomId(activeChat.id)
    });
  }
}

function deleteMessageConfirm(msgId) {
  document.querySelectorAll('.msg-dropdown-menu').forEach((el) => (el.style.display = 'none'));
  if (!msgId) return;
  socket.emit('delete-message', { messageId: msgId, room: getRoomId(activeChat.id) });
}

socket.on('message-edited', ({ messageId, newText }) => {
  if (messageDataStore[messageId]) messageDataStore[messageId].text = newText;
  const txtEl = document.getElementById(`msg-txt-${messageId}`);
  if (txtEl) {
    txtEl.textContent = newText;
    txtEl.style.display = 'block';
  }
});
function formatTextWithLinks(escapedText, hideRawUrls = false) {
  return escapedText.replace(/(https?:\/\/[^\s<]+)/g, (url) => {
    if (hideRawUrls) return '';
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="color:inherit; text-decoration:underline; word-break:break-all; font-weight:600;">${url}</a>`;
  }).trim();
}

function startInlineYtEmbed(containerId, videoId) {
  if (justLongPressed) return;
  const box = document.getElementById(containerId);
  if (!box) return;
  const ytEmbedHost = ['www', 'youtube-nocookie', 'com'].join('.');
  const embedSrc = 'https://' + ytEmbedHost + '/embed/' + videoId + '?autoplay=1&rel=0';
  box.innerHTML = `<iframe width="100%" height="155" src="${embedSrc}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen style="display:block;"></iframe>`;
}

async function hydrateLinkPreviewCard(cardId, url, textBoxId) {
  const cardEl = document.getElementById(cardId);
  const textBoxEl = document.getElementById(textBoxId);
  if (!cardEl) return;

  const mapMatch = url.match(/google\.com(?:\/maps\?q=)?([-0-9.]+),([-0-9.]+)/i);
  if (mapMatch) {
    const lat = mapMatch[1];
    const lng = mapMatch[2];
    if (textBoxEl && !textBoxEl.textContent.trim()) textBoxEl.style.display = 'none';
    const gMapBase = 'https://' + ['www', 'google', 'com'].join('.') + `/maps?q=${lat},${lng}`;
    const gMapEmbed = `${gMapBase}&z=16&output=embed`;
    cardEl.innerHTML = `
      <div onclick="event.stopPropagation()" style="border-radius:12px; overflow:hidden; background:rgba(0,0,0,0.28); width:255px; max-width:100%; border:1px solid rgba(255,255,255,0.2);">
        <iframe width="100%" height="155" frameborder="0" style="border:0; display:block;" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${gMapEmbed}"></iframe>
        <a href="${gMapBase}" target="_blank" rel="noopener noreferrer" onclick="if(justLongPressed){event.preventDefault();return;} event.stopPropagation();" style="display:flex; align-items:center; justify-content:space-between; padding:8px 10px; text-decoration:none; color:inherit; font-size:12px; font-weight:700;">
          <span>📍 Live GPS Map</span>
          <span style="opacity:0.85; font-size:11px;">Open Map ↗</span>
        </a>
      </div>
    `;
    return;
  }

  const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  const videoId = ytMatch ? ytMatch[1] : null;
  const ytHost = ['i', 'ytimg', 'com'].join('.');
  const fallbackYtThumb = videoId ? ('https://' + ytHost + '/vi/' + videoId + '/hqdefault.jpg') : '';

  if (videoId) {
    if (textBoxEl && !textBoxEl.textContent.trim()) textBoxEl.style.display = 'none';
    const boxId = `yt-box-${videoId}-${Math.floor(Math.random() * 10000)}`;
    cardEl.innerHTML = `
      <div style="border-radius:12px; overflow:hidden; background:rgba(0,0,0,0.28); width:250px; max-width:100%; border:1px solid rgba(255,255,255,0.18);">
        <div id="${boxId}" onclick="event.stopPropagation(); startInlineYtEmbed('${boxId}', '${videoId}')" style="position:relative; cursor:pointer; width:100%; height:142px; background:#000;">
          <img id="img-${cardId}" src="${fallbackYtThumb}" style="width:100%; height:100%; object-fit:cover; display:block;">
          <div style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,0.22);">
            <div style="width:48px; height:34px; border-radius:9px; background:#ff0000; color:#fff; display:flex; align-items:center; justify-content:center; font-size:17px; box-shadow:0 4px 12px rgba(0,0,0,0.5);">▶</div>
          </div>
        </div>
        <a href="${url}" target="_blank" rel="noopener noreferrer" onclick="if(justLongPressed){event.preventDefault();return;} event.stopPropagation();" style="display:block; padding:8px 10px; text-decoration:none; color:inherit;">
          <div style="font-size:10px; opacity:0.8; font-weight:700; letter-spacing:0.3px;">YOUTUBE</div>
          <div id="title-${cardId}" style="font-size:12.5px; font-weight:700; line-height:1.28; margin-top:2px;">Loading video info...</div>
          <div id="desc-${cardId}" style="font-size:11px; opacity:0.82; margin-top:2px;"></div>
        </a>
      </div>
    `;
  }

  try {
    const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
    const data = await res.json();

    if (videoId) {
      const titleEl = document.getElementById(`title-${cardId}`);
      const descEl = document.getElementById(`desc-${cardId}`);
      const imgEl = document.getElementById(`img-${cardId}`);
      if (titleEl) titleEl.textContent = data.title || 'YouTube Video';
      if (descEl && data.description) descEl.textContent = data.description;
      if (imgEl && data.image) imgEl.src = data.image;
      return;
    }

    if (!data.title && !data.image) {
      if (textBoxEl) {
        textBoxEl.innerHTML = `<a href="${url}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="color:inherit; text-decoration:underline; word-break:break-all; font-weight:600;">${url}</a>`;
        textBoxEl.style.display = 'block';
      }
      return;
    }

    if (textBoxEl && !textBoxEl.textContent.trim()) textBoxEl.style.display = 'none';

    const safeTitle = (data.title || data.siteName || url).replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeDesc = (data.description || '').slice(0, 95).replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const imgHtml = data.image
      ? `<img src="${data.image}" style="width:100%; max-height:140px; object-fit:cover; display:block;" onerror="this.style.display='none'">`
      : '';

    cardEl.innerHTML = `
      <a href="${url}" target="_blank" rel="noopener noreferrer" onclick="if(justLongPressed){event.preventDefault();return;} event.stopPropagation();" style="display:block; border-radius:12px; overflow:hidden; background:rgba(0,0,0,0.22); text-decoration:none; color:inherit; border:1px solid rgba(255,255,255,0.16); width:250px; max-width:100%;">
        ${imgHtml}
        <div style="padding:8px 10px;">
          <div style="font-size:10px; opacity:0.78; text-transform:uppercase; font-weight:700;">${data.siteName || ''}</div>
          <div style="font-size:12.5px; font-weight:700; line-height:1.25; margin-top:2px;">${safeTitle}</div>
          ${safeDesc ? `<div style="font-size:11px; opacity:0.85; margin-top:3px; line-height:1.25;">${safeDesc}...</div>` : ''}
        </div>
      </a>
    `;
  } catch (e) {
    if (videoId) {
      const titleEl = document.getElementById(`title-${cardId}`);
      if (titleEl) titleEl.textContent = 'YouTube Video';
    } else if (textBoxEl) {
      textBoxEl.innerHTML = `<a href="${url}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="color:inherit; text-decoration:underline; word-break:break-all; font-weight:600;">${url}</a>`;
      textBoxEl.style.display = 'block';
    }
  }
}

function formatMessageTime(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const isToday = d.toLocaleDateString('en-PH', { timeZone: 'Asia/Manila' }) === now.toLocaleDateString('en-PH', { timeZone: 'Asia/Manila' });
  const timeStr = d.toLocaleTimeString('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', hour12: true });
  if (isToday) return timeStr;
  const dateStr = d.toLocaleDateString('en-US', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric' });
  return `${dateStr}, ${timeStr}`;
}

function appendMessageToUI(msg) {
  if (!msg || !activeChat || !currentUser) return;
  const _me = String(currentUser._id || ''), _to = String(activeChat.id || '');
  if (!isGroupChatId(_to)) {
    const _s = String(msg.senderId || ''), _r = String(msg.receiverId || '');
    if (!((_s === _me && _r === _to) || (_s === _to && _r === _me))) return;
  } else if (String(msg.room || msg.receiverId || '') !== _to) { return; }
  const area = document.getElementById('messagesArea');
  const isMe = String(msg.senderId) === String(currentUser._id);
  const msgId = String(msg._id || Date.now() + Math.random());
  messageDataStore[msgId] = { ...msg, _id: msgId };

  const row = document.createElement('div');
  row.className = `msg-row ${isMe ? 'me' : 'them'}`;
  row.id = `msg-row-${msgId}`;
  row.style.cssText = `display:flex; flex-direction:column; align-items:${isMe ? 'flex-end' : 'flex-start'}; margin-bottom:14px; position:relative;`;

  const senderLabel = (!isMe && isGroupChatId(activeChat.id))
    ? `<small style="font-size:11px; color:var(--text-sub); margin-bottom:2px;">${msg.senderName}</small>`
    : '';

  const replyQuoteHtml = msg.replyTo && msg.replyTo.text
    ? `<div style="font-size:11px; opacity:0.85; background:rgba(0,0,0,0.2); border-left:3px solid #fff; padding:4px 8px; border-radius:6px; margin-bottom:5px;">
         <strong>${(msg.replyTo.senderName || 'User').replace(/</g, '&lt;')}</strong><br>
         <span>${(msg.replyTo.text || '').replace(/</g, '&lt;')}</span>
       </div>`
    : '';

  const seenUsers = (msg.seenBy || []).filter((uid) => String(uid) !== String(currentUser._id));
  const seenHtml = isMe && seenUsers.length > 0 && (isGroupChatId(activeChat.id) || currentRoomRelation.status === 'accepted')
    ? `<div style="display:flex; gap:3px; margin-top:3px;">${seenUsers.map((uid) => {
        const u = allUsers.find((x) => String(x._id) === String(uid));
        if (!u) return '';
        return u.avatar
          ? `<img src="${u.avatar}" title="Seen by ${u.name}" style="width:14px;height:14px;border-radius:50%;object-fit:cover;">`
          : `<span title="Seen by ${u.name}" style="width:14px;height:14px;border-radius:50%;background:${u.color};color:#fff;font-size:9px;display:inline-flex;align-items:center;justify-content:center;">${u.name.charAt(0)}</span>`;
      }).join('')}</div>`
    : '';

  const hasPoll = Boolean(msg.poll && msg.poll.question && Array.isArray(msg.poll.options));
  const pollHtml = hasPoll ? renderPollHtml(msgId, msg.poll) : '';

  const safeText = hasPoll ? '' : (msg.text || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const firstUrlMatch = hasPoll ? null : (msg.text || '').match(/(https?:\/\/[^\s]+)/i);
  const linkedTextHtml = formatTextWithLinks(safeText, Boolean(firstUrlMatch));
  const textBoxId = `msg-txt-${msgId}`;
  const textSpanHtml = `<div id="${textBoxId}" style="${linkedTextHtml ? 'margin-bottom:' + (firstUrlMatch ? '8px;' : '0;') : 'display:none;'}">${linkedTextHtml}</div>`;
  const linkCardId = firstUrlMatch ? `link-card-${msgId}` : '';
  const linkCardSlot = linkCardId ? `<div id="${linkCardId}"></div>` : '';
  const translationSlot = `<div id="trans-slot-${msgId}" style="display:none; margin-top:6px; padding-top:5px; border-top:1px dashed rgba(255,255,255,0.35); font-size:12.5px; opacity:0.95; font-style:italic;"></div>`;

  const escapedForAttr = (msg.text || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');

  const imageHtml = msg.image
    ? `<img src="${msg.image}" onclick="if(justLongPressed)return; event.stopPropagation(); openChatPhotoModal('${msg.image}')" style="max-width:220px; max-height:260px; border-radius:14px; display:block; margin-bottom:${safeText ? '6px' : '0'}; cursor:zoom-in;">`
    : '';

  const grp = getActiveGroupObj();
  const isGroupAdmin = grp && (grp.admins || []).map(String).includes(String(currentUser._id));
  const editItem = (isMe && !hasPoll)
    ? `<button type="button" onclick="editMessagePrompt('${msgId}')" style="background:none; border:none; color:var(--text-main, #e4e6eb); padding:9px 14px; text-align:left; cursor:pointer; font-size:13px; width:100%;">✏️ Edit</button>`
    : '';
  const deleteItem = (isMe || isGroupAdmin)
    ? `<button type="button" onclick="deleteMessageConfirm('${msgId}')" style="background:none; border:none; color:#e41e3f; padding:9px 14px; text-align:left; cursor:pointer; font-size:13px; width:100%;">🗑️ Delete</button>`
    : '';

  const threeDotsBlock = `
    <button type="button" class="dots-btn" onclick="toggleThreeDotsMenu(event, '${msgId}')" title="More">⋮</button>
    <div id="menu-${msgId}" class="msg-dropdown-menu" style="display:none; flex-direction:column; position:absolute; top:34px; ${isMe ? 'right:0;' : 'left:0;'} background:var(--bg-panel, #242526); border:1px solid rgba(255,255,255,0.18); border-radius:10px; box-shadow:0 6px 16px rgba(0,0,0,0.4); z-index:200; min-width:115px; overflow:hidden;">
      <button type="button" onclick="copyMessageText('${msgId}')" style="background:none; border:none; color:var(--text-main, #e4e6eb); padding:9px 14px; text-align:left; cursor:pointer; font-size:13px; width:100%;">📋 Copy</button>
      ${editItem}
      ${deleteItem}
    </div>
  `;

  const emojis = ['❤️', '😆', '😮', '😢', '😠', '👍'];
  const pickerHtml = `
    <div id="picker-${msgId}" class="emoji-picker-bar" onclick="event.stopPropagation()">
      ${emojis.map((em) => `<button type="button" onclick="sendReaction(event, '${msgId}', '${em}')">${em}</button>`).join('')}
    </div>
  `;

  row.innerHTML = `
    ${senderLabel}
    <div style="display:flex; align-items:center; gap:6px; flex-direction:${isMe ? 'row-reverse' : 'row'}; position:relative;">
      ${pickerHtml}
      <div id="bubble-text-${msgId}" class="msg-bubble"
        onclick="toggleMsgActions('${msgId}')"
        onmousedown="startBubblePress(event, '${msgId}', this)"
        onmouseup="cancelBubblePress()"
        onmouseleave="cancelBubblePress()"
        ontouchstart="startBubblePress(event, '${msgId}', this)"
        ontouchend="cancelBubblePress()"
        oncontextmenu="event.preventDefault(); showEmojiPickerAndActionSheet('${msgId}', this);"
        style="cursor:pointer;">${replyQuoteHtml}${pollHtml}${imageHtml}${textSpanHtml}${linkCardSlot}${translationSlot}</div>
      <span style="font-size:10px; opacity:0.65; color:var(--text-sub); white-space:nowrap; align-self:flex-end; margin-bottom:2px;">${formatMessageTime(msg.createdAt)}</span>
      <div id="actions-${msgId}" class="msg-action-group" style="display:none; align-items:center; gap:4px; position:relative;">
        <button type="button" class="dots-btn" onclick="openForwardModal('${escapedForAttr}')" title="Forward">↪</button>
        ${threeDotsBlock}
      </div>
    </div>
    ${renderReactionsHtml(msgId, msg.reactions)}
    ${seenHtml}
  `;
  const typingEl = area.querySelector('[id^="typing-"]');
  if (typingEl) area.insertBefore(row, typingEl);
  else area.appendChild(row);
  area.scrollTop = area.scrollHeight;

  if (linkCardId && firstUrlMatch) {
    hydrateLinkPreviewCard(linkCardId, firstUrlMatch[1], textBoxId);
  }
}

document.getElementById('chatForm').onsubmit = async function(e) {
  e.preventDefault();
  if (isPolishingDraft) return;
  const input = document.getElementById('messageInput');
  const text = input.value.trim();
  if (!text) return;

  if (!currentUser || !currentUser._id) {
    alert('Mag-log out at mag-log in ulit para gumana ang chat.');
    return;
  }

  if (isCurrentlyTyping) {
    isCurrentlyTyping = false;
    clearTimeout(typingTimeout);
    socket.emit('stop-typing', { senderId: currentUser._id, receiverId: activeChat.id });
  }

  const payload = {
    senderId: String(currentUser._id),
    senderName: currentUser.name,
    senderAvatar: currentUser.avatar || '',
    senderColor: currentUser.color || '#0084ff',
    receiverId: String(activeChat.id),
    text,
    replyTo: activeReplyQuote || undefined
  };

  input.value = '';
  cancelReplyQuote();
  hideSmartReplies();
  toggleTonePolisherBar(false);

  try {
    fetch('/api/push/notify-message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => {});
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.status === 403) {
      const errData = await res.json();
      alert(errData.error || 'Action not allowed.');
      return;
    }
    if (!res.ok) {
      socket.emit('send-message', payload);
    }
    if (!isGroupChatId(activeChat.id) && currentRoomRelation.status === 'none') {
      await loadChatRelation(getRoomId(activeChat.id));
    }
  } catch (err) {
    socket.emit('send-message', payload);
  }
};

function openChatPhotoModal(imgSrc) {
  document.getElementById('photoViewerTitle').textContent = 'Shared Photo';
  document.getElementById('photoViewerBody').innerHTML = `<img src="${imgSrc}" style="max-width:100%; max-height:420px; border-radius:12px;">`;
  document.getElementById('photoChangeBtn').style.display = 'none';
  document.getElementById('photoViewerOverlay').style.display = 'flex';
}

document.getElementById('chatImageInput')?.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file || !currentUser) return;
  e.target.value = '';

  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      const maxSize = 1200;
      let w = img.width;
      let h = img.height;
      if (w > maxSize || h > maxSize) {
        if (w > h) { h = Math.round((h * maxSize) / w); w = maxSize; }
        else { w = Math.round((w * maxSize) / h); h = maxSize; }
      }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const compressedPhoto = canvas.toDataURL('image/jpeg', 0.85);

      const payload = {
        senderId: String(currentUser._id),
        senderName: currentUser.name,
        senderAvatar: currentUser.avatar || '',
        senderColor: currentUser.color || '#0084ff',
        receiverId: String(activeChat.id),
        text: '',
        image: compressedPhoto
      };

      try {
        const res = await fetch('/api/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.status === 403) {
          const errData = await res.json();
          alert(errData.error || 'Action not allowed.');
        }
      } catch (err) {
        socket.emit('send-message', payload);
      }
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

function updateLiveGpsUI() {
  const btn = document.getElementById('shareGpsBtn');
  const txt = document.getElementById('liveGpsStatusText');
  if (!btn || !txt) return;

  if (liveGpsEnabled) {
    btn.textContent = '🟢 GPS Live';
    btn.style.background = '#00c853';
    btn.style.color = '#000';
    txt.textContent = currentUser?.awayLocationText
      ? `📍 Live: ${currentUser.awayLocationText}`
      : '📡 Kinukuha ang eksaktong GPS location...';
  } else {
    btn.textContent = '📡 Enable GPS';
    btn.style.background = '#0084ff';
    btn.style.color = '#fff';
    txt.textContent = "GPS Off — Hindi magsasabi ng lugar ang secretary hangga't naka-off ito.";
  }
}

function stopLiveGpsWatcher() {
  if (gpsWatchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(gpsWatchId);
    gpsWatchId = null;
  }
  liveGpsEnabled = false;
  latestGpsData = null;
  localStorage.removeItem('liveGpsEnabled');
  updateLiveGpsUI();
}

function startLiveGpsWatcher() {
  if (!navigator.geolocation) return;
  if (gpsWatchId !== null) {
    navigator.geolocation.clearWatch(gpsWatchId);
    gpsWatchId = null;
  }

  liveGpsEnabled = true;
  localStorage.setItem('liveGpsEnabled', 'true');
  updateLiveGpsUI();

  let lastSentAt = 0;
  gpsWatchId = navigator.geolocation.watchPosition(
    async (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const speedMs = pos.coords.speed;
      const speedKmh = (typeof speedMs === 'number' && !isNaN(speedMs)) ? Math.round(speedMs * 3.6) : null;
      latestGpsData = { lat, lng, speedKmh };

      if (Date.now() - lastSentAt < 10000) return;
      lastSentAt = Date.now();

      try {
        const res = await fetch('/api/away-location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: String(currentUser._id),
            lat,
            lng,
            speedKmh
          })
        });
        const data = await res.json();
        if (res.ok && data.locationSummary) {
          currentUser.awayLocationText = data.locationSummary;
          localStorage.setItem('messengerUser', JSON.stringify(currentUser));
          updateLiveGpsUI();
        }
      } catch (e) {}
    },
    (err) => {
      console.warn('GPS signal wait:', err.message);
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
  );
}

function toggleLiveGpsSharing() {
  if (liveGpsEnabled) {
    stopLiveGpsWatcher();
    if (currentUser && currentUser._id) {
      fetch('/api/away-location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: String(currentUser._id), clearGps: true })
      }).catch(() => {});
    }
    return;
  }

  if (!navigator.geolocation) {
    alert('Hindi suportado ng browser na ito ang GPS location.');
    return;
  }

  startLiveGpsWatcher();
}

function updateAwayModeUI() {
  const badge = document.getElementById('awayStatusBadge');
  const offBtn = document.getElementById('turnOffAwayBtn');
  const cdSel = document.getElementById('awayCooldownSelect');
  const secInp = document.getElementById('secretaryNameInput');
  if (cdSel && currentUser && currentUser.awayCooldownMs !== undefined) {
    cdSel.value = String(currentUser.awayCooldownMs);
  }
  if (secInp && currentUser) {
    secInp.value = currentUser.secretaryName || '';
  }
  updateLiveGpsUI();
  if (!badge || !offBtn || !currentUser) return;

  if (currentUser.isAway) {
    badge.textContent = `ON: ${currentUser.awayReason || 'Busy'}`;
    badge.classList.add('active');
    offBtn.style.display = 'block';
  } else {
    badge.textContent = 'OFF';
    badge.classList.remove('active');
    offBtn.style.display = 'none';
  }
}

function updateSecretaryNameSetting(nameVal) {
  if (!currentUser) return;
  currentUser.secretaryName = String(nameVal || '').trim();
  localStorage.setItem('messengerUser', JSON.stringify(currentUser));
  if (currentUser.isAway) {
    setAwayModeOnServer(true, currentUser.awayReason || 'Busy', false);
  }
}

function updateAwayCooldownSetting(msValue) {
  if (!currentUser) return;
  currentUser.awayCooldownMs = Number(msValue);
  localStorage.setItem('messengerUser', JSON.stringify(currentUser));
  if (currentUser.isAway) {
    setAwayModeOnServer(true, currentUser.awayReason || 'Busy', false);
  }
}

async function setAwayModeOnServer(isAway, awayReason, showAlert = true) {
  if (!currentUser || !currentUser._id) return;
  const selectedCooldown = Number(document.getElementById('awayCooldownSelect')?.value ?? currentUser.awayCooldownMs ?? 600000);
  const secName = (document.getElementById('secretaryNameInput')?.value ?? currentUser.secretaryName ?? '').trim();
  if (!isAway) stopLiveGpsWatcher();

  try {
    const res = await fetch('/api/away-mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: String(currentUser._id),
        isAway,
        awayReason,
        awayCooldownMs: selectedCooldown,
        secretaryName: secName,
        gps: isAway ? latestGpsData : null
      })
    });
    const data = await res.json();
    if (res.ok) {
      currentUser.isAway = data.isAway;
      currentUser.awayReason = data.awayReason;
      currentUser.awayCooldownMs = data.awayCooldownMs ?? selectedCooldown;
      currentUser.secretaryName = data.secretaryName ?? secName;
      currentUser.awayLocationText = data.awayLocationText || '';
      localStorage.setItem('messengerUser', JSON.stringify(currentUser));
      updateAwayModeUI();
      if (isAway && showAlert) {
        const label = currentUser.secretaryName ? ` (${currentUser.secretaryName})` : '';
        alert(`✅ Away Mode ON${label}: "${data.awayReason}"`);
      }
    }
  } catch (e) {
    alert('Hindi ma-update ang Away Mode status.');
  }
}

function activatePresetAway(reasonText) {
  setAwayModeOnServer(true, reasonText);
}

function activateCustomAway() {
  const input = document.getElementById('customAwayReasonInput');
  const val = input ? input.value.trim() : '';
  if (!val) {
    alert('Mag-type muna ng reason bago pindutin ang Set.');
    return;
  }
  setAwayModeOnServer(true, val);
  input.value = '';
}

function disableAwayMode() {
  setAwayModeOnServer(false, '');
}

socket.on('user-away-updated', ({ userId, isAway, awayReason }) => {
  const u = allUsers.find((x) => String(x._id) === String(userId));
  if (u) {
    u.isAway = Boolean(isAway);
    u.awayReason = awayReason || '';
  }
  renderUsersList();

  if (activeChat && String(activeChat.id) === String(userId)) {
    applyChatRelationUI(currentRoomRelation);
  }

  if (currentUser && String(userId) === String(currentUser._id)) {
    updateAwayModeUI();
  }
});

function openSettingsModal() {
  const modal = document.getElementById('settingsOverlay');
  if (!modal) return;
  modal.style.display = 'flex';

  const langSel = document.getElementById('preferredTranslateLangSelect');
  if (langSel) langSel.value = preferredTranslateLang || 'auto';

  updateAwayModeUI();

  const isCreator = currentUser && (currentUser.email || '').toLowerCase().trim() === ADMIN_EMAIL;
  const adminSec = document.getElementById('adminModerationSection');
  if (adminSec) {
    adminSec.style.display = isCreator ? 'block' : 'none';
    if (isCreator) renderAdminUsersList();
  }
}

function closeSettingsModal() {
  const modal = document.getElementById('settingsOverlay');
  if (modal) modal.style.display = 'none';
}

function renderAdminUsersList() {
  const listEl = document.getElementById('adminUsersList');
  if (!listEl) return;
  listEl.innerHTML = '';

  allUsers.forEach((u) => {
    if ((u.email || '').toLowerCase().trim() === ADMIN_EMAIL) return;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:8px 10px; background:var(--bg-input); border-radius:10px;';
    row.innerHTML = `
      <div style="overflow:hidden; padding-right:8px;">
        <div style="font-size:13px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${u.name}</div>
        <div style="font-size:11px; color:var(--text-sub); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${u.email || ''}</div>
      </div>
      <button type="button" onclick="removeUserAsAdmin('${u._id}', '${u.name.replace(/'/g, "\\'")}')" style="background:#e41e3f; color:#fff; border:none; padding:5px 10px; border-radius:8px; font-size:12px; font-weight:600; cursor:pointer; flex-shrink:0;">Remove</button>
    `;
    listEl.appendChild(row);
  });
}

async function removeUserAsAdmin(targetId, targetName) {
  if (!confirm(`Sigurado ka bang aalisin ang user na si "${targetName}" sa app?`)) return;
  try {
    const res = await fetch(`/api/admin/users/${targetId}`, {
      method: 'DELETE',
      headers: { 'x-admin-email': currentUser.email }
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Hindi maalis ang user.');
      return;
    }
    await loadUsers();
    renderAdminUsersList();
    alert(`Naalis na si ${targetName}.`);
  } catch (err) {
    alert('Error sa pag-remove ng user.');
  }
}

function exportCurrentChatTxt() {
  const bubbles = document.querySelectorAll('#messagesArea .msg-row');
  if (!bubbles.length) {
    alert('Walang messages sa chat na ito.');
    return;
  }
  const lines = [`Chat Export: ${activeChat.name}`, `Date: ${new Date().toLocaleString()}`, '----------------------------------------'];
  bubbles.forEach((row) => {
    const isMe = row.classList.contains('me');
    const sender = isMe ? currentUser.name : (row.querySelector('small')?.textContent || activeChat.name);
    const msgEl = row.querySelector('.msg-bubble');
    const txt = msgEl ? msgEl.textContent.trim() : '';
    const hasImg = msgEl && msgEl.querySelector('img') ? '[Photo] ' : '';
    lines.push(`${sender}: ${hasImg}${txt}`);
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `chat-${activeChat.name.replace(/\s+/g, '_')}.txt`;
  a.click();
}
function openPrivateSettings() {
  if (!activeChat || isGroupChatId(activeChat.id)) return;
  document.getElementById('aiEffectPromptInput').value = currentRoomTheme.aiPrompt || '';

  const sel = document.getElementById('ringtonePresetSelect');
  const opt = document.getElementById('customRingtoneOption');
  if (sel) {
    if (currentRoomTheme.ringtone === 'custom' && currentRoomTheme.ringtoneAudio) {
      if (opt) opt.disabled = false;
      sel.value = 'custom';
    } else {
      if (opt) opt.disabled = !currentRoomTheme.ringtoneAudio;
      sel.value = currentRoomTheme.ringtone || 'classic';
    }
  }
  document.getElementById('privateSettingsOverlay').style.display = 'flex';
}

function closePrivateSettings() {
  if (isPreviewingRingtone) {
    stopRingtone();
    isPreviewingRingtone = false;
    const btn = document.getElementById('previewRingtoneBtn');
    if (btn) btn.textContent = '▶️ Test';
  }
  document.getElementById('privateSettingsOverlay').style.display = 'none';
}

async function loadRoomTheme(room) {
  try {
    const res = await fetch(`/api/room-theme/${room}`);
    const theme = await res.json();
    currentRoomTheme = theme;
    applyRoomThemeToUI(theme);
  } catch (e) {}
}

async function saveRoomThemeToServer(updatedFields) {
  if (!activeChat || isGroupChatId(activeChat.id)) return;
  const room = getRoomId(activeChat.id);
  const payload = { ...currentRoomTheme, ...updatedFields, room };
  currentRoomTheme = payload;
  applyRoomThemeToUI(payload);

  try {
    await fetch('/api/room-theme', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) {}
}

function selectChatThemeColor(hexColor) {
  saveRoomThemeToServer({ bubbleColor: hexColor });
}

function selectPresetBackground(cssBg) {
  saveRoomThemeToServer({ bgStyle: cssBg, bgImage: '', customHtml: '' });
}

function selectPresetRingtone(presetName) {
  if (presetName === 'custom') return;
  saveRoomThemeToServer({ ringtone: presetName, ringtoneAudio: '' });
}

let isPreviewingRingtone = false;
function togglePreviewRingtone() {
  const btn = document.getElementById('previewRingtoneBtn');
  if (isPreviewingRingtone) {
    stopRingtone();
    isPreviewingRingtone = false;
    if (btn) btn.textContent = '▶️ Test';
    return;
  }
  isPreviewingRingtone = true;
  if (btn) btn.textContent = '⏹️ Stop';
  startRingtone(currentRoomTheme);
  setTimeout(() => {
    if (isPreviewingRingtone) {
      stopRingtone();
      isPreviewingRingtone = false;
      if (btn) btn.textContent = '▶️ Test';
    }
  }, 5000);
}

document.getElementById('ringtoneFileInput')?.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  if (file.size > 3 * 1024 * 1024) {
    alert('Masyadong malaki ang audio file (max 3MB para mabilis mag-load).');
    return;
  }
  const reader = new FileReader();
  reader.onload = async (ev) => {
    const audioDataUrl = ev.target.result;
    await saveRoomThemeToServer({ ringtone: 'custom', ringtoneAudio: audioDataUrl });
    const sel = document.getElementById('ringtonePresetSelect');
    const opt = document.getElementById('customRingtoneOption');
    if (opt) opt.disabled = false;
    if (sel) sel.value = 'custom';
    alert('Na-save na ang custom ringtone ninyo!');
  };
  reader.readAsDataURL(file);
});

function resetPrivateRoomTheme() {
  saveRoomThemeToServer({ bubbleColor: '#0084ff', bgStyle: '', bgImage: '', customHtml: '', aiPrompt: '', effectType: '', effectEmoji: '', ringtone: 'classic', ringtoneAudio: '' });
  closePrivateSettings();
}

document.getElementById('chatBgFileInput')?.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';

  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxSize = 1280;
      let w = img.width;
      let h = img.height;
      if (w > maxSize || h > maxSize) {
        if (w > h) { h = Math.round((h * maxSize) / w); w = maxSize; }
        else { w = Math.round((w * maxSize) / h); h = maxSize; }
      }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const bgDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      saveRoomThemeToServer({ bgImage: bgDataUrl, bgStyle: '', customHtml: '' });
      closePrivateSettings();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

function parseUniversalAiPrompt(rawPrompt) {
  const p = (rawPrompt || '').toLowerCase();
  const layers = [];
  let bubbleColor = '#6a1b9a';
  let bgStyle = 'radial-gradient(circle at 30% 20%, #1e1446 0%, #090b1a 60%, #03040b 100%)';
  let auroraColors = ['rgba(124, 58, 237, 0.16)', 'rgba(236, 72, 153, 0.14)'];

  if (/firework|paputok|pyro|kwitis|불꽃|花火|celebrat|new\s*year/.test(p)) {
    bubbleColor = '#f59e0b';
    bgStyle = 'radial-gradient(circle at 50% 85%, #1e1b4b 0%, #090d16 60%, #02040a 100%)';
    layers.push({ shape: 'fireworks', colors: ['#ff3b30', '#ffcc00', '#34c759', '#00c7be', '#af52de', '#ff2d55'], count: 6, speed: 1.5, size: 4, glow: true });
  }
  if (/shooting\s*st(ar|air)|bulalakaw|meteor|comet/.test(p)) {
    layers.push({ shape: 'shooting_star', colors: ['#ffffff', '#a5f3fc', '#f472b6'], count: 9, speed: 3.2, size: 4, glow: true });
    layers.push({ shape: 'star', colors: ['#ffffff', '#fde68a', '#c4b5fd'], count: 40, speed: 0.4, size: 3, glow: true });
  } else if (/star|bituin|galaxy|night|gabi|별|星/.test(p)) {
    layers.push({ shape: 'star', colors: ['#ffffff', '#fde68a', '#93c5fd'], count: 55, speed: 0.5, size: 3.5, glow: true });
  }
  if (/puso|heart|love|mahal|pag-ibig|amor|사랑|하트|愛|ハート|pink|romantic/.test(p)) {
    bubbleColor = '#e91e63';
    layers.push({ shape: 'heart', colors: ['#ff4d8d', '#ff85a2', '#f43f5e'], count: 24, speed: 1.1, size: 13, glow: true });
    if (!/shooting|night|gabi|galaxy|firework/.test(p)) {
      bgStyle = 'radial-gradient(circle at 50% 30%, #4a102c 0%, #1d0915 65%, #0d0409 100%)';
      auroraColors = ['rgba(244, 63, 94, 0.22)', 'rgba(236, 72, 153, 0.16)'];
    }
  }
  if (/sakura|cherry|blossom|bulaklak|flower|벚꽃|桜/.test(p)) {
    bubbleColor = '#ec407a';
    bgStyle = 'linear-gradient(135deg, #2d132c 0%, #511845 50%, #1a0b19 100%)';
    layers.push({ shape: 'petal', colors: ['#ffb7c5', '#ff8da1', '#ffe4e8'], count: 32, speed: 1.2, size: 10, glow: true });
  }
  if (/snow|nyebe|niyebe|winter|눈|雪/.test(p)) {
    bubbleColor = '#0288d1';
    bgStyle = 'linear-gradient(180deg, #0f172a 0%, #1e293b 60%, #0f172a 100%)';
    layers.push({ shape: 'snow', colors: ['#ffffff', '#e0f2fe', '#bae6fd'], count: 45, speed: 1.1, size: 6, glow: true });
  }
  if (/ulan|rain|비|雨|storm/.test(p)) {
    bubbleColor = '#0097a7';
    bgStyle = 'linear-gradient(180deg, #090d16 0%, #162238 100%)';
    layers.push({ shape: 'rain', colors: ['#38bdf8', '#7dd3fc', '#bae6fd'], count: 60, speed: 4.0, size: 14, glow: false });
  }
  if (/ocean|dagat|beach|wave|바다|海|jellyfish|mermaid/.test(p)) {
    bubbleColor = '#00838f';
    bgStyle = 'radial-gradient(circle at 50% 0%, #0e7490 0%, #083344 55%, #020617 100%)';
    layers.push({ shape: 'bubble', colors: ['#67e8f9', '#22d3ee', '#ffffff'], count: 30, speed: 1.0, size: 11, glow: true });
  }
  if (/firefly|alitaptap|forest|gubat|nature|green|berde/.test(p)) {
    bubbleColor = '#2e7d32';
    bgStyle = 'radial-gradient(circle at 50% 80%, #14532d 0%, #052e16 55%, #020617 100%)';
    layers.push({ shape: 'firefly', colors: ['#bef264', '#fde047', '#86efac'], count: 35, speed: 0.8, size: 6, glow: true });
  }
  if (/pera|money|gold|ginto|rich|cash/.test(p)) {
    bubbleColor = '#d4af37';
    bgStyle = 'radial-gradient(circle at 50% 20%, #422006 0%, #1c1917 65%, #09090b 100%)';
    layers.push({ shape: 'money', colors: ['#fde047', '#facc15'], count: 22, speed: 1.6, size: 18, glow: true, emoji: '💸' });
    layers.push({ shape: 'sparkle', colors: ['#fef08a', '#ffffff'], count: 30, speed: 0.7, size: 4, glow: true });
  }

  if (!layers.length) {
    layers.push({ shape: 'sparkle', colors: ['#f472b6', '#60a5fa', '#fde047', '#ffffff'], count: 42, speed: 0.9, size: 6, glow: true });
  }

  return {
    bubbleColor,
    bgStyle,
    customHtml: JSON.stringify({ layers, auroraColors }),
    effectType: 'canvas',
    effectEmoji: ''
  };
}

async function applyAiThemePrompt() {
  const inputEl = document.getElementById('aiEffectPromptInput');
  const promptText = inputEl.value.trim();
  if (!promptText) return;

  const applyBtn = inputEl.nextElementSibling;
  const origLabel = applyBtn ? applyBtn.textContent : 'Apply';
  if (applyBtn) {
    applyBtn.textContent = '✨ AI...';
    applyBtn.disabled = true;
  }

  let result = null;
  try {
    const res = await fetch('/api/ai-theme', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: promptText })
    });
    const data = await res.json();
    if (res.ok && !data.useLocalFallback && (data.customHtml || data.bubbleColor)) {
      result = data;
    }
  } catch (e) {}

  if (!result) {
    result = parseUniversalAiPrompt(promptText);
  }

  if (applyBtn) {
    applyBtn.textContent = origLabel;
    applyBtn.disabled = false;
  }

  await saveRoomThemeToServer({
    bubbleColor: result.bubbleColor,
    bgStyle: result.bgStyle,
    bgImage: '',
    customHtml: result.customHtml || '',
    aiPrompt: promptText,
    effectType: result.effectType || 'ai_code',
    effectEmoji: result.effectEmoji || ''
  });
  closePrivateSettings();
}

function drawHeartPath(ctx, x, y, size) {
  ctx.beginPath();
  const topCurveHeight = size * 0.3;
  ctx.moveTo(x, y + topCurveHeight);
  ctx.bezierCurveTo(x, y, x - size / 2, y, x - size / 2, y + topCurveHeight);
  ctx.bezierCurveTo(x - size / 2, y + (size + topCurveHeight) / 2, x, y + (size + topCurveHeight) / 1.4, x, y + size);
  ctx.bezierCurveTo(x, y + (size + topCurveHeight) / 1.4, x + size / 2, y + (size + topCurveHeight) / 2, x + size / 2, y + topCurveHeight);
  ctx.bezierCurveTo(x + size / 2, y, x, y, x, y + topCurveHeight);
  ctx.closePath();
}

function startAiGeneratedCanvas(layerEl, drawCode) {
  if (aiCanvasAnimId) {
    cancelAnimationFrame(aiCanvasAnimId);
    aiCanvasAnimId = null;
  }
  layerEl.innerHTML = '';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:100%; height:100%; display:block; pointer-events:none;';
  layerEl.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  const resize = () => {
    canvas.width = layerEl.clientWidth || window.innerWidth;
    canvas.height = layerEl.clientHeight || window.innerHeight;
  };
  resize();

  const renderFn = new Function('ctx', 'canvas', 'state', 'tick', drawCode);
  const state = {};
  let tick = 0;

  function loop() {
    if (!document.body.contains(canvas)) return;
    if (canvas.width !== layerEl.clientWidth || canvas.height !== layerEl.clientHeight) resize();
    try {
      renderFn(ctx, canvas, state, tick);
    } catch (err) {
      console.error('AI Canvas runtime error:', err.message);
      cancelAnimationFrame(aiCanvasAnimId);
      return;
    }
    tick++;
    aiCanvasAnimId = requestAnimationFrame(loop);
  }
  loop();
}

function startCanvasScene(layerEl, sceneConfig) {
  if (aiCanvasAnimId) {
    cancelAnimationFrame(aiCanvasAnimId);
    aiCanvasAnimId = null;
  }
  layerEl.innerHTML = '';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:100%; height:100%; display:block; pointer-events:none;';
  layerEl.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  const resize = () => {
    canvas.width = layerEl.clientWidth || window.innerWidth;
    canvas.height = layerEl.clientHeight || window.innerHeight;
  };
  resize();

  const particles = [];
  const rockets = [];
  const sparks = [];
  let hasFireworks = false;
  let fwPalette = ['#ff3b30', '#ffcc00', '#34c759', '#38bdf8', '#e879f9', '#fb7185'];

  (sceneConfig.layers || []).forEach((layer) => {
    const colors = Array.isArray(layer.colors) && layer.colors.length ? layer.colors : ['#ffffff', '#ff69b4'];
    if (layer.shape === 'fireworks') {
      hasFireworks = true;
      fwPalette = colors;
      return;
    }
    const count = Math.min(65, Math.max(5, layer.count || 20));
    for (let i = 0; i < count; i++) {
      particles.push({
        shape: layer.shape || 'sparkle',
        color: colors[i % colors.length],
        speed: (layer.speed || 1) * (0.65 + Math.random() * 0.7),
        size: (layer.size || 8) * (0.7 + Math.random() * 0.6),
        glow: layer.glow !== false,
        emoji: layer.emoji || '',
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        phase: Math.random() * Math.PI * 2,
        tailLen: 60 + Math.random() * 80
      });
    }
  });

  function spawnRocket() {
    const c1 = fwPalette[Math.floor(Math.random() * fwPalette.length)];
    const c2 = fwPalette[Math.floor(Math.random() * fwPalette.length)];
    rockets.push({
      x: canvas.width * (0.15 + Math.random() * 0.7),
      y: canvas.height + 10,
      targetY: canvas.height * (0.15 + Math.random() * 0.4),
      vy: -(6 + Math.random() * 3.5),
      vx: (Math.random() - 0.5) * 1.6,
      colors: [c1, c2, '#ffffff']
    });
  }

  function explodeFirework(x, y, colors) {
    const sparkCount = 46 + Math.floor(Math.random() * 24);
    for (let i = 0; i < sparkCount; i++) {
      const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.15;
      const vel = 1.8 + Math.random() * 4.2;
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * vel,
        vy: Math.sin(angle) * vel,
        color: colors[i % colors.length],
        alpha: 1,
        decay: 0.014 + Math.random() * 0.012,
        size: 2.2 + Math.random() * 2
      });
    }
  }

  if (hasFireworks) {
    spawnRocket();
    setTimeout(spawnRocket, 450);
  }

  let tick = 0;
  let fwTimer = 0;
  function animate() {
    if (!document.body.contains(canvas)) return;
    if (canvas.width !== layerEl.clientWidth || canvas.height !== layerEl.clientHeight) resize();

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    tick += 0.02;

    if (Array.isArray(sceneConfig.auroraColors) && sceneConfig.auroraColors.length >= 2) {
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, sceneConfig.auroraColors[0]);
      grad.addColorStop(0.5 + 0.2 * Math.sin(tick), sceneConfig.auroraColors[1]);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    if (hasFireworks) {
      fwTimer++;
      if (fwTimer % 52 === 0 && rockets.length < 5) spawnRocket();

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx;
        r.y += r.vy;
        r.vy *= 0.985;

        ctx.save();
        ctx.shadowBlur = 12;
        ctx.shadowColor = r.colors[0];
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (r.y <= r.targetY || r.vy > -1.5) {
          explodeFirework(r.x, r.y, r.colors);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.055;
        s.vx *= 0.97;
        s.alpha -= s.decay;

        if (s.alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, s.alpha);
        ctx.shadowBlur = 14;
        ctx.shadowColor = s.color;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    particles.forEach((p) => {
      ctx.save();
      if (p.glow) {
        ctx.shadowBlur = 14;
        ctx.shadowColor = p.color;
      }

      if (p.shape === 'shooting_star') {
        p.x -= p.speed * 2.4;
        p.y += p.speed * 1.5;
        if (p.x < -120 || p.y > canvas.height + 120) {
          p.x = canvas.width + Math.random() * 200;
          p.y = -40 + Math.random() * (canvas.height * 0.45);
        }
        const tailGrad = ctx.createLinearGradient(p.x, p.y, p.x + p.tailLen, p.y - p.tailLen * 0.62);
        tailGrad.addColorStop(0, '#ffffff');
        tailGrad.addColorStop(0.3, p.color);
        tailGrad.addColorStop(1, 'transparent');
        ctx.strokeStyle = tailGrad;
        ctx.lineWidth = p.size * 0.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.tailLen, p.y - p.tailLen * 0.62);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'heart') {
        p.y -= p.speed * 0.85;
        p.x += Math.sin(tick + p.phase) * 0.6;
        if (p.y < -30) { p.y = canvas.height + 20; p.x = Math.random() * canvas.width; }
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = p.color;
        drawHeartPath(ctx, p.x, p.y, p.size);
        ctx.fill();
      } else if (p.shape === 'petal' || p.shape === 'confetti') {
        p.y += p.speed * 0.9;
        p.x += Math.sin(tick * 1.3 + p.phase) * 1.1;
        if (p.y > canvas.height + 20) { p.y = -20; p.x = Math.random() * canvas.width; }
        ctx.translate(p.x, p.y);
        ctx.rotate(tick + p.phase);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.6, p.size * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'rain') {
        p.y += p.speed * 3.2;
        p.x -= p.speed * 0.4;
        if (p.y > canvas.height + 20) { p.y = -20; p.x = Math.random() * canvas.width; }
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 3, p.y + p.size);
        ctx.stroke();
      } else if (p.shape === 'bubble') {
        p.y -= p.speed * 0.8;
        p.x += Math.sin(tick + p.phase) * 0.5;
        if (p.y < -30) { p.y = canvas.height + 20; p.x = Math.random() * canvas.width; }
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'money' || p.shape === 'butterfly') {
        p.y += p.shape === 'money' ? p.speed : Math.sin(tick + p.phase) * 0.9;
        p.x += Math.cos(tick + p.phase) * 1.1;
        if (p.y > canvas.height + 30) { p.y = -25; p.x = Math.random() * canvas.width; }
        if (p.x > canvas.width + 30) p.x = -20;
        ctx.font = `${Math.round(p.size)}px sans-serif`;
        ctx.fillText(p.emoji || (p.shape === 'money' ? '💸' : '🦋'), p.x, p.y);
      } else {
        p.y += p.shape === 'snow' ? p.speed * 0.8 : Math.sin(tick + p.phase) * 0.25;
        p.x += Math.cos(tick + p.phase) * 0.25;
        if (p.y > canvas.height + 20) { p.y = -15; p.x = Math.random() * canvas.width; }
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(tick * 1.6 + p.phase));
        ctx.globalAlpha = p.shape === 'snow' ? 0.85 : twinkle;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    aiCanvasAnimId = requestAnimationFrame(animate);
  }
  animate();
}

function applyRoomThemeToUI(theme) {
  document.documentElement.style.setProperty('--chat-bubble-bg', theme.bubbleColor || '#0084ff');
  const panel = document.getElementById('conversationPanel');
  if (panel) {
    if (theme.bgImage) {
      panel.style.background = `url("${theme.bgImage}") center/cover no-repeat`;
    } else if (theme.bgStyle) {
      panel.style.background = theme.bgStyle;
    } else {
      panel.style.background = 'var(--bg-main)';
    }
  }

  const layer = document.getElementById('aiEffectsLayer');
  if (!layer) return;

  if (aiCanvasAnimId) {
    cancelAnimationFrame(aiCanvasAnimId);
    aiCanvasAnimId = null;
  }
  layer.innerHTML = '';

  if (theme.customHtml) {
    try {
      const parsedScene = JSON.parse(theme.customHtml);
      if (parsedScene && parsedScene.drawCode) {
        startAiGeneratedCanvas(layer, parsedScene.drawCode);
        return;
      }
      if (parsedScene && Array.isArray(parsedScene.layers)) {
        startCanvasScene(layer, parsedScene);
        return;
      }
    } catch (e) {
      layer.innerHTML = theme.customHtml;
      return;
    }
  }
}

socket.on('room-theme-updated', (updatedTheme) => {
  if (activeChat && !isGroupChatId(activeChat.id) && updatedTheme.room === getRoomId(activeChat.id)) {
    currentRoomTheme = updatedTheme;
    applyRoomThemeToUI(updatedTheme);
  }
});
function openForwardModal(text) {
  document.querySelectorAll('.msg-dropdown-menu').forEach((el) => (el.style.display = 'none'));
  forwardMessageText = text;
  document.getElementById('forwardPreviewText').textContent = text;
  const list = document.getElementById('forwardContactsList');
  list.innerHTML = '';

  const groupTargets = userGroups.map((g) => ({ _id: g.groupId, name: `👥 ${g.name}` }));
  const userTargets = allUsers.filter((u) => String(u._id) !== String(currentUser._id));
  const targets = [...groupTargets, ...userTargets];

  targets.forEach((t) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chat-item';
    btn.style.justifyContent = 'space-between';
    btn.innerHTML = `<span>${t.name}</span><span style="color:#0084ff;font-weight:600;">Send</span>`;
    btn.onclick = async () => {
      const payload = {
        senderId: String(currentUser._id),
        senderName: currentUser.name,
        senderAvatar: currentUser.avatar || '',
        senderColor: currentUser.color || '#0084ff',
        receiverId: String(t._id),
        text: forwardMessageText
      };
      try {
        await fetch('/api/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } catch (e) {
        socket.emit('send-message', payload);
      }
      closeForwardModal();
    };
    list.appendChild(btn);
  });
  document.getElementById('forwardOverlay').style.display = 'flex';
}

function closeForwardModal() {
  document.getElementById('forwardOverlay').style.display = 'none';
}

function viewMyAvatar() {
  openPhotoViewer('My Profile Photo', currentUser.name, currentUser.avatar, currentUser.color, true); const _sw=document.getElementById('profileModalSettingsWrap'); if(_sw) _sw.style.display='flex';
}

function viewActiveChatAvatar() {
  if (isGroupChatId(activeChat.id)) return;
  openPhotoViewer(activeChat.name, activeChat.name, activeChat.avatar, activeChat.color, false); const _sw=document.getElementById('profileModalSettingsWrap'); if(_sw) _sw.style.display='none';
}

function openPhotoViewer(title, name, avatar, color, canChange) {
  document.getElementById('photoViewerTitle').textContent = title;
  const body = document.getElementById('photoViewerBody');
  body.innerHTML = avatar
    ? `<img src="${avatar}" style="max-width:100%; max-height:360px; border-radius:12px;">`
    : `<div style="width:160px;height:160px;border-radius:50%;background:${color};color:#fff;font-size:64px;display:flex;align-items:center;justify-content:center;margin:20px auto;">${name.charAt(0).toUpperCase()}</div>`;
  document.getElementById('photoChangeBtn').style.display = canChange ? 'block' : 'none';
  document.getElementById('photoViewerOverlay').style.display = 'flex';
}

function closePhotoViewer() {
  document.getElementById('photoViewerOverlay').style.display = 'none';
}

function triggerAvatarUpload() {
  document.getElementById('avatarFileInput').click();
}

document.getElementById('avatarFileInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      const maxSize = 1000;
      let w = img.width;
      let h = img.height;
      if (w > maxSize || h > maxSize) {
        if (w > h) { h = Math.round((h * maxSize) / w); w = maxSize; }
        else { w = Math.round((w * maxSize) / h); h = maxSize; }
      }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const hdDataUrl = canvas.toDataURL('image/jpeg', 0.88);

      const res = await fetch('/api/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser._id, avatar: hdDataUrl })
      });
      if (res.ok) {
        currentUser.avatar = hdDataUrl;
        localStorage.setItem('messengerUser', JSON.stringify(currentUser));
        renderAvatarElement(document.getElementById('headerMyAvatar'), currentUser.name, hdDataUrl, currentUser.color);
        closePhotoViewer();
      }
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

socket.on('connect', () => {
  if (currentUser && currentUser._id) {
    socket.emit('register-user', String(currentUser._id));
    loadUsers();
    loadUserGroups();
  }
});

socket.on('online-users', (ids) => {
  onlineUserIds = ids.map(String);
  renderUsersList();
});

socket.on('user-list-changed', async () => {
  await loadUsers();
  await loadUserGroups();
});

socket.on('account-removed', () => {
  alert('Ang account na ito ay inalis ng administrator.');
  localStorage.removeItem('messengerUser');
  location.reload();
});

socket.on('new-message', async (msg) => {
  if (msg._id && document.getElementById(`msg-row-${msg._id}`)) return;

  const isGroupMsg = isGroupChatId(msg.room) || isGroupChatId(msg.receiverId);
  const isMatchingGroup = isGroupChatId(activeChat.id) && String(msg.room) === String(activeChat.id);
  const isMyPrivateChat =
    !isGroupChatId(activeChat.id) &&
    ((String(msg.senderId) === String(currentUser._id) && String(msg.receiverId) === String(activeChat.id)) ||
     (String(msg.senderId) === String(activeChat.id) && String(msg.receiverId) === String(currentUser._id)));

  if (isMatchingGroup || isMyPrivateChat) {
    document.getElementById(`typing-${msg.senderId}`)?.remove();
    if (!isGroupMsg && currentRoomRelation.status === 'none') {
      await loadChatRelation(getRoomId(activeChat.id));
    }
    appendMessageToUI(msg);
    if (String(msg.senderId) !== String(currentUser._id)) {
      if (isGroupMsg || currentRoomRelation.status === 'accepted') {
        socket.emit('mark-seen', { room: getRoomId(activeChat.id), userId: currentUser._id });
      }
      if (msg.text && !msg.poll) {
        loadAndRenderSmartReplies(msg.text, msg.senderName);
      }
    }
  } else if (msg.room === 'global' || msg.receiverId === 'global') {
    const badge = document.getElementById('badge-global');
    if (badge) badge.style.display = 'inline-block';
  }
});

socket.on('message-deleted', ({ messageId }) => {
  delete messageDataStore[messageId];
  document.getElementById(`msg-row-${messageId}`)?.remove();
});

socket.on('messages-seen', async ({ room }) => {
  if (room === getRoomId(activeChat.id)) {
    const res = await fetch(`/api/messages/${room}`);
    const messages = await res.json();
    if (room !== getRoomId(activeChat.id)) return; renderMessages(messages);
  }
});

socket.on('avatar-updated', ({ userId, avatar }) => {
  const u = allUsers.find((x) => String(x._id) === String(userId));
  if (u) u.avatar = avatar;
  renderUsersList();
});

(function injectTypingCSS() {
  if (document.getElementById('typingBubbleStyles')) return;
  const style = document.createElement('style');
  style.id = 'typingBubbleStyles';
  style.textContent = `
    .typing-bubble { display:inline-flex; align-items:center; gap:4px; padding:10px 14px; background:var(--bg-input, #e4e6eb); border-radius:18px; margin-top:2px; }
    .typing-dot { width:7px; height:7px; background:#65676b; border-radius:50%; animation:typingBounce 1.3s infinite ease-in-out; }
    .typing-dot:nth-child(2) { animation-delay:0.15s; }
    .typing-dot:nth-child(3) { animation-delay:0.3s; }
    @keyframes typingBounce { 0%, 60%, 100% { transform:translateY(0); opacity:0.5; } 30% { transform:translateY(-5px); opacity:1; } }
  `;
  document.head.appendChild(style);
})();

document.getElementById('messageInput').oninput = function() {
  if (!currentUser || !activeChat) return;
  if (!isCurrentlyTyping) {
    isCurrentlyTyping = true;
    socket.emit('typing', { senderId: currentUser._id, senderName: currentUser.name, receiverId: activeChat.id });
  }
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    isCurrentlyTyping = false;
    socket.emit('stop-typing', { senderId: currentUser._id, receiverId: activeChat.id });
  }, 1500);
};

socket.on('user-typing', ({ room, senderId, senderName }) => {
  if (String(senderId) === String(currentUser._id) || room !== getRoomId(activeChat.id)) return;
  const area = document.getElementById('messagesArea');
  if (!area) return;

  let indicator = document.getElementById(`typing-${senderId}`);
  if (!indicator) {
    indicator = document.createElement('div');
    indicator.id = `typing-${senderId}`;
    indicator.style.cssText = 'display:flex; flex-direction:column; align-items:flex-start; margin-bottom:10px;';
    indicator.innerHTML = `<small style="font-size:11px; color:var(--text-sub); margin-bottom:2px;">${senderName} is typing...</small><div class="typing-bubble"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div>`;
    area.appendChild(indicator);
  }
  area.scrollTop = area.scrollHeight;
});

socket.on('user-stop-typing', ({ room, senderId }) => {
  if (room === getRoomId(activeChat.id)) {
    document.getElementById(`typing-${senderId}`)?.remove();
  }
});

const gHost = ['google', 'com'].join('.');
const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.' + gHost + ':19302' },
    { urls: 'stun:stun1.l.' + gHost + ':19302' },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
  ],
  iceCandidatePoolSize: 10
};

let peerConnection = null;
let localStream = null;
let remoteStream = null;
let currentCallPartnerId = null;
let incomingOffer = null;
let incomingCallType = 'video';
let iceCandidateQueue = [];
let ringtoneInterval = null;
let customRingtonePlayer = null;
let isSpeakerOn = true;
let currentFacingMode = 'user';
let callTimerInterval = null;
let callSeconds = 0;

function startCallTimer() {
  if (callTimerInterval) return;
  callSeconds = 0;
  const statusEl = document.getElementById('activeCallStatus');
  if (statusEl) statusEl.textContent = '00:00';

  callTimerInterval = setInterval(() => {
    callSeconds++;
    const mins = String(Math.floor(callSeconds / 60)).padStart(2, '0');
    const secs = String(callSeconds % 60).padStart(2, '0');
    if (statusEl) statusEl.textContent = `${mins}:${secs}`;
  }, 1000);
}

function stopCallTimer() {
  if (callTimerInterval) {
    clearInterval(callTimerInterval);
    callTimerInterval = null;
  }
  callSeconds = 0;
}

function startRingtone(themeOverride = null) {
  stopRingtone();
  const activeTheme = themeOverride || currentRoomTheme || {};

  if (activeTheme.ringtone === 'custom' && activeTheme.ringtoneAudio) {
    try {
      customRingtonePlayer = new Audio(activeTheme.ringtoneAudio);
      customRingtonePlayer.loop = true;
      customRingtonePlayer.play().catch(() => {});
      return;
    } catch (e) {}
  }

  const preset = activeTheme.ringtone || 'classic';
  const patterns = {
    classic: { type: 'sine', notes: [520, 660], step: 0.15, gap: 1800 },
    romantic: { type: 'sine', notes: [523.25, 659.25, 783.99, 1046.5], step: 0.18, gap: 2000 },
    piano: { type: 'triangle', notes: [440, 554.37, 659.25, 880, 659.25], step: 0.16, gap: 2100 },
    marimba: { type: 'sine', notes: [587.33, 739.99, 880, 739.99, 880], step: 0.12, gap: 1700 },
    arcade: { type: 'square', notes: [440, 587.33, 659.25, 880], step: 0.11, gap: 1600 }
  };
  const cfg = patterns[preset] || patterns.classic;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const playPattern = () => {
      cfg.notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = cfg.type;
        const startAt = ctx.currentTime + idx * cfg.step;
        osc.frequency.setValueAtTime(freq, startAt);
        gain.gain.setValueAtTime(cfg.type === 'square' ? 0.07 : 0.15, startAt);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + cfg.step + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + cfg.step + 0.2);
      });
    };
    playPattern();
    ringtoneInterval = setInterval(playPattern, cfg.gap);
  } catch (e) {}
}

function stopRingtone() {
  if (ringtoneInterval) {
    clearInterval(ringtoneInterval);
    ringtoneInterval = null;
  }
  if (customRingtonePlayer) {
    try {
      customRingtonePlayer.pause();
      customRingtonePlayer.currentTime = 0;
    } catch (e) {}
    customRingtonePlayer = null;
  }
}

function createPeerConnection(partnerId) {
  const pc = new RTCPeerConnection(rtcConfig);
  remoteStream = new MediaStream();

  const remoteVideo = document.getElementById('remoteVideo');
  if (remoteVideo) remoteVideo.srcObject = remoteStream;

  pc.ontrack = async (event) => {
    event.streams[0].getTracks().forEach((track) => remoteStream.addTrack(track));
    if (remoteVideo) {
      remoteVideo.style.cssText = 'display:block; position:fixed; inset:0; width:100%; height:100%; object-fit:cover; z-index:10000; background:#000;';
      try { await remoteVideo.play(); } catch (e) {}
    }
    startCallTimer();
    stopRingtone();
  };

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('ice-candidate', { to: String(partnerId), candidate: event.candidate });
    }
  };

  return pc;
}

window.startCall = async function(callType = 'video') {
  if (!activeChat || isGroupChatId(activeChat.id)) {
    alert('Pumili muna ng kausap sa Private Chat.');
    return;
  }

  if (currentRoomRelation.status !== 'accepted') {
    alert(`Hindi pa maaaring tumawag kay ${activeChat.name}. Kailangan munang i-accept ang message request bago makatawag.`);
    return;
  }

  currentCallPartnerId = String(activeChat.id);
  iceCandidateQueue = [];
  currentFacingMode = 'user';
  isSpeakerOn = true;

  renderAvatarElement(document.getElementById('activeCallAvatar'), activeChat.name, activeChat.avatar, activeChat.color);
  document.getElementById('activeCallName').textContent = activeChat.name;
  document.getElementById('activeCallStatus').textContent = 'Opening camera...';
  document.getElementById('activeCallOverlay').style.display = 'flex';

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === 'video' ? { facingMode: 'user' } : false
    });

    const localVideo = document.getElementById('localVideo');
    const remoteVideo = document.getElementById('remoteVideo');
    if (remoteVideo) remoteVideo.style.display = 'none';

    if (localVideo && callType === 'video') {
      localVideo.srcObject = localStream;
      localVideo.muted = true;
      localVideo.playsInline = true;
      localVideo.style.cssText = 'display:block; position:fixed; bottom:110px; right:20px; width:130px; height:180px; object-fit:cover; border-radius:12px; border:2px solid #fff; z-index:10002; background:#000;';
      await localVideo.play();
    }

    document.getElementById('activeCallStatus').textContent = 'Ringing...';
    startRingtone(currentRoomTheme);

    peerConnection = createPeerConnection(currentCallPartnerId);
    localStream.getTracks().forEach((track) => peerConnection.addTrack(track, localStream));

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    socket.emit('call-user', {
      to: currentCallPartnerId,
      offer,
      callType,
      callerName: currentUser.name,
      callerAvatar: currentUser.avatar || ''
    });
  } catch (err) {
    stopRingtone();
    alert('Camera/Mic Error: ' + err.name + ' - ' + err.message);
    endCallCleanup();
  }
};

window.acceptIncomingCall = async function() {
  stopRingtone();
  try {
    currentFacingMode = 'user';
    isSpeakerOn = true;
    document.getElementById('incomingCallOverlay').style.display = 'none';
    document.getElementById('activeCallOverlay').style.display = 'flex';
    document.getElementById('activeCallStatus').textContent = 'Connecting...';

    localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: incomingCallType === 'video' ? { facingMode: 'user' } : false
    });

    const localVideo = document.getElementById('localVideo');
    const remoteVideo = document.getElementById('remoteVideo');
    if (remoteVideo) {
      remoteVideo.style.cssText = 'display:block; position:fixed; inset:0; width:100%; height:100%; object-fit:cover; z-index:10000; background:#000;';
    }
    if (localVideo && incomingCallType === 'video') {
      localVideo.srcObject = localStream;
      localVideo.muted = true;
      localVideo.playsInline = true;
      localVideo.style.cssText = 'display:block; position:fixed; bottom:110px; right:20px; width:130px; height:180px; object-fit:cover; border-radius:12px; border:2px solid #fff; z-index:10002; background:#000;';
      try { await localVideo.play(); } catch (e) {}
    }

    peerConnection = createPeerConnection(currentCallPartnerId);
    localStream.getTracks().forEach((track) => peerConnection.addTrack(track, localStream));

    await peerConnection.setRemoteDescription(new RTCSessionDescription(incomingOffer));

    while (iceCandidateQueue.length > 0) {
      const candidate = iceCandidateQueue.shift();
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    }

    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

    socket.emit('answer-call', { to: currentCallPartnerId, answer });
  } catch (err) {
    alert('Answer Call Error: ' + err.name + ' - ' + err.message);
    endCallCleanup();
  }
};

window.declineIncomingCall = function() {
  stopRingtone();
  if (currentCallPartnerId) socket.emit('reject-call', { to: currentCallPartnerId });
  endCallCleanup();
};

window.toggleMuteMic = function() {
  if (!localStream) return;
  const audioTrack = localStream.getAudioTracks()[0];
  if (audioTrack) {
    audioTrack.enabled = !audioTrack.enabled;
    const btn = document.getElementById('muteMicBtn');
    if (btn) {
      btn.textContent = audioTrack.enabled ? '🎤' : '🔇';
      btn.style.opacity = audioTrack.enabled ? '1' : '0.5';
    }
  }
};

window.toggleSpeaker = function() {
  const remoteVideo = document.getElementById('remoteVideo');
  const btn = document.getElementById('speakerBtn');
  if (!remoteVideo) return;

  isSpeakerOn = !isSpeakerOn;
  remoteVideo.volume = isSpeakerOn ? 1.0 : 0.35;
  if (btn) {
    btn.textContent = isSpeakerOn ? '🔊' : '🔈';
    btn.style.opacity = isSpeakerOn ? '1' : '0.6';
  }
};

window.flipCamera = async function() {
  if (!localStream || !peerConnection) return;
  const oldVideoTrack = localStream.getVideoTracks()[0];
  if (!oldVideoTrack) return;

  try {
    currentFacingMode = currentFacingMode === 'user' ? 'environment' : 'user';
    oldVideoTrack.stop();

    const newStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { exact: currentFacingMode } },
      audio: false
    }).catch(() =>
      navigator.mediaDevices.getUserMedia({ video: { facingMode: currentFacingMode }, audio: false })
    );

    const newVideoTrack = newStream.getVideoTracks()[0];
    if (!newVideoTrack) return;

    localStream.removeTrack(oldVideoTrack);
    localStream.addTrack(newVideoTrack);

    const sender = peerConnection.getSenders().find((s) => s.track && s.track.kind === 'video');
    if (sender) await sender.replaceTrack(newVideoTrack);

    const localVideo = document.getElementById('localVideo');
    if (localVideo) {
      localVideo.srcObject = localStream;
      await localVideo.play();
    }
  } catch (err) {
    alert('Hindi ma-switch ang camera: ' + err.message);
  }
};

window.toggleCamera = function() {
  if (!localStream) return;
  const videoTrack = localStream.getVideoTracks()[0];
  if (videoTrack) {
    videoTrack.enabled = !videoTrack.enabled;
    const btn = document.getElementById('toggleCamBtn');
    if (btn) btn.style.opacity = videoTrack.enabled ? '1' : '0.4';
  }
};

window.hangupCall = function() {
  stopRingtone();
  if (currentCallPartnerId) socket.emit('end-call', { to: currentCallPartnerId });
  endCallCleanup();
};

function endCallCleanup() {
  stopCallTimer();
  stopRingtone();
  if (localStream) {
    localStream.getTracks().forEach((track) => track.stop());
    localStream = null;
  }
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
  currentCallPartnerId = null;
  incomingOffer = null;
  iceCandidateQueue = [];

  document.getElementById('incomingCallOverlay').style.display = 'none';
  document.getElementById('activeCallOverlay').style.display = 'none';
}

socket.off('call-not-allowed');
socket.on('call-not-allowed', ({ reason }) => {
  stopRingtone();
  endCallCleanup();
  alert(reason || 'Kailangan munang i-accept ang message request bago makatawag.');
});

socket.off('incoming-call');
socket.on('incoming-call', async ({ from, offer, callType, callerName, callerAvatar }) => {
  currentCallPartnerId = String(from);
  incomingOffer = offer;
  incomingCallType = callType || 'video';
  iceCandidateQueue = [];

  renderAvatarElement(document.getElementById('incomingCallerAvatar'), callerName || 'Caller', callerAvatar || '', '#0084ff');
  renderAvatarElement(document.getElementById('activeCallAvatar'), callerName || 'Caller', callerAvatar || '', '#0084ff');
  document.getElementById('incomingCallerName').textContent = callerName || 'Caller';
  document.getElementById('activeCallName').textContent = callerName || 'Caller';
  document.getElementById('incomingCallTypeText').textContent =
    incomingCallType === 'video' ? 'Incoming Video Call...' : 'Incoming Voice Call...';
  document.getElementById('incomingCallOverlay').style.display = 'flex';

  try {
    const privateRoom = getRoomId(from);
    const res = await fetch(`/api/room-theme/${privateRoom}`);
    const callerRoomTheme = await res.json();
    startRingtone(callerRoomTheme);
  } catch (e) {
    startRingtone();
  }
});

socket.off('call-answered');
socket.on('call-answered', async ({ answer }) => {
  stopRingtone();
  if (!peerConnection) return;
  await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
  startCallTimer();
  while (iceCandidateQueue.length > 0) {
    const candidate = iceCandidateQueue.shift();
    await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
  }
});

socket.off('ice-candidate');
socket.on('ice-candidate', async ({ candidate }) => {
  if (!candidate) return;
  if (peerConnection && peerConnection.remoteDescription) {
    await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
  } else {
    iceCandidateQueue.push(candidate);
  }
});

socket.off('call-rejected');
socket.on('call-rejected', () => {
  stopRingtone();
  document.getElementById('activeCallStatus').textContent = 'Call Declined';
  setTimeout(endCallCleanup, 1000);
});

socket.off('call-ended');
socket.on('call-ended', () => {
  endCallCleanup();
});

function goBackToChats() {
  document.body.classList.remove('mobile-chat-open');
}

window._hasMoreHistory = {};
window.loadOlderChatHistory = async function () {
  if (!activeChat || window._loadingOlderHistory) return;
  const area = document.getElementById('messagesArea');
  if (!area) return;
  const room = getRoomId(activeChat.id);
  if (window._hasMoreHistory[room] === false) return;
  const cacheArr = (window._roomCache && window._roomCache[room]) || [];
  if (!cacheArr.length) return;
  const oldest = cacheArr[0];
  if (!oldest || !oldest.createdAt) return;
  window._loadingOlderHistory = true;
  try {
    const prevHeight = area.scrollHeight;
    const prevTop = area.scrollTop;
    const res = await fetch(`/api/messages/${room}?before=${encodeURIComponent(oldest.createdAt)}`);
    const olderMsgs = await res.json();
    if (room !== getRoomId(activeChat.id)) return;
    if (Array.isArray(olderMsgs) && olderMsgs.length > 0) {
      const seenIds = new Set(cacheArr.map((m) => String(m._id || '')));
      const freshOlder = olderMsgs.filter((m) => !seenIds.has(String(m._id || '')));
      if (freshOlder.length > 0) {
        const merged = [...freshOlder, ...cacheArr];
        renderMessages(merged);
        area.scrollTop = prevTop + (area.scrollHeight - prevHeight);
      } else {
        window._hasMoreHistory[room] = false;
      }
    } else {
      window._hasMoreHistory[room] = false;
    }
  } catch (e) {} finally {
    window._loadingOlderHistory = false;
  }
};
document.getElementById('messagesArea')?.addEventListener('scroll', function () {
  if (this.scrollTop < 140) window.loadOlderChatHistory();
}, { passive: true });