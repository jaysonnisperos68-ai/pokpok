const socket = io();

let authMode = 'login';
let currentUser = null;
let activeTarget = 'global';
const localStore = { global: new Array() };
let typingTimeout = null;
let allKnownUsers = new Array();
let activeChatContacts = new Set();
let textToForward = '';

let peerConnection = null;
let localStream = null;
let currentCallPeer = null;
let currentCallType = 'video';
let incomingOfferData = null;
let pendingIceCandidates = new Array();
let ringtoneTimer = null;
let isMicMuted = false;
let isCamOff = false;

const rtcConfig = {
  iceServers: [
    { urls: 'stun:https://google.com' },
    { urls: 'stun:https://google.com' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    }
  ],
  iceCandidatePoolSize: 10
};

let deviceId = localStorage.getItem('chatDeviceId');
if (!deviceId) {
  deviceId = 'dev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
  localStorage.setItem('chatDeviceId', deviceId);
}

const loginOverlay = document.getElementById('loginOverlay');
const loginForm = document.getElementById('loginForm');
const nameInput = document.getElementById('nameInput');
const emailInput = document.getElementById('emailInput');
const passwordInput = document.getElementById('passwordInput');
const authError = document.getElementById('authError');
const chatForm = document.getElementById('chatForm');
const messageInput = document.getElementById('messageInput');
const messagesArea = document.getElementById('messagesArea');
const onlineUsersList = document.getElementById('onlineUsersList');
const avatarFileInput = document.getElementById('avatarFileInput');

function playNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch (e) {}
}

function startRingtone() {
  stopRingtone();
  playNotificationSound();
  ringtoneTimer = setInterval(playNotificationSound, 1500);
}

function stopRingtone() {
  if (ringtoneTimer) {
    clearInterval(ringtoneTimer);
    ringtoneTimer = null;
  }
}
function cleanupCallUI() {
  stopRingtone();
  document.title = 'Messenger App';
  if (peerConnection) {
    try { peerConnection.close(); } catch (e) {}
    peerConnection = null;
  }
  if (localStream) {
    localStream.getTracks().forEach(t => t.stop());
    localStream = null;
  }
  const remoteVid = document.getElementById('remoteVideo');
  const localVid = document.getElementById('localVideo');
  if (remoteVid) remoteVid.srcObject = null;
  if (localVid) localVid.srcObject = null;
  document.getElementById('activeCallOverlay').style.display = 'none';
  document.getElementById('incomingCallOverlay').style.display = 'none';
  currentCallPeer = null;
  incomingOfferData = null;
  pendingIceCandidates = new Array();
  isMicMuted = false;
  isCamOff = false;
  document.getElementById('muteMicBtn').classList.remove('off');
  document.getElementById('toggleCamBtn').classList.remove('off');
}

function createPeerConnection(targetEmail) {
  const pc = new RTCPeerConnection(rtcConfig);

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('ice candidate', { toEmail: targetEmail, candidate: event.candidate });
    }
  };

  pc.ontrack = (event) => {
    const remoteVid = document.getElementById('remoteVideo');
    if (event.streams && event.streams[0]) {
      remoteVid.srcObject = event.streams[0];
    } else {
      if (!remoteVid.srcObject) {
        remoteVid.srcObject = new MediaStream();
      }
      remoteVid.srcObject.addTrack(event.track);
    }
    remoteVid.muted = false;
    remoteVid.volume = 1.0;
    remoteVid.play().catch(() => {});
    document.getElementById('activeCallStatus').textContent = 'Connected · Live';
  };

  pc.oniceconnectionstatechange = () => {
    const state = pc.iceConnectionState;
    if (state === 'connected' || state === 'completed') {
      stopRingtone();
      document.getElementById('activeCallStatus').textContent = 'Connected · Live';
    } else if (state === 'failed') {
      alert('Mahina ang signal o na-block ang connection. Subukan ulit.');
      cleanupCallUI();
    } else if (state === 'closed') {
      cleanupCallUI();
    }
  };

  return pc;
}

window.startCall = async function(callType) {
  if (!currentUser || activeTarget === 'global') return;
  const targetUser = allKnownUsers.find(u => u.id === activeTarget);
  if (!targetUser) return;

  currentCallPeer = targetUser.id;
  currentCallType = callType;
  pendingIceCandidates = new Array();

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: callType === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false
    });
  } catch (err) {
    alert('Paki-allow ang Camera at Microphone permission sa browser para makatawag.');
    cleanupCallUI();
    return;
  }

  const localVid = document.getElementById('localVideo');
  localVid.srcObject = localStream;
  localVid.muted = true;
  localVid.play().catch(() => {});
  localVid.style.display = callType === 'video' ? 'block' : 'none';
  document.getElementById('toggleCamBtn').style.display = callType === 'video' ? 'flex' : 'none';
  document.getElementById('activeCallName').textContent = targetUser.name;
  document.getElementById('activeCallStatus').textContent = 'Ringing...';
  renderAvatarContent(document.getElementById('activeCallAvatar'), targetUser.name, targetUser.avatar);
  document.getElementById('activeCallOverlay').style.display = 'flex';

  peerConnection = createPeerConnection(currentCallPeer);
  localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));

  const offer = await peerConnection.createOffer();
  await peerConnection.setLocalDescription(offer);

  socket.emit('call user', {
    toEmail: currentCallPeer,
    offer,
    callType
  });
};

window.acceptIncomingCall = async function() {
  if (!incomingOfferData) return;
  stopRingtone();
  document.title = 'Messenger App';
  const { fromEmail, fromName, fromAvatar, offer, callType } = incomingOfferData;
  currentCallPeer = fromEmail;
  currentCallType = callType;
  document.getElementById('incomingCallOverlay').style.display = 'none';

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: callType === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false
    });
  } catch (err) {
    alert('Paki-allow ang Camera at Microphone permission sa browser para masagot ang tawag.');
    socket.emit('end call', { toEmail: fromEmail, reason: 'Permission denied' });
    cleanupCallUI();
    return;
  }

  const localVid = document.getElementById('localVideo');
  localVid.srcObject = localStream;
  localVid.muted = true;
  localVid.play().catch(() => {});
  localVid.style.display = callType === 'video' ? 'block' : 'none';
  document.getElementById('toggleCamBtn').style.display = callType === 'video' ? 'flex' : 'none';
  document.getElementById('activeCallName').textContent = fromName;
  document.getElementById('activeCallStatus').textContent = 'Connecting...';
  renderAvatarContent(document.getElementById('activeCallAvatar'), fromName, fromAvatar);
  document.getElementById('activeCallOverlay').style.display = 'flex';

  peerConnection = createPeerConnection(fromEmail);
  localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));

  await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
  for (const cand of pendingIceCandidates) {
    try { await peerConnection.addIceCandidate(new RTCIceCandidate(cand)); } catch (e) {}
  }
  pendingIceCandidates = new Array();

  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);

  socket.emit('answer call', { toEmail: fromEmail, answer });
  incomingOfferData = null;
};

window.declineIncomingCall = function() {
  if (incomingOfferData) {
    socket.emit('end call', { toEmail: incomingOfferData.fromEmail, reason: 'Declined' });
  }
  cleanupCallUI();
};

window.hangupCall = function() {
  if (currentCallPeer) {
    socket.emit('end call', { toEmail: currentCallPeer, reason: 'Call ended' });
  }
  cleanupCallUI();
};

window.toggleMuteMic = function() {
  if (!localStream) return;
  isMicMuted = !isMicMuted;
  localStream.getAudioTracks().forEach(t => { t.enabled = !isMicMuted; });
  document.getElementById('muteMicBtn').classList.toggle('off', isMicMuted);
};

window.toggleCamera = function() {
  if (!localStream) return;
  isCamOff = !isCamOff;
  localStream.getVideoTracks().forEach(t => { t.enabled = !isCamOff; });
  document.getElementById('toggleCamBtn').classList.toggle('off', isCamOff);
};

socket.on('incoming call', (data) => {
  if (currentCallPeer || incomingOfferData) {
    socket.emit('end call', { toEmail: data.fromEmail, reason: 'Busy on another call' });
    return;
  }
  incomingOfferData = data;
  pendingIceCandidates = new Array();
  document.title = `📞 ${data.fromName} is calling...`;
  document.getElementById('incomingCallerName').textContent = data.fromName;
  document.getElementById('incomingCallTypeText').textContent =
    data.callType === 'video' ? 'Incoming Video Call...' : 'Incoming Voice Call...';
  renderAvatarContent(document.getElementById('incomingCallerAvatar'), data.fromName, data.fromAvatar);
  document.getElementById('incomingCallOverlay').style.display = 'flex';
  startRingtone();
});

socket.on('call answered', async ({ answer }) => {
  stopRingtone();
  if (!peerConnection) return;
  await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
  for (const cand of pendingIceCandidates) {
    try { await peerConnection.addIceCandidate(new RTCIceCandidate(cand)); } catch (e) {}
  }
  pendingIceCandidates = new Array();
  document.getElementById('activeCallStatus').textContent = 'Connected · Live';
});

socket.on('ice candidate', async ({ candidate }) => {
  if (!candidate) return;
  if (peerConnection && peerConnection.remoteDescription) {
    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) {}
  } else {
    pendingIceCandidates.push(candidate);
  }
});

socket.on('call ended', ({ reason }) => {
  cleanupCallUI();
  if (reason) alert(reason);
});

socket.on('call unavailable', ({ reason }) => {
  cleanupCallUI();
  alert(reason || 'Hindi ma-contact ang user.');
});
function renderAvatarContent(el, name, avatarUrl) {
  if (!el) return;
  if (avatarUrl) {
    el.innerHTML = `<img src="${avatarUrl}" alt="${name}">`;
  } else {
    el.textContent = (name || '?').slice(0, 2).toUpperCase();
  }
}

window.openPhotoViewer = function(name, avatarUrl, canChange) {
  document.getElementById('photoViewerTitle').textContent = name || 'Profile Photo';
  const bodyEl = document.getElementById('photoViewerBody');
  if (avatarUrl) {
    bodyEl.innerHTML = `<img src="${avatarUrl}" alt="${name}">`;
  } else {
    const initials = (name || '?').slice(0, 2).toUpperCase();
    bodyEl.innerHTML = `<div class="photo-fallback-circle">${initials}</div>`;
  }
  document.getElementById('photoChangeBtn').style.display = canChange ? 'inline-block' : 'none';
  document.getElementById('photoViewerOverlay').style.display = 'flex';
};

window.closePhotoViewer = function() {
  document.getElementById('photoViewerOverlay').style.display = 'none';
};

window.viewMyAvatar = function() {
  if (!currentUser) return;
  window.openPhotoViewer(currentUser.name, currentUser.avatar || '', true);
};

window.viewActiveChatAvatar = function() {
  if (activeTarget === 'global') return;
  const targetUser = allKnownUsers.find(u => u.id === activeTarget);
  if (targetUser) {
    window.openPhotoViewer(targetUser.name, targetUser.avatar || '', false);
  }
};

window.triggerAvatarUpload = function() {
  if (!currentUser) return;
  avatarFileInput.click();
};

avatarFileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1000;
      let targetW = img.width;
      let targetH = img.height;
      if (targetW > maxDim || targetH > maxDim) {
        if (targetW > targetH) {
          targetH = Math.round((targetH * maxDim) / targetW);
          targetW = maxDim;
        } else {
          targetW = Math.round((targetW * maxDim) / targetH);
          targetH = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
      socket.emit('update avatar', compressedDataUrl);
      window.closePhotoViewer();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
  avatarFileInput.value = '';
});
if (localStorage.getItem('darkMode') === 'true') {
  document.body.classList.add('dark-mode');
}

window.toggleDarkMode = function() {
  const isDark = document.body.classList.toggle('dark-mode');
  localStorage.setItem('darkMode', isDark);
};

window.togglePasswordVisibility = function() {
  const isHidden = passwordInput.type === 'password';
  passwordInput.type = isHidden ? 'text' : 'password';
  document.getElementById('togglePwBtn').textContent = isHidden ? '🙈' : '👁️';
};

window.setAuthMode = function(mode) {
  authMode = mode;
  authError.textContent = '';
  document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
  document.getElementById('tabRegister').classList.toggle('active', mode === 'register');
  nameInput.style.display = mode === 'register' ? 'block' : 'none';
  nameInput.required = mode === 'register';
  document.getElementById('authSubmitBtn').textContent = mode === 'register' ? 'Create Account' : 'Log In';
};

window.logoutAccount = function() {
  socket.emit('logout');
  localStorage.removeItem('savedAuth');
  currentUser = null;
  activeTarget = 'global';
  messagesArea.innerHTML = '';
  onlineUsersList.innerHTML = '';
  emailInput.value = '';
  passwordInput.value = '';
  nameInput.value = '';
  authError.textContent = '';
  loginOverlay.style.display = 'flex';
};

document.addEventListener('click', () => {
  document.querySelectorAll('.msg-wrap.show-picker').forEach(el => el.classList.remove('show-picker'));
  document.querySelectorAll('.msg-wrap.show-actions').forEach(el => el.classList.remove('show-actions'));
  document.querySelectorAll('.dots-wrap.open').forEach(el => el.classList.remove('open'));
});
loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  authError.textContent = '';
  socket.emit('auth', {
    mode: authMode,
    email: emailInput.value.trim().toLowerCase(),
    password: passwordInput.value.trim(),
    name: nameInput.value.trim(),
    deviceId
  });
});

socket.on('connect', () => {
  const saved = localStorage.getItem('savedAuth');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      socket.emit('auth', { mode: 'login', email: parsed.email, password: parsed.password, deviceId });
    } catch (e) {}
  }
});

socket.on('auth result', (res) => {
  if (!res.ok) {
    authError.textContent = res.error;
    loginOverlay.style.display = 'flex';
    return;
  }

  currentUser = res.user;
  if (emailInput.value && passwordInput.value) {
    localStorage.setItem('savedAuth', JSON.stringify({
      email: emailInput.value.trim().toLowerCase(),
      password: passwordInput.value.trim()
    }));
  }

  document.getElementById('myNameTag').textContent = currentUser.name;
  renderAvatarContent(document.getElementById('headerMyAvatar'), currentUser.name, currentUser.avatar);
  loginOverlay.style.display = 'none';
});

socket.on('avatar updated', (newAvatar) => {
  if (!currentUser) return;
  currentUser.avatar = newAvatar;
  renderAvatarContent(document.getElementById('headerMyAvatar'), currentUser.name, newAvatar);
});

window.closeForwardModal = function() {
  document.getElementById('forwardOverlay').style.display = 'none';
  textToForward = '';
};

window.openForwardModal = function(text) {
  textToForward = text;
  document.getElementById('forwardPreviewText').textContent = '"' + text + '"';
  const listEl = document.getElementById('forwardContactsList');
  listEl.innerHTML = '<p style="font-size:13px; color:var(--text-sub); text-align:center;">Loading contacts...</p>';
  document.getElementById('forwardOverlay').style.display = 'flex';
  socket.emit('get chat contacts');
};
socket.on('chat contacts', (contactEmails) => {
  activeChatContacts = new Set(contactEmails.map(e => e.toLowerCase()));
  const listEl = document.getElementById('forwardContactsList');
  if (!listEl) return;
  listEl.innerHTML = '';

  const targets = new Array();
  targets.push({ id: 'global', name: 'Global Messenger Room' });

  allKnownUsers.forEach(u => {
    if (u.id && u.id !== currentUser.email && activeChatContacts.has(u.id.toLowerCase())) {
      targets.push({ id: u.id, name: u.name });
    }
  });

  if (targets.length === 1) {
    const note = document.createElement('p');
    note.style.cssText = 'font-size:12px; color:var(--text-sub); padding:4px 2px;';
    note.textContent = 'Wala ka pang ibang naka-chat na private user maliban sa Global Room.';
    listEl.appendChild(note);
  }

  targets.forEach(t => {
    const row = document.createElement('div');
    row.className = 'fwd-contact-row';
    row.innerHTML = `<span style="font-size:14px; font-weight:600;">${t.name}</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fwd-send-btn';
    btn.textContent = 'Send ↪';
    btn.onclick = () => {
      if (!textToForward) return;
      socket.emit('chat message', { toId: t.id, text: textToForward, forwarded: true });
      btn.textContent = 'Sent ✓';
      btn.disabled = true;
      btn.style.background = '#31a24c';
    };
    row.appendChild(btn);
    listEl.appendChild(row);
  });
});

function getRoomId(e1, e2) {
  return [e1.toLowerCase(), e2.toLowerCase()].sort().join('__');
}

function getInitials(name) {
  return name.slice(0, 2).toUpperCase();
}

function safeId(str) {
  return str.replace(/[^a-z0-9]/gi, '_');
}

function removeTypingBubble() {
  const existing = document.getElementById('inChatTyping');
  if (existing) existing.remove();
}

function showTypingBubble(fromName) {
  removeTypingBubble();
  const wrap = document.createElement('div');
  wrap.id = 'inChatTyping';
  wrap.className = 'msg-wrap received';
  wrap.innerHTML = `
    <div class="sender-name">${fromName} is typing</div>
    <div class="typing-bubble">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    </div>
  `;
  messagesArea.appendChild(wrap);
  messagesArea.scrollTop = messagesArea.scrollHeight;
}

function formatReactionBadges(reactionsObj) {
  if (!reactionsObj) return '';
  const counts = {};
  for (const emoji of Object.values(reactionsObj)) {
    counts[emoji] = (counts[emoji] || 0) + 1;
  }
  return Object.entries(counts)
    .map(([emoji, count]) => `<span class="reaction-pill">${emoji} ${count > 1 ? count : ''}</span>`)
    .join('');
}

function setBubbleText(bubbleEl, text, isEdited) {
  bubbleEl.textContent = text;
  if (isEdited) {
    const tag = document.createElement('span');
    tag.className = 'edited-tag';
    tag.textContent = '(edited)';
    bubbleEl.appendChild(tag);
  }
}

function updateSeenIndicator(roomKey) {
  document.querySelectorAll('.seen-status').forEach(el => el.remove());
  if (!currentUser) return;
  const list = localStore[roomKey] || new Array();
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    if (m.fromEmail && m.fromEmail.toLowerCase() === currentUser.email) {
      if (m.seenBy && m.seenBy.length > 0) {
        const wrapEl = document.getElementById('wrap-' + m.msgId);
        if (wrapEl) {
          const seenDiv = document.createElement('div');
          seenDiv.className = 'seen-status';
          seenDiv.title = 'Seen by ' + m.seenBy.join(', ');

          m.seenBy.forEach(viewerName => {
            const matchedUser = allKnownUsers.find(u => u.name && u.name.toLowerCase() === viewerName.toLowerCase());
            const mini = document.createElement('span');
            mini.className = 'seen-mini-avatar';
            if (matchedUser && matchedUser.avatar) {
              mini.innerHTML = `<img src="${matchedUser.avatar}" alt="${viewerName}">`;
            } else {
              mini.textContent = (viewerName || '?').slice(0, 2).toUpperCase();
            }
            seenDiv.appendChild(mini);
          });

          wrapEl.appendChild(seenDiv);
          messagesArea.scrollTop = messagesArea.scrollHeight;
        }
      }
      break;
    }
  }
}
function renderMessageBubble(msg) {
  removeTypingBubble();
  const isMe = currentUser && msg.fromEmail && msg.fromEmail.toLowerCase() === currentUser.email;
  const roomKey = msg.room || (activeTarget === 'global' ? 'global' : getRoomId(currentUser.email, activeTarget));
  const msgId = msg.msgId || ('legacy_' + Math.random());

  const wrap = document.createElement('div');
  wrap.className = 'msg-wrap ' + (isMe ? 'sent' : 'received');
  wrap.id = 'wrap-' + msgId;

  const nameLabel = document.createElement('div');
  nameLabel.className = 'sender-name';
  nameLabel.textContent = (isMe ? 'You' : msg.fromName) + ' · ' + msg.time;
  wrap.appendChild(nameLabel);

  if (msg.forwarded) {
    const fwdTag = document.createElement('div');
    fwdTag.className = 'fwd-label';
    fwdTag.textContent = '↪ Forwarded';
    wrap.appendChild(fwdTag);
  }

  const bubbleRow = document.createElement('div');
  bubbleRow.className = 'bubble-row';

  const bubble = document.createElement('div');
  bubble.className = 'msg';
  bubble.id = 'msg-' + msgId;
  setBubbleText(bubble, msg.text, msg.edited);

  let pressTimer = null;
  let longPressed = false;
  const startPress = () => {
    longPressed = false;
    pressTimer = setTimeout(() => {
      longPressed = true;
      document.querySelectorAll('.msg-wrap.show-picker').forEach(el => el.classList.remove('show-picker'));
      wrap.classList.add('show-picker');
    }, 450);
  };
  const cancelPress = () => clearTimeout(pressTimer);

  bubble.addEventListener('touchstart', startPress, { passive: true });
  bubble.addEventListener('touchend', cancelPress);
  bubble.addEventListener('touchmove', cancelPress);
  bubble.addEventListener('mousedown', startPress);
  bubble.addEventListener('mouseup', cancelPress);
  bubble.addEventListener('mouseleave', cancelPress);
  bubble.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    wrap.classList.add('show-picker');
  });

  bubble.addEventListener('click', (e) => {
    e.stopPropagation();
    if (longPressed) {
      longPressed = false;
      return;
    }
    const wasShown = wrap.classList.contains('show-actions');
    document.querySelectorAll('.msg-wrap.show-actions').forEach(el => el.classList.remove('show-actions'));
    document.querySelectorAll('.dots-wrap.open').forEach(el => el.classList.remove('open'));
    if (!wasShown) wrap.classList.add('show-actions');
  });

  const picker = document.createElement('div');
  picker.className = 'react-picker';
  ['❤️', '👍', '😂'].forEach(emoji => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'react-opt';
    btn.textContent = emoji;
    btn.onclick = (e) => {
      e.stopPropagation();
      wrap.classList.remove('show-picker');
      socket.emit('react message', { room: roomKey, msgId, emoji });
    };
    picker.appendChild(btn);
  });

  bubbleRow.appendChild(bubble);
  bubbleRow.appendChild(picker);

  const actionsWrap = document.createElement('div');
  actionsWrap.className = 'msg-actions';

  const fwdBtn = document.createElement('button');
  fwdBtn.type = 'button';
  fwdBtn.className = 'fwd-btn';
  fwdBtn.title = 'Forward message';
  fwdBtn.textContent = '↪';
  fwdBtn.onclick = (e) => {
    e.stopPropagation();
    wrap.classList.remove('show-actions');
    const latestTxt = (localStore[roomKey] || new Array()).find(m => m.msgId === msgId)?.text || msg.text;
    window.openForwardModal(latestTxt);
  };
  actionsWrap.appendChild(fwdBtn);

  if (isMe && !msgId.startsWith('legacy_')) {
    const dotsWrap = document.createElement('div');
    dotsWrap.className = 'dots-wrap';

    const dotsBtn = document.createElement('button');
    dotsBtn.type = 'button';
    dotsBtn.className = 'dots-btn';
    dotsBtn.textContent = '⋮';
    dotsBtn.onclick = (e) => {
      e.stopPropagation();
      const wasOpen = dotsWrap.classList.contains('open');
      document.querySelectorAll('.dots-wrap.open').forEach(el => el.classList.remove('open'));
      if (!wasOpen) dotsWrap.classList.add('open');
    };

    const menu = document.createElement('div');
    menu.className = 'dots-menu';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.textContent = '✏️ Edit';
    editBtn.onclick = (e) => {
      e.stopPropagation();
      dotsWrap.classList.remove('open');
      wrap.classList.remove('show-actions');
      const currentTxt = (localStore[roomKey] || new Array()).find(m => m.msgId === msgId)?.text || msg.text;
      const updated = prompt('Edit message:', currentTxt);
      if (updated && updated.trim() && updated.trim() !== currentTxt) {
        socket.emit('edit message', { room: roomKey, msgId, newText: updated.trim() });
      }
    };

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'del-opt';
    delBtn.textContent = '🗑️ Delete';
    delBtn.onclick = (e) => {
      e.stopPropagation();
      dotsWrap.classList.remove('open');
      wrap.classList.remove('show-actions');
      if (confirm('Burahin ang message na ito?')) {
        socket.emit('delete message', { room: roomKey, msgId });
      }
    };

    menu.appendChild(editBtn);
    menu.appendChild(delBtn);
    dotsWrap.appendChild(dotsBtn);
    dotsWrap.appendChild(menu);
    actionsWrap.appendChild(dotsWrap);
  }

  bubbleRow.appendChild(actionsWrap);

  const pills = document.createElement('div');
  pills.className = 'reaction-pills';
  pills.id = 'rx-' + msgId;
  pills.innerHTML = formatReactionBadges(msg.reactions);

  wrap.appendChild(bubbleRow);
  wrap.appendChild(pills);
  messagesArea.appendChild(wrap);
  messagesArea.scrollTop = messagesArea.scrollHeight;
}
function renderActiveRoom() {
  messagesArea.innerHTML = '';
  if (!currentUser) return;
  const roomKey = activeTarget === 'global' ? 'global' : getRoomId(currentUser.email, activeTarget);
  const list = localStore[roomKey] || new Array();
  list.forEach(renderMessageBubble);
  updateSeenIndicator(roomKey);
  if (list.some(m => m.fromEmail && m.fromEmail.toLowerCase() !== currentUser.email && !(m.seenBy || new Array()).includes(currentUser.name))) {
    socket.emit('mark seen', { room: roomKey });
  }
}

window.openChat = function(targetId, displayName, initials, color, avatarUrl) {
  activeTarget = targetId;
  document.body.classList.add('mobile-chat-open');

  document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
  const itemEl = document.getElementById('item-' + safeId(targetId));
  if (itemEl) itemEl.classList.add('active');

  const badgeEl = document.getElementById('badge-' + safeId(targetId));
  if (badgeEl) badgeEl.style.display = 'none';

  const onlineCount = Math.max(1, allKnownUsers.filter(u => u.online).length);
  const headerNameEl = document.getElementById('headerName');
  const headerStatusEl = document.getElementById('headerStatus');
  const hAvatar = document.getElementById('headerAvatar');
  const iAvatar = document.getElementById('infoAvatar');
  const globeBarEl = document.getElementById('globeBarWrap');
  const callBtnsEl = document.getElementById('privateCallBtns');

  if (targetId === 'global') {
    if (globeBarEl) globeBarEl.style.display = 'block';
    if (callBtnsEl) callBtnsEl.style.display = 'none';
    hAvatar.style.display = 'none';
    iAvatar.style.display = 'none';
    headerNameEl.textContent = `● ${onlineCount} Online`;
    headerNameEl.style.color = '#31a24c';
    headerStatusEl.style.display = 'none';
  } else {
    if (globeBarEl) globeBarEl.style.display = 'none';
    if (callBtnsEl) callBtnsEl.style.display = 'flex';
    hAvatar.style.display = 'flex';
    iAvatar.style.display = 'flex';
    hAvatar.style.background = color;
    iAvatar.style.background = color;
    renderAvatarContent(hAvatar, initials, avatarUrl);
    renderAvatarContent(iAvatar, initials, avatarUrl);
    headerNameEl.textContent = displayName;
    headerNameEl.style.color = '';
    headerStatusEl.textContent = '● Private Chat';
    headerStatusEl.style.display = 'inline';
  }

  document.getElementById('infoName').textContent = displayName;
  document.getElementById('infoDesc').textContent = targetId === 'global'
    ? 'Lahat ng online ay kasali sa room na ito.'
    : 'Private 1-on-1 conversation kay ' + displayName + '.';

  if (targetId !== 'global') socket.emit('get private history', targetId);
  renderActiveRoom();
};

socket.on('users update', (usersList) => {
  allKnownUsers = usersList;

  const onlineCount = Math.max(1, usersList.filter(u => u.online).length);
  const globeEl = document.getElementById('globeStatusIcon');
  if (globeEl) {
    globeEl.classList.toggle('lit', onlineCount >= 2);
    globeEl.title = onlineCount >= 2 ? `${onlineCount} Online` : '1 Online';
  }

  const globeBarEl = document.getElementById('globeBarWrap');
  if (globeBarEl) {
    globeBarEl.style.display = activeTarget === 'global' ? 'block' : 'none';
  }

  const callBtnsEl = document.getElementById('privateCallBtns');
  if (callBtnsEl) {
    callBtnsEl.style.display = activeTarget === 'global' ? 'none' : 'flex';
  }

  if (activeTarget === 'global') {
    const headerNameEl = document.getElementById('headerName');
    const headerStatusEl = document.getElementById('headerStatus');
    const hAvatar = document.getElementById('headerAvatar');
    if (hAvatar) hAvatar.style.display = 'none';
    if (headerNameEl) {
      headerNameEl.textContent = `● ${onlineCount} Online`;
      headerNameEl.style.color = '#31a24c';
    }
    if (headerStatusEl) headerStatusEl.style.display = 'none';
  }

  if (!currentUser) return;

  const currentRoom = activeTarget === 'global' ? 'global' : getRoomId(currentUser.email, activeTarget);
  updateSeenIndicator(currentRoom);

  if (activeTarget !== 'global') {
    const activeUser = usersList.find(u => u.id === activeTarget);
    if (activeUser) {
      renderAvatarContent(document.getElementById('headerAvatar'), getInitials(activeUser.name), activeUser.avatar);
      renderAvatarContent(document.getElementById('infoAvatar'), getInitials(activeUser.name), activeUser.avatar);
    }
  }

  const others = usersList.filter(u => u.id && u.id !== currentUser.email);
  onlineUsersList.innerHTML = '';

  if (others.length === 0) {
    onlineUsersList.innerHTML = '<p style="font-size:13px; color:var(--text-sub); padding:10px 16px;">Wala pang ibang users...</p>';
    return;
  }

  others.forEach(({ id, name, avatar, online }) => {
    const sid = safeId(id);
    const div = document.createElement('div');
    div.className = 'chat-item' + (activeTarget === id ? ' active' : '');
    div.id = 'item-' + sid;
    div.onclick = () => window.openChat(id, name, getInitials(name), '#31a24c', avatar || '');

    const dotColor = online ? '#31a24c' : '#9ca3af';
    const statusText = online ? 'Online · Tap to chat' : 'Offline · Tap to message';
    const avatarInner = avatar ? `<img src="${avatar}" alt="${name}">` : getInitials(name);

    div.innerHTML = `
      <div class="avatar-wrap">
        <div class="avatar" style="background:#31a24c;">${avatarInner}</div>
        <div class="online-dot" style="background:${dotColor};"></div>
      </div>
      <div class="chat-meta">
        <h4>${name}</h4>
        <p id="preview-${sid}">${statusText}</p>
      </div>
      <span class="unread-badge" id="badge-${sid}">New</span>
    `;
    onlineUsersList.appendChild(div);
  });
});

socket.on('room history', ({ room, messages }) => {
  localStore[room] = messages;
  if (!currentUser) return;
  const currentRoom = activeTarget === 'global' ? 'global' : getRoomId(currentUser.email, activeTarget);
  if (room === currentRoom) renderActiveRoom();
});

socket.on('room seen', ({ room, viewerName }) => {
  if (!currentUser) return;
  const list = localStore[room] || new Array();
  list.forEach(m => {
    if (m.fromEmail && m.fromEmail.toLowerCase() === currentUser.email) {
      if (!m.seenBy) m.seenBy = new Array();
      if (!m.seenBy.includes(viewerName)) m.seenBy.push(viewerName);
    }
  });
  const currentRoom = activeTarget === 'global' ? 'global' : getRoomId(currentUser.email, activeTarget);
  if (room === currentRoom) updateSeenIndicator(room);
});

socket.on('typing', ({ room, fromName, isTyping }) => {
  if (!currentUser) return;
  const currentRoom = activeTarget === 'global' ? 'global' : getRoomId(currentUser.email, activeTarget);
  if (room === currentRoom) {
    if (isTyping) showTypingBubble(fromName);
    else removeTypingBubble();
  }
});

socket.on('message reacted', ({ room, msgId, reactions }) => {
  const target = (localStore[room] || new Array()).find(m => m.msgId === msgId);
  if (target) target.reactions = reactions;
  const pillsEl = document.getElementById('rx-' + msgId);
  if (pillsEl) pillsEl.innerHTML = formatReactionBadges(reactions);
});

socket.on('message edited', ({ room, msgId, newText }) => {
  const target = (localStore[room] || new Array()).find(m => m.msgId === msgId);
  if (target) {
    target.text = newText;
    target.edited = true;
  }
  const bubbleEl = document.getElementById('msg-' + msgId);
  if (bubbleEl) setBubbleText(bubbleEl, newText, true);
});

socket.on('message deleted', ({ room, msgId }) => {
  if (localStore[room]) {
    localStore[room] = localStore[room].filter(m => m.msgId !== msgId);
  }
  const wrapEl = document.getElementById('wrap-' + msgId);
  if (wrapEl) wrapEl.remove();
});

socket.on('chat message', ({ room, message }) => {
  if (!localStore[room]) localStore[room] = new Array();
  localStore[room].push(message);
  if (!currentUser) return;

  const isMe = message.fromEmail === currentUser.email;
  if (!isMe) playNotificationSound();

  const targetId = room === 'global' ? 'global' : (isMe ? message.toEmail : message.fromEmail);
  const previewEl = document.getElementById('preview-' + safeId(targetId));
  if (previewEl) previewEl.textContent = (isMe ? 'You: ' : '') + message.text;

  const currentRoom = activeTarget === 'global' ? 'global' : getRoomId(currentUser.email, activeTarget);
  if (room === currentRoom) {
    renderMessageBubble(message);
    updateSeenIndicator(room);
    if (!isMe && document.visibilityState === 'visible') {
      socket.emit('mark seen', { room });
    }
  } else {
    const badgeEl = document.getElementById('badge-' + safeId(targetId));
    if (badgeEl) badgeEl.style.display = 'inline-block';
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && currentUser) {
    const currentRoom = activeTarget === 'global' ? 'global' : getRoomId(currentUser.email, activeTarget);
    socket.emit('mark seen', { room: currentRoom });
  }
});

messageInput.addEventListener('input', () => {
  socket.emit('typing', { toId: activeTarget, isTyping: true });
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    socket.emit('typing', { toId: activeTarget, isTyping: false });
  }, 1500);
});

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  clearTimeout(typingTimeout);
  socket.emit('typing', { toId: activeTarget, isTyping: false });
  socket.emit('chat message', { toId: activeTarget, text: text });
  messageInput.value = '';
});
