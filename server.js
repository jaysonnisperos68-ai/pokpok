const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const mongoose = require('mongoose');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingTimeout: 60000,
  pingInterval: 25000
});

app.use(express.static(path.join(__dirname, 'public')));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  nameLower: { type: String, required: true, unique: true }
});

const messageSchema = new mongoose.Schema({
  room: { type: String, required: true, index: true },
  from: { type: String, required: true },
  to: { type: String, required: true },
  text: { type: String, required: true },
  time: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const UserModel = mongoose.model('User', userSchema);
const MessageModel = mongoose.model('Message', messageSchema);

const MONGO_URI = process.env.MONGO_URI || '';
let dbConnected = false;

if (MONGO_URI) {
  mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 })
    .then(() => {
      dbConnected = true;
      console.log('Connected to MongoDB Atlas!');
    })
    .catch((err) => {
      dbConnected = false;
      console.error('MongoDB connection error:', err.message);
    });
}

const memUsers = new Set();
const memHistory = { global: new Array() };
const onlineSockets = {};

function getRoomId(user1, user2) {
  return [user1.toLowerCase(), user2.toLowerCase()].sort().join('__');
}

async function broadcastUsers() {
  const activeLower = new Set(Object.values(onlineSockets).map(n => n.toLowerCase()));
  let allNames = Array.from(memUsers);

  if (dbConnected) {
    try {
      const dbUsers = await UserModel.find({}).lean();
      allNames = dbUsers.map(u => u.name);
    } catch (e) {
      console.error('DB read users error:', e.message);
    }
  }

  const list = allNames.map((name) => ({
    name,
    online: activeLower.has(name.toLowerCase())
  }));
  io.emit('users update', list);
}

io.on('connection', (socket) => {
  socket.on('register', async (username) => {
    const cleanName = (username || '').trim();
    if (!cleanName) return;

    onlineSockets[socket.id] = cleanName;
    socket.username = cleanName;
    memUsers.add(cleanName);

    if (dbConnected) {
      try {
        await UserModel.updateOne(
          { nameLower: cleanName.toLowerCase() },
          { $setOnInsert: { name: cleanName, nameLower: cleanName.toLowerCase() } },
          { upsert: true }
        );
        const globalMsgs = await MessageModel.find({ room: 'global' }).sort({ createdAt: 1 }).limit(100).lean();
        socket.emit('room history', { room: 'global', messages: globalMsgs });
      } catch (e) {
        socket.emit('room history', { room: 'global', messages: memHistory.global || new Array() });
      }
    } else {
      socket.emit('room history', { room: 'global', messages: memHistory.global || new Array() });
    }

    broadcastUsers();
  });

  socket.on('typing', ({ to, isTyping }) => {
    if (!socket.username) return;
    if (to === 'global') {
      socket.broadcast.emit('typing', { room: 'global', from: socket.username, isTyping });
    } else {
      const roomId = getRoomId(socket.username, to);
      for (const [id, name] of Object.entries(onlineSockets)) {
        if (name.toLowerCase() === to.toLowerCase()) {
          io.to(id).emit('typing', { room: roomId, from: socket.username, isTyping });
        }
      }
    }
  });

  socket.on('chat message', async ({ to, text }) => {
    if (!socket.username || !text) return;

    const roomId = to === 'global' ? 'global' : getRoomId(socket.username, to);
    const msgData = {
      room: roomId,
      from: socket.username,
      to: to,
      text: text,
      time: new Date().toLocaleTimeString('en-PH', {
        timeZone: 'Asia/Manila',
        hour: '2-digit',
        minute: '2-digit'
      })
    };

    if (to === 'global') {
      io.emit('chat message', { room: 'global', message: msgData });
    } else {
      for (const [id, name] of Object.entries(onlineSockets)) {
        if (name.toLowerCase() === to.toLowerCase() || name.toLowerCase() === socket.username.toLowerCase()) {
          io.to(id).emit('chat message', { room: roomId, message: msgData });
        }
      }
    }

    if (!memHistory[roomId]) memHistory[roomId] = new Array();
    memHistory[roomId].push(msgData);

    if (dbConnected) {
      MessageModel.create(msgData).catch((e) => console.error('DB save msg error:', e.message));
    }
  });

  socket.on('get private history', async (otherUser) => {
    if (!socket.username) return;
    const roomId = getRoomId(socket.username, otherUser);

    if (dbConnected) {
      try {
        const msgs = await MessageModel.find({ room: roomId }).sort({ createdAt: 1 }).limit(100).lean();
        socket.emit('room history', { room: roomId, messages: msgs });
        return;
      } catch (e) {
        console.error('DB history error:', e.message);
      }
    }
    socket.emit('room history', { room: roomId, messages: memHistory[roomId] || new Array() });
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
