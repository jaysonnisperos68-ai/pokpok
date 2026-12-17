const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const path = require('path');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  maxHttpBufferSize: 1e7
});

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
mongoose.connect(MONGO_URI)
  .then(() => console.log('MongoDB Atlas Connected'))
  .catch((err) => console.error('MongoDB Error:', err.message));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  avatar: { type: String, default: '' },
  color: { type: String, default: '#0084ff' }
}, { timestamps: true, strict: false });

const messageSchema = new mongoose.Schema({
  room: { type: String, index: true },
  senderId: { type: String },
  senderName: { type: String },
  senderAvatar: { type: String, default: '' },
  senderColor: { type: String, default: '#0084ff' },
  receiverId: { type: String, default: 'global' },
  text: { type: String },
  seenBy: [{ type: String }],
  reactions: [{ userId: String, emoji: String }]
}, { timestamps: true, strict: false });

const User = mongoose.model('User', userSchema);
const Message = mongoose.model('Message', messageSchema);

function getPrivateRoom(id1, id2) {
  return [String(id1), String(id2)].sort().join('_');
}

function normalizeMessage(doc) {
  const m = doc.toObject ? doc.toObject() : doc;
  return {
    _id: m._id,
    room: m.room || 'global',
    senderId: String(m.senderId || m.sender || m.from || ''),
    senderName: m.senderName || m.username || m.name || 'User',
    senderAvatar: m.senderAvatar || '',
    senderColor: m.senderColor || '#0084ff',
    receiverId: String(m.receiverId || m.receiver || m.to || 'global'),
    text: m.text || m.message || m.content || '',
    seenBy: Array.isArray(m.seenBy) ? m.seenBy : [],
    reactions: Array.isArray(m.reactions) ? m.reactions : [],
    createdAt: m.createdAt || m.timestamp || new Date()
  };
}
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'Punan ang lahat ng fields.' });
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) return res.status(400).json({ error: 'Nakarehistro na ang email na ito.' });

    const colors = ['#0084ff', '#e91e63', '#9c27b0', '#009688', '#ff5722', '#3f51b5'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      color: randomColor
    });
    res.json({ user: { _id: user._id, name: user.name, email: user.email, avatar: user.avatar, color: user.color } });
  } catch (err) {
    res.status(500).json({ error: 'Server error sa pag-register.' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const cleanEmail = email?.toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail });
    if (!user) return res.status(401).json({ error: 'Hindi nakarehistro ang email na ito.' });

    const storedPass = user.password || '';
    const sha256Pass = crypto.createHash('sha256').update(String(password)).digest('hex');

    let isMatch = false;
    if (String(storedPass).startsWith('$2')) {
      isMatch = await bcrypt.compare(password, storedPass);
    } else if (storedPass === password || storedPass === sha256Pass) {
      isMatch = true;
    }

    if (!isMatch) {
      user.password = await bcrypt.hash(password, 10);
      await user.save();
    }

    res.json({
      user: { _id: user._id, name: user.name || user.username || 'User', email: user.email, avatar: user.avatar || '', color: user.color || '#0084ff' }
    });
  } catch (err) {
    res.status(500).json({ error: 'Login error: ' + err.message });
  }
});

app.get('/api/users', async (req, res) => {
  try {
    const users = await User.find({}, '_id name username email avatar color').lean();
    const formatted = users
      .map((u) => ({
        _id: u._id,
        name: u.name || u.username || 'User',
        email: u.email,
        avatar: u.avatar || '',
        color: u.color || '#0084ff'
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    res.json(formatted);
  } catch (err) {
    res.status(500).json([]);
  }
});

app.post('/api/avatar', async (req, res) => {
  try {
    const { userId, avatar } = req.body;
    const user = await User.findByIdAndUpdate(userId, { avatar }, { new: true });
    if (!user) return res.status(404).json({ error: 'User not found' });
    io.emit('avatar-updated', { userId: String(user._id), avatar: user.avatar });
    res.json({ avatar: user.avatar });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update avatar' });
  }
});

app.post('/api/messages', async (req, res) => {
  try {
    const { senderId, senderName, senderAvatar, senderColor, receiverId, text } = req.body;
    if (!senderId || !text) return res.status(400).json({ error: 'Missing senderId or text' });

    const isGlobal = !receiverId || receiverId === 'global';
    const room = isGlobal ? 'global' : getPrivateRoom(senderId, receiverId);

    const saved = await Message.create({
      room,
      senderId: String(senderId),
      senderName: senderName || 'User',
      senderAvatar: senderAvatar || '',
      senderColor: senderColor || '#0084ff',
      receiverId: isGlobal ? 'global' : String(receiverId),
      text: String(text),
      seenBy: [String(senderId)],
      reactions: []
    });

    const normalized = normalizeMessage(saved);
    io.emit('new-message', normalized);
    res.json(normalized);
  } catch (err) {
    console.error('POST /api/messages error:', err.message);
    res.status(500).json({ error: err.message });
  }
});
app.get('/api/messages/:room', async (req, res) => {
  try {
    const roomParam = req.params.room;
    const db = mongoose.connection.db;

    if (roomParam === 'global') {
      const docs = await Message.find({
        $or: [
          { room: 'global' },
          { receiverId: 'global' },
          { receiver: 'global' },
          { room: { $exists: false } }
        ]
      }).sort({ createdAt: 1, _id: 1 }).limit(300).lean();

      return res.json(docs.map(normalizeMessage).filter((m) => m.text));
    }

    const parts = roomParam.split('_');
    if (parts.length === 2) {
      const [id1, id2] = parts;

      const u1 = await User.findById(id1).lean().catch(() => null);
      const u2 = await User.findById(id2).lean().catch(() => null);

      const u1Variants = [id1];
      const u2Variants = [id2];

      if (u1) {
        const sameU1 = await User.find({
          $or: [
            ...(u1.email ? [{ email: u1.email }] : []),
            ...(u1.name ? [{ name: u1.name }] : [])
          ]
        }).lean();
        sameU1.forEach((x) => u1Variants.push(String(x._id)));
      }

      if (u2) {
        const sameU2 = await User.find({
          $or: [
            ...(u2.email ? [{ email: u2.email }] : []),
            ...(u2.name ? [{ name: u2.name }] : [])
          ]
        }).lean();
        sameU2.forEach((x) => u2Variants.push(String(x._id)));
      }

      const roomCandidates = [];
      u1Variants.forEach((a) => {
        u2Variants.forEach((b) => {
          roomCandidates.push(`${a}_${b}`, `${b}_${a}`, `private_${a}_${b}`, `private_${b}_${a}`, `${a}-${b}`, `${b}-${a}`);
        });
      });

      const query = {
        $or: [
          { room: { $in: roomCandidates } },
          { senderId: { $in: u1Variants }, receiverId: { $in: u2Variants } },
          { senderId: { $in: u2Variants }, receiverId: { $in: u1Variants } },
          { sender: { $in: u1Variants }, receiver: { $in: u2Variants } },
          { sender: { $in: u2Variants }, receiver: { $in: u1Variants } }
        ]
      };

      let docs = await Message.find(query).sort({ createdAt: 1, _id: 1 }).limit(500).lean();

      if (db) {
        const collections = await db.listCollections().toArray();
        for (const col of collections) {
          if (['chats', 'privatemessages', 'chatmessages'].includes(col.name.toLowerCase())) {
            const extra = await db.collection(col.name).find(query).toArray();
            docs = docs.concat(extra);
          }
        }
      }

      const normalized = docs.map(normalizeMessage).filter((m) => m.text);
      normalized.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

      return res.json(normalized);
    }

    const docs = await Message.find({ room: roomParam }).sort({ createdAt: 1, _id: 1 }).limit(300).lean();
    res.json(docs.map(normalizeMessage).filter((m) => m.text));
  } catch (err) {
    console.error('Load messages error:', err.message);
    res.status(500).json([]);
  }
});
const onlineUsers = new Map();

function broadcastOnlineUsers() {
  const onlineIds = Array.from(onlineUsers.keys());
  io.emit('online-users', onlineIds);
}

io.on('connection', (socket) => {
  socket.on('register-user', (userId) => {
    if (!userId) return;
    const uid = String(userId);
    socket.userId = uid;
    socket.join(uid);

    if (!onlineUsers.has(uid)) onlineUsers.set(uid, new Set());
    onlineUsers.get(uid).add(socket.id);
    broadcastOnlineUsers();
  });

  socket.on('send-message', async (data) => {
    try {
      const { senderId, senderName, senderAvatar, senderColor, receiverId, text } = data;
      if (!senderId || !text) return;
      const isGlobal = !receiverId || receiverId === 'global';
      const room = isGlobal ? 'global' : getPrivateRoom(senderId, receiverId);

      const saved = await Message.create({
        room,
        senderId: String(senderId),
        senderName: senderName || 'User',
        senderAvatar: senderAvatar || '',
        senderColor: senderColor || '#0084ff',
        receiverId: isGlobal ? 'global' : String(receiverId),
        text: String(text),
        seenBy: [String(senderId)],
        reactions: []
      });

      const normalized = normalizeMessage(saved);
      io.emit('new-message', normalized);
    } catch (err) {
      console.error('Send message error:', err.message);
    }
  });

  socket.on('mark-seen', async ({ room, userId }) => {
    try {
      if (!room || !userId) return;
      const uid = String(userId);
      await Message.updateMany({ room, seenBy: { $ne: uid } }, { $addToSet: { seenBy: uid } });
      io.emit('messages-seen', { room, userId: uid });
    } catch (err) {
      console.error('Seen error:', err.message);
    }
  });

  socket.on('edit-message', async ({ messageId, newText, room }) => {
    try {
      if (!messageId || !newText) return;
      await Message.findByIdAndUpdate(messageId, { text: newText.trim() });
      io.emit('message-edited', { messageId: String(messageId), newText: newText.trim(), room });
    } catch (err) {
      console.error('Edit error:', err.message);
    }
  });

  socket.on('delete-message', async ({ messageId, room }) => {
    try {
      if (!messageId) return;
      await Message.findByIdAndDelete(messageId);
      io.emit('message-deleted', { messageId: String(messageId), room });
    } catch (err) {
      console.error('Delete error:', err.message);
    }
  });

  socket.on('react-message', async ({ messageId, userId, emoji, room }) => {
    try {
      if (!messageId || !userId || !emoji) return;
      const msg = await Message.findById(messageId);
      if (!msg) return;
      if (!Array.isArray(msg.reactions)) msg.reactions = [];

      const existingIdx = msg.reactions.findIndex((r) => String(r.userId) === String(userId));
      if (existingIdx > -1) {
        if (msg.reactions[existingIdx].emoji === emoji) {
          msg.reactions.splice(existingIdx, 1);
        } else {
          msg.reactions[existingIdx].emoji = emoji;
        }
      } else {
        msg.reactions.push({ userId: String(userId), emoji });
      }
      await msg.save();
      io.emit('message-reacted', { messageId: String(messageId), room, reactions: msg.reactions });
    } catch (err) {
      console.error('React error:', err.message);
    }
  });

  socket.on('typing', ({ senderId, senderName, receiverId }) => {
    if (!senderId || !receiverId) return;
    if (receiverId === 'global') {
      socket.broadcast.emit('user-typing', { room: 'global', senderId: String(senderId), senderName });
    } else {
      const room = getPrivateRoom(senderId, receiverId);
      io.to(String(receiverId)).emit('user-typing', { room, senderId: String(senderId), senderName });
    }
  });

  socket.on('stop-typing', ({ senderId, receiverId }) => {
    if (!senderId || !receiverId) return;
    if (receiverId === 'global') {
      socket.broadcast.emit('user-stop-typing', { room: 'global', senderId: String(senderId) });
    } else {
      const room = getPrivateRoom(senderId, receiverId);
      io.to(String(receiverId)).emit('user-stop-typing', { room, senderId: String(senderId) });
    }
  });

  socket.on('call-user', ({ to, offer, callType, callerName, callerAvatar }) => {
    io.to(String(to)).emit('incoming-call', {
      from: socket.userId || socket.id,
      callerSocketId: socket.id,
      offer,
      callType,
      callerName,
      callerAvatar
    });
  });

  socket.on('answer-call', ({ to, answer }) => {
    io.to(String(to)).emit('call-answered', { from: socket.userId || socket.id, answer });
  });

  socket.on('ice-candidate', ({ to, candidate }) => {
    io.to(String(to)).emit('ice-candidate', { from: socket.userId || socket.id, candidate });
  });

  socket.on('reject-call', ({ to }) => {
    io.to(String(to)).emit('call-rejected');
  });

  socket.on('end-call', ({ to }) => {
    io.to(String(to)).emit('call-ended');
  });

  socket.on('disconnect', () => {
    if (socket.userId && onlineUsers.has(socket.userId)) {
      const sockets = onlineUsers.get(socket.userId);
      sockets.delete(socket.id);
      if (sockets.size === 0) onlineUsers.delete(socket.userId);
      broadcastOnlineUsers();
    }
  });
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
