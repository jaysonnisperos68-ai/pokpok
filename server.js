const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingTimeout: 60000,
  pingInterval: 25000
});

app.use(express.static(path.join(__dirname, 'public')));

const onlineSockets = {};
const knownUsers = new Set();
const roomHistory = {
  global: []
};

function getRoomId(user1, user2) {
  return [user1, user2].sort().join('__');
}

function broadcastUsers() {
  const activeSet = new Set(Object.values(onlineSockets));
  const list = Array.from(knownUsers).map((name) => ({
    name,
    online: activeSet.has(name)
  }));
  io.emit('users update', list);
}

io.on('connection', (socket) => {
  socket.on('register', (username) => {
    const cleanName = (username || '').trim();
    if (!cleanName) return;

    onlineSockets[socket.id] = cleanName;
    socket.username = cleanName;
    knownUsers.add(cleanName);

    socket.emit('room history', { room: 'global', messages: roomHistory.global });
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
      roomHistory.global.push(msgData);
      io.emit('chat message', { room: 'global', message: msgData });
    } else {
      const roomId = getRoomId(socket.username, to);
      if (!roomHistory[roomId]) roomHistory[roomId] = [];
      roomHistory[roomId].push(msgData);

      for (const [id, name] of Object.entries(onlineSockets)) {
        if (name === to || name === socket.username) {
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

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
