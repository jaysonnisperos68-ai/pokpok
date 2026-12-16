const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingTimeout: 20000,
  pingInterval: 10000,
  maxHttpBufferSize: 5e6
});

app.use(express.static(path.join(__dirname, 'public')));

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  passwordHash: { type: String, required: true },
  avatar: { type: String, default: '' }
});

const messageSchema = new mongoose.Schema({
  msgId: { type: String, index: true },
  room: { type: String, required: true, index: true },
  fromEmail: { type: String, required: true },
  fromName: { type: String, required: true },
  toEmail: { type: String, required: true },
  text: { type: String, required: true },
  time: { type: String, required: true },
  forwarded: { type: Boolean, default: false },
  edited: { type: Boolean, default: false },
  seenBy: { type: [String], default: [] },
  reactions: { type: Object, default: {} },
  createdAt: { type: Date, default: Date.now }
}, { strict: false });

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

const memUsers = new Map();
const memHistory = { global: new Array() };
const onlineSockets = {};

function hashPassword(pw) {
  return crypto.createHash('sha256').update(pw).digest('hex');
}

function getRoomId(email1, email2) {
  return [email1.toLowerCase(), email2.toLowerCase()].sort().join('__');
}

function isEmailAlreadyLoggedIn(email, currentSocketId, deviceId) {
  const target = email.toLowerCase();
  for (const [id, u] of Object.entries(onlineSockets)) {
    if (id !== currentSocketId && u.email.toLowerCase() === target) {
      if (deviceId && u.deviceId === deviceId) {
        delete onlineSockets[id];
        return false;
      }
      return true;
    }
  }
  return false;
}

async function broadcastUsers() {
  const activeEmails = new Set(Object.values(onlineSockets).map(u => u.email.toLowerCase()));
  let allUsers = Array.from(memUsers.values());

  if (dbConnected) {
    try {
      const dbUsers = await UserModel.find({}).lean();
      allUsers = dbUsers.map(u => ({ email: u.email, name: u.name, avatar: u.avatar || '' }));
    } catch (e) {}
  }

  const seen = new Set();
  const list = new Array();
  for (const u of allUsers) {
    if (!u.email) continue;
    const key = u.email.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      list.push({ id: key, name: u.name, avatar: u.avatar || '', online: activeEmails.has(key) });
    }
  }
  io.emit('users update', list);
}
io.on('connection', (socket) => {
  socket.on('auth', async ({ mode, email, password, name, deviceId }) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();
    const cleanName = (name || '').trim();

    if (!cleanEmail || !cleanPass) {
      return socket.emit('auth result', { ok: false, error: 'Ilagay ang email at password.' });
    }
    if (isEmailAlreadyLoggedIn(cleanEmail, socket.id, deviceId)) {
      return socket.emit('auth result', { ok: false, error: 'Naka-log in na ang account na ito sa ibang device.' });
    }

    const pwHash = hashPassword(cleanPass);

    if (dbConnected) {
      try {
        const existing = await UserModel.findOne({ email: cleanEmail });
        if (mode === 'register') {
          if (!cleanName) return socket.emit('auth result', { ok: false, error: 'Ilagay ang display name mo.' });
          if (existing) return socket.emit('auth result', { ok: false, error: 'Ginagamit na ang email na ito.' });
          await UserModel.create({ email: cleanEmail, name: cleanName, passwordHash: pwHash, avatar: '' });
          socket.user = { email: cleanEmail, name: cleanName, avatar: '', deviceId };
        } else {
          if (!existing) return socket.emit('auth result', { ok: false, error: 'Walang account sa email na ito.' });
          if (existing.passwordHash !== pwHash) return socket.emit('auth result', { ok: false, error: 'Maling password.' });
          socket.user = { email: cleanEmail, name: existing.name, avatar: existing.avatar || '', deviceId };
        }

        onlineSockets[socket.id] = socket.user;
        socket.emit('auth result', { ok: true, user: socket.user });
        const globalMsgs = await MessageModel.find({ room: 'global' }).sort({ createdAt: 1 }).limit(100).lean();
        socket.emit('room history', { room: 'global', messages: globalMsgs });
        broadcastUsers();
        return;
      } catch (e) {
        return socket.emit('auth result', { ok: false, error: 'Database error: ' + e.message });
      }
    }

    const existingMem = memUsers.get(cleanEmail);
    if (mode === 'register') {
      if (!cleanName) return socket.emit('auth result', { ok: false, error: 'Ilagay ang display name mo.' });
      if (existingMem) return socket.emit('auth result', { ok: false, error: 'Ginagamit na ang email na ito.' });
      memUsers.set(cleanEmail, { email: cleanEmail, name: cleanName, passwordHash: pwHash, avatar: '' });
      socket.user = { email: cleanEmail, name: cleanName, avatar: '', deviceId };
    } else {
      if (!existingMem || existingMem.passwordHash !== pwHash) return socket.emit('auth result', { ok: false, error: 'Maling email o password.' });
      socket.user = { email: cleanEmail, name: existingMem.name, avatar: existingMem.avatar || '', deviceId };
    }

    onlineSockets[socket.id] = socket.user;
    socket.emit('auth result', { ok: true, user: socket.user });
    socket.emit('room history', { room: 'global', messages: memHistory.global || new Array() });
    broadcastUsers();
  });

  socket.on('update avatar', async (avatarDataUrl) => {
    if (!socket.user || typeof avatarDataUrl !== 'string') return;
    const email = socket.user.email;
    socket.user.avatar = avatarDataUrl;
    if (onlineSockets[socket.id]) onlineSockets[socket.id].avatar = avatarDataUrl;
    const memUser = memUsers.get(email);
    if (memUser) memUser.avatar = avatarDataUrl;

    if (dbConnected) {
      try {
        await UserModel.updateOne({ email }, { $set: { avatar: avatarDataUrl } });
      } catch (e) {}
    }
    socket.emit('avatar updated', avatarDataUrl);
    broadcastUsers();
  });

  socket.on('logout', () => {
    delete onlineSockets[socket.id];
    socket.user = null;
    broadcastUsers();
  });
  // WebRTC Call & Video Call Signaling
  socket.on('call user', ({ toEmail, offer, callType }) => {
    if (!socket.user || !toEmail) return;
    const target = toEmail.toLowerCase();
    let sent = false;
    for (const [id, u] of Object.entries(onlineSockets)) {
      if (u.email.toLowerCase() === target) {
        io.to(id).emit('incoming call', {
          fromEmail: socket.user.email,
          fromName: socket.user.name,
          fromAvatar: socket.user.avatar || '',
          offer,
          callType
        });
        sent = true;
      }
    }
    if (!sent) socket.emit('call unavailable', { reason: 'Offline ang kausap mo ngayon.' });
  });

  socket.on('answer call', ({ toEmail, answer }) => {
    if (!socket.user || !toEmail) return;
    const target = toEmail.toLowerCase();
    for (const [id, u] of Object.entries(onlineSockets)) {
      if (u.email.toLowerCase() === target) {
        io.to(id).emit('call answered', { fromEmail: socket.user.email, answer });
      }
    }
  });

  socket.on('ice candidate', ({ toEmail, candidate }) => {
    if (!socket.user || !toEmail || !candidate) return;
    const target = toEmail.toLowerCase();
    for (const [id, u] of Object.entries(onlineSockets)) {
      if (u.email.toLowerCase() === target) {
        io.to(id).emit('ice candidate', { fromEmail: socket.user.email, candidate });
      }
    }
  });

  socket.on('end call', ({ toEmail, reason }) => {
    if (!socket.user || !toEmail) return;
    const target = toEmail.toLowerCase();
    for (const [id, u] of Object.entries(onlineSockets)) {
      if (u.email.toLowerCase() === target) {
        io.to(id).emit('call ended', { fromEmail: socket.user.email, reason: reason || 'Call ended' });
      }
    }
  });

  socket.on('typing', ({ toId, isTyping }) => {
    if (!socket.user) return;
    if (toId === 'global') {
      socket.broadcast.emit('typing', { room: 'global', fromName: socket.user.name, isTyping });
    } else {
      const roomId = getRoomId(socket.user.email, toId);
      for (const [id, u] of Object.entries(onlineSockets)) {
        if (u.email === toId.toLowerCase()) io.to(id).emit('typing', { room: roomId, fromName: socket.user.name, isTyping });
      }
    }
  });

  socket.on('chat message', async ({ toId, text, forwarded }) => {
    if (!socket.user || !text) return;
    const targetId = toId === 'global' ? 'global' : toId.toLowerCase();
    const roomId = targetId === 'global' ? 'global' : getRoomId(socket.user.email, targetId);
    const msgId = 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const msgData = {
      msgId, room: roomId, fromEmail: socket.user.email, fromName: socket.user.name, toEmail: targetId,
      text, forwarded: !!forwarded, seenBy: [], reactions: {},
      time: new Date().toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit' })
    };

    if (targetId === 'global') {
      io.emit('chat message', { room: 'global', message: msgData });
    } else {
      for (const [id, u] of Object.entries(onlineSockets)) {
        if (u.email === targetId || u.email === socket.user.email) io.to(id).emit('chat message', { room: roomId, message: msgData });
      }
    }

    if (!memHistory[roomId]) memHistory[roomId] = new Array();
    memHistory[roomId].push(msgData);
    if (dbConnected) MessageModel.create(msgData).catch((e) => console.error('DB save msg error:', e.message));
  });
  socket.on('mark seen', async ({ room }) => {
    if (!socket.user || !room) return;
    const viewerEmail = socket.user.email.toLowerCase();
    const viewerName = socket.user.name;

    const list = memHistory[room] || new Array();
    list.forEach(m => {
      if (m.fromEmail && m.fromEmail.toLowerCase() !== viewerEmail) {
        if (!m.seenBy) m.seenBy = new Array();
        if (!m.seenBy.includes(viewerName)) m.seenBy.push(viewerName);
      }
    });

    if (dbConnected) {
      try {
        await MessageModel.updateMany(
          { room, fromEmail: { $ne: viewerEmail }, seenBy: { $ne: viewerName } },
          { $addToSet: { seenBy: viewerName } }
        );
      } catch (e) {}
    }

    if (room === 'global') {
      io.emit('room seen', { room: 'global', viewerName, viewerEmail });
    } else {
      const parts = room.split('__');
      for (const [id, u] of Object.entries(onlineSockets)) {
        if (parts.includes(u.email.toLowerCase())) {
          io.to(id).emit('room seen', { room, viewerName, viewerEmail });
        }
      }
    }
  });

  socket.on('react message', async ({ room, msgId, emoji }) => {
    if (!socket.user || !room || !msgId || !emoji) return;
    const userEmail = socket.user.email;
    let updatedReactions = {};
    const targetMem = (memHistory[room] || new Array()).find(m => m.msgId === msgId);
    if (targetMem) {
      if (!targetMem.reactions) targetMem.reactions = {};
      if (targetMem.reactions[userEmail] === emoji) delete targetMem.reactions[userEmail];
      else targetMem.reactions[userEmail] = emoji;
      updatedReactions = targetMem.reactions;
    }
    if (dbConnected) {
      try {
        const doc = await MessageModel.findOne({ msgId });
        if (doc) {
          const rx = doc.reactions || {};
          if (rx[userEmail] === emoji) delete rx[userEmail];
          else rx[userEmail] = emoji;
          doc.reactions = rx;
          doc.markModified('reactions');
          await doc.save();
          updatedReactions = rx;
        }
      } catch (e) {}
    }
    if (room === 'global') io.emit('message reacted', { room, msgId, reactions: updatedReactions });
    else {
      const parts = room.split('__');
      for (const [id, u] of Object.entries(onlineSockets)) {
        if (parts.includes(u.email.toLowerCase())) io.to(id).emit('message reacted', { room, msgId, reactions: updatedReactions });
      }
    }
  });

  socket.on('edit message', async ({ room, msgId, newText }) => {
    if (!socket.user || !room || !msgId || !newText) return;
    const userEmail = socket.user.email;
    const cleanText = newText.trim();
    if (!cleanText) return;

    const targetMem = (memHistory[room] || new Array()).find(m => m.msgId === msgId && m.fromEmail === userEmail);
    if (targetMem) {
      targetMem.text = cleanText;
      targetMem.edited = true;
    }

    if (dbConnected) {
      try {
        await MessageModel.updateOne({ msgId, fromEmail: userEmail }, { $set: { text: cleanText, edited: true } });
      } catch (e) {}
    }

    if (room === 'global') io.emit('message edited', { room, msgId, newText: cleanText });
    else {
      const parts = room.split('__');
      for (const [id, u] of Object.entries(onlineSockets)) {
        if (parts.includes(u.email.toLowerCase())) io.to(id).emit('message edited', { room, msgId, newText: cleanText });
      }
    }
  });

  socket.on('delete message', async ({ room, msgId }) => {
    if (!socket.user || !room || !msgId) return;
    const userEmail = socket.user.email;
    if (memHistory[room]) {
      memHistory[room] = memHistory[room].filter(m => !(m.msgId === msgId && m.fromEmail === userEmail));
    }
    if (dbConnected) {
      try {
        await MessageModel.deleteOne({ msgId, fromEmail: userEmail });
      } catch (e) {}
    }
    if (room === 'global') io.emit('message deleted', { room, msgId });
    else {
      const parts = room.split('__');
      for (const [id, u] of Object.entries(onlineSockets)) {
        if (parts.includes(u.email.toLowerCase())) io.to(id).emit('message deleted', { room, msgId });
      }
    }
  });

  socket.on('get private history', async (otherId) => {
    if (!socket.user || !otherId) return;
    const roomId = getRoomId(socket.user.email, otherId);
    if (dbConnected) {
      try {
        const msgs = await MessageModel.find({ room: roomId }).sort({ createdAt: 1 }).limit(100).lean();
        socket.emit('room history', { room: roomId, messages: msgs });
        return;
      } catch (e) {}
    }
    socket.emit('room history', { room: roomId, messages: memHistory[roomId] || new Array() });
  });

  socket.on('get chat contacts', async () => {
    if (!socket.user) return;
    const myEmail = socket.user.email.toLowerCase();
    const contactEmails = new Set();

    for (const roomKey of Object.keys(memHistory)) {
      if (roomKey !== 'global' && roomKey.includes(myEmail) && (memHistory[roomKey] || new Array()).length > 0) {
        roomKey.split('__').forEach(em => { if (em !== myEmail) contactEmails.add(em); });
      }
    }

    if (dbConnected) {
      try {
        const myRooms = await MessageModel.distinct('room', {
          $or: [{ fromEmail: myEmail }, { toEmail: myEmail }]
        });
        myRooms.forEach(r => {
          if (r && r !== 'global') {
            r.split('__').forEach(em => { if (em !== myEmail) contactEmails.add(em); });
          }
        });
      } catch (e) {}
    }
    socket.emit('chat contacts', Array.from(contactEmails));
  });

  socket.on('disconnect', () => {
    delete onlineSockets[socket.id];
    broadcastUsers();
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
