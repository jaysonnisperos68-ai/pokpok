const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  maxHttpBufferSize: 1e7 // 10MB limit para sa HD avatars
});

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// --- MONGODB ATLAS CONNECTION ---
const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
mongoose.connect(MONGO_URI)
  .then(() => console.log('MongoDB Atlas Connected'))
  .catch((err) => console.error('MongoDB Error:', err.message));

// --- SCHEMAS ---
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  avatar: { type: String, default: '' },
  color: { type: String, default: '#0084ff' }
}, { timestamps: true });

const messageSchema = new mongoose.Schema({
  room: { type: String, required: true, index: true }, // 'global' o sorted 'userId1_userId2'
  senderId: { type: String, required: true },
  senderName: { type: String, required: true },
  senderAvatar: { type: String, default: '' },
  senderColor: { type: String, default: '#0084ff' },
  receiverId: { type: String, default: 'global' },
  text: { type: String, required: true },
  seenBy: [{ type: String }]
}, { timestamps: true });

const User = mongoose.model('User', userSchema);
const Message = mongoose.model('Message', messageSchema);

// --- HELPER: PRIVATE ROOM ID ---
function getPrivateRoom(id1, id2) {
  return [String(id1), String(id2)].sort().join('_');
}

// --- AUTH ROUTES ---
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Punan ang lahat ng fields.' });
    }
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) return res.status(400).json({ error: 'Nakarehistro na ang email na ito.' });

    const colors = ['#0084ff', '#e91e63', '#9c27b0', '#009688', '#ff5722', '#3f51b5'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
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
    const user = await User.findOne({ email: email?.toLowerCase().trim(), password });
    if (!user) return res.status(401).json({ error: 'Maling email o password.' });

    res.json({ user: { _id: user._id, name: user.name, email: user.email, avatar: user.avatar, color: user.color } });
  } catch (err) {
    res.status(500).json({ error: 'Server error sa pag-login.' });
  }
});

// --- USERS & AVATAR ROUTES ---
app.get('/api/users', async (req, res) => {
  try {
    const users = await User.find({}, '_id name email avatar color').sort({ name: 1 });
    res.json(users);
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

// --- MESSAGES HISTORY ROUTE ---
app.get('/api/messages/:room', async (req, res) => {
  try {
    const messages = await Message.find({ room: req.params.room }).sort({ createdAt: 1 }).limit(150);
    res.json(messages);
  } catch (err) {
    res.status(500).json([]);
  }
});
// --- SOCKET.IO REAL-TIME & WEBRTC SIGNALING ---
const onlineUsers = new Map(); // userId -> Set of socketIds

function broadcastOnlineUsers() {
  const onlineIds = Array.from(onlineUsers.keys());
  io.emit('online-users', onlineIds);
}

io.on('connection', (socket) => {
  // Register user socket & join personal userId room
  socket.on('register-user', (userId) => {
    if (!userId) return;
    const uid = String(userId);
    socket.userId = uid;
    socket.join(uid); // Personal room para ma-reach kahit userId o socket.id ang gamitin

    if (!onlineUsers.has(uid)) onlineUsers.set(uid, new Set());
    onlineUsers.get(uid).add(socket.id);
    broadcastOnlineUsers();
  });

  // Send Global or Private Message
  socket.on('send-message', async (data) => {
    try {
      const { senderId, senderName, senderAvatar, senderColor, receiverId, text } = data;
      const room = receiverId === 'global' ? 'global' : getPrivateRoom(senderId, receiverId);

      const saved = await Message.create({
        room,
        senderId: String(senderId),
        senderName,
        senderAvatar: senderAvatar || '',
        senderColor: senderColor || '#0084ff',
        receiverId: String(receiverId),
        text,
        seenBy: [String(senderId)]
      });

      if (receiverId === 'global') {
        io.emit('new-message', saved);
      } else {
        io.to(String(senderId)).to(String(receiverId)).emit('new-message', saved);
      }
    } catch (err) {
      console.error('Message error:', err.message);
    }
  });

  // Mark Messages Seen
  socket.on('mark-seen', async ({ room, userId }) => {
    try {
      if (!room || !userId) return;
      const uid = String(userId);
      await Message.updateMany(
        { room, seenBy: { $ne: uid } },
        { $addToSet: { seenBy: uid } }
      );
      io.emit('messages-seen', { room, userId: uid });
    } catch (err) {
      console.error('Seen error:', err.message);
    }
  });

  // --- WEBRTC 2-WAY VOICE & VIDEO CALL SIGNALING ---
  // Gumagana kahit userId o socket.id ang ipasa sa `to`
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
    io.to(String(to)).emit('call-answered', {
      from: socket.userId || socket.id,
      answer
    });
  });

  socket.on('ice-candidate', ({ to, candidate }) => {
    io.to(String(to)).emit('ice-candidate', {
      from: socket.userId || socket.id,
      candidate
    });
  });

  socket.on('reject-call', ({ to }) => {
    io.to(String(to)).emit('call-rejected');
  });

  socket.on('end-call', ({ to }) => {
    io.to(String(to)).emit('call-ended');
  });

  // Disconnect cleanup
  socket.on('disconnect', () => {
    if (socket.userId && onlineUsers.has(socket.userId)) {
      const sockets = onlineUsers.get(socket.userId);
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineUsers.delete(socket.userId);
      }
      broadcastOnlineUsers();
    }
  });
});

// Fallback route for SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
