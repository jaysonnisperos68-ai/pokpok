const socket = io();
const username = (prompt("Ilagay ang pangalan mo sa chat:") || "User_" + Math.floor(Math.random() * 100)).trim();
document.getElementById('myNameTag').textContent = username;

let activeTarget = 'global';
const localStore = { global: [] };
let typingTimeout = null;

const chatForm = document.getElementById('chatForm');
const messageInput = document.getElementById('messageInput');
const messagesArea = document.getElementById('messagesArea');
const onlineUsersList = document.getElementById('onlineUsersList');
const typingIndicator = document.getElementById('typingIndicator');

if (localStorage.getItem('darkMode') === 'true') {
  document.body.classList.add('dark-mode');
}

function toggleDarkMode() {
  const isDark = document.body.classList.toggle('dark-mode');
  localStorage.setItem('darkMode', isDark);
}

socket.on('connect', () => {
  socket.emit('register', username);
});

function getRoomId(u1, u2) {
  return [u1.toLowerCase(), u2.toLowerCase()].sort().join('__');
}

function getInitials(name) {
  return name.slice(0, 2).toUpperCase();
}

function renderMessageBubble(msg) {
  const isMe = msg.from.toLowerCase() === username.toLowerCase();
  const wrap = document.createElement('div');
  wrap.className = 'msg-wrap ' + (isMe ? 'sent' : 'received');

  const nameLabel = document.createElement('div');
  nameLabel.className = 'sender-name';
  nameLabel.textContent = (isMe ? 'You' : msg.from) + ' · ' + msg.time;

  const bubble = document.createElement('div');
  bubble.className = 'msg';
  bubble.textContent = msg.text;

  wrap.appendChild(nameLabel);
  wrap.appendChild(bubble);
  messagesArea.appendChild(wrap);
  messagesArea.scrollTop = messagesArea.scrollHeight;
}

function renderActiveRoom() {
  messagesArea.innerHTML = '';
  typingIndicator.textContent = '';
  const roomKey = activeTarget === 'global' ? 'global' : getRoomId(username, activeTarget);
  const list = localStore[roomKey] || [];
  list.forEach(renderMessageBubble);
}

function openChat(target, displayName, initials, color) {
  activeTarget = target;
  document.body.classList.add('mobile-chat-open');

  document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
  const itemEl = document.getElementById('item-' + target);
  if (itemEl) itemEl.classList.add('active');

  const badgeEl = document.getElementById('badge-' + target);
  if (badgeEl) badgeEl.style.display = 'none';

  document.getElementById('headerName').textContent = displayName;
  document.getElementById('headerStatus').textContent = target === 'global' ? '● Public Room' : '● Private Chat';
  document.getElementById('infoName').textContent = displayName;
  document.getElementById('infoDesc').textContent = target === 'global'
    ? 'Lahat ng online ay kasali sa room na ito.'
    : 'Private 1-on-1 conversation kay ' + displayName + '.';

  const hAvatar = document.getElementById('headerAvatar');
  const iAvatar = document.getElementById('infoAvatar');
  hAvatar.textContent = initials;
  iAvatar.textContent = initials;
  hAvatar.style.background = color;
  iAvatar.style.background = color;

  if (target !== 'global') {
    socket.emit('get private history', target);
  }
  renderActiveRoom();
}

socket.on('users update', (usersList) => {
  const others = usersList.filter(u => u.name && u.name.toLowerCase() !== username.toLowerCase());
  onlineUsersList.innerHTML = '';

  if (others.length === 0) {
    onlineUsersList.innerHTML = '<p style="font-size:13px; color:var(--text-sub); padding:10px 16px;">Wala pang ibang users...</p>';
    return;
  }

  others.forEach(({ name, online }) => {
    const div = document.createElement('div');
    div.className = 'chat-item' + (activeTarget.toLowerCase() === name.toLowerCase() ? ' active' : '');
    div.id = 'item-' + name;
    div.onclick = () => openChat(name, name, getInitials(name), '#31a24c');

    const dotColor = online ? '#31a24c' : '#9ca3af';
    const statusText = online ? 'Online · Tap to chat' : 'Offline · Tap to message';

    div.innerHTML = `
      <div class="avatar-wrap">
        <div class="avatar" style="background:#31a24c;">${getInitials(name)}</div>
        <div class="online-dot" style="background:${dotColor};"></div>
      </div>
      <div class="chat-meta">
        <h4>${name}</h4>
        <p id="preview-${name}">${statusText}</p>
      </div>
      <span class="unread-badge" id="badge-${name}">New</span>
    `;
    onlineUsersList.appendChild(div);
  });
});

socket.on('room history', ({ room, messages }) => {
  localStore[room] = messages;
  const currentRoom = activeTarget === 'global' ? 'global' : getRoomId(username, activeTarget);
  if (room === currentRoom) {
    renderActiveRoom();
  }
});

socket.on('typing', ({ room, from, isTyping }) => {
  const currentRoom = activeTarget === 'global' ? 'global' : getRoomId(username, activeTarget);
  if (room === currentRoom) {
    typingIndicator.textContent = isTyping ? `${from} is typing...` : '';
  }
});

socket.on('chat message', ({ room, message }) => {
  if (!localStore[room]) localStore[room] = [];
  localStore[room].push(message);

  const isMe = message.from.toLowerCase() === username.toLowerCase();
  const targetKey = room === 'global' ? 'global' : (isMe ? message.to : message.from);
  const previewEl = document.getElementById('preview-' + targetKey);
  if (previewEl) {
    previewEl.textContent = (isMe ? 'You: ' : '') + message.text;
  }

  const currentRoom = activeTarget === 'global' ? 'global' : getRoomId(username, activeTarget);
  if (room === currentRoom) {
    typingIndicator.textContent = '';
    renderMessageBubble(message);
  } else {
    const badgeEl = document.getElementById('badge-' + targetKey);
    if (badgeEl) badgeEl.style.display = 'inline-block';
  }
});

messageInput.addEventListener('input', () => {
  socket.emit('typing', { to: activeTarget, isTyping: true });
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    socket.emit('typing', { to: activeTarget, isTyping: false });
  }, 1500);
});

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  clearTimeout(typingTimeout);
  socket.emit('typing', { to: activeTarget, isTyping: false });
  socket.emit('chat message', { to: activeTarget, text: text });
  messageInput.value = '';
});
