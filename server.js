const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingTimeout: 60000,
  pingInterval: 25000
});

app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'chat-data.json');

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        knownUsers: new Set(parsed.knownUsers || []),
        roomHistory: parsed.roomHistory || { global: [] }
      };
    }
  } catch (err) {
    console.error('Error loading chat data:', err);
  }
  return {
    knownUsers: new Set(),
    roomHistory: { global: [] }
  };
}

const saved = loadData();
const onlineSockets = {};
const knownUsers = saved.knownUsers;
const roomHistory = saved.roomHistory;

function saveData() {
  try {
    const payload = {
      knownUsers: Array.from(knownUsers),
      roomHistory: roomHistory
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch (err) {
    console.error('Error saving chat data:', err);
  }
}

function getRoomId(user1, user2) {
  return [user1.toLowerCase(), user2.toLowerCase()].sort().join('__');
}

function broadcastUsers() {
  const activeLower = new Set(Object.values(onlineSockets).map(n => n.toLowerCase()));
  const list = Array.from(knownUsers).map((name) => ({
    name,
    online: activeLower.has(name.toLowerCase())
  }));
  io.emit('users update', list);
}

io.on('connection', (socket) => {
  socket.on('register', (username) => {
    const cleanName = (username || '').trim();
    if (!cleanName) return;

    onlineSockets[socket.id] = cleanName;
    socket.username = cleanName;

    const alreadyExists = Array.from(knownUsers).some(
      u => u.toLowerCase() === cleanName.toLowerCase()
    );
    if (!alreadyExists) {
      knownUsers.add(cleanName);
      saveData();
    }

    socket.emit('room history', { room: 'global', messages: roomHistory.global || [] });
    broadcastUsers();
  });

  socket.on('chat message', ({ to, text }) => {
    if (!socket.username || !text) return;

    const msgData = {
      from: socket.username,
      to: to,
      text: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    if (to === 'global') {
      if (!roomHistory.global) roomHistory.global = [];
      roomHistory.global.push(msgData);
      saveData();
      io.emit('chat message', { room: 'global', message: msgData });
    } else {
      const roomId = getRoomId(socket.username, to);
      if (!roomHistory[roomId]) roomHistory[roomId] = [];
      roomHistory[roomId].push(msgData);
      saveData();

      for (const [id, name] of Object.entries(onlineSockets)) {
        if (name.toLowerCase() === to.toLowerCase() || name.toLowerCase() === socket.username.toLowerCase()) {
          io.to(id).emit('chat message', { room: roomId, message: msgData });
        }
      }
    }
  });

  socket.on('get private history', (otherUser) => {
    if (!socket.username) return;
    const roomId = getRoomId(socket.username, otherUser);
    socket.emit('room history', { room: roomId, messages: roomHistory[roomId] || [] });
  });

  socket.on('disconnect', () => {
    delete onlineSockets[socket.id];
    broadcastUsers();
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
