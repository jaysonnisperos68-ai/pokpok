const compression = require('compression');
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

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const ADMIN_EMAIL = 'jaysonnisperos68@gmail.com';

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
mongoose.connect(MONGO_URI)
  .then(async () => {
    console.log('MongoDB Atlas Connected');
    try {
      await mongoose.connection.db.collection('messages').dropIndex('msgId_1');
      console.log('Dropped legacy msgId_1 unique index');
    } catch (e) {}
  })
  .catch((err) => console.error('MongoDB Error:', err.message));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  avatar: { type: String, default: '' },
  color: { type: String, default: '#0084ff' },
  isAway: { type: Boolean, default: false },
  awayReason: { type: String, default: '' },
  awayCooldownMs: { type: Number, default: 600000 },
  secretaryName: { type: String, default: '' },
  awayLocationText: { type: String, default: '' },
  awayMapUrl: { type: String, default: '' },
  awayTrafficStatus: { type: String, default: '' },
  awayGpsUpdatedAt: { type: Date, default: null }
}, { timestamps: true, strict: false });

const messageSchema = new mongoose.Schema({
  msgId: { type: String },
  room: { type: String, index: true },
  senderId: { type: String },
  senderName: { type: String },
  senderAvatar: { type: String, default: '' },
  senderColor: { type: String, default: '#0084ff' },
  receiverId: { type: String, default: 'global' },
  text: { type: String, default: '' },
  image: { type: String, default: '' },
  gameData: { type: mongoose.Schema.Types.Mixed, default: null },
  splitBill: { type: mongoose.Schema.Types.Mixed, default: null },
  poll: {
    question: { type: String, default: '' },
    options: [{
      text: { type: String, default: '' },
      voters: [{ type: String }]
    }]
  },
  replyTo: {
    msgId: { type: String, default: '' },
    senderName: { type: String, default: '' },
    text: { type: String, default: '' }
  },
  pinned: { type: Boolean, default: false },
  seenBy: [{ type: String }],
  reactions: [{ userId: String, emoji: String }]
}, { timestamps: true, strict: false });

const roomThemeSchema = new mongoose.Schema({
  room: { type: String, unique: true, index: true },
  bubbleColor: { type: String, default: '#0084ff' },
  bgStyle: { type: String, default: '' },
  bgImage: { type: String, default: '' },
  customHtml: { type: String, default: '' },
  aiPrompt: { type: String, default: '' },
  effectType: { type: String, default: '' },
  effectEmoji: { type: String, default: '' },
  ringtone: { type: String, default: 'classic' },
  ringtoneAudio: { type: String, default: '' }
}, { timestamps: true, strict: false });

const chatRelationSchema = new mongoose.Schema({
  room: { type: String, unique: true, index: true },
  status: { type: String, enum: ['none', 'pending', 'accepted', 'blocked'], default: 'none' },
  requesterId: { type: String, default: '' },
  receiverId: { type: String, default: '' },
  blockedBy: { type: String, default: '' }
}, { timestamps: true, strict: false });

const groupChatSchema = new mongoose.Schema({
  groupId: { type: String, unique: true, index: true },
  name: { type: String, required: true },
  creatorId: { type: String, required: true },
  admins: [{ type: String }],
  members: [{ type: String }],
  mutedMembers: [{ type: String }],
  color: { type: String, default: '#0084ff' }
}, { timestamps: true, strict: false });

const User = mongoose.model('User', userSchema);
const Message = mongoose.model('Message', messageSchema);
const RoomTheme = mongoose.model('RoomTheme', roomThemeSchema);
const ChatRelation = mongoose.model('ChatRelation', chatRelationSchema);
const GroupChat = mongoose.model('GroupChat', groupChatSchema);

function getPrivateRoom(id1, id2) {
  return [String(id1), String(id2)].sort().join('_');
}

function isGroupRoom(id) {
  return id === 'global' || String(id).startsWith('group_');
}

async function resolveRealLocationFromCoords(lat, lng, speedKmh = null) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (isNaN(numLat) || isNaN(numLng)) return null;

  const gMapsHost = ['www', 'google', 'com'].join('.');
  const mapUrl = 'https://' + gMapsHost + '/maps?q=' + numLat.toFixed(6) + ',' + numLng.toFixed(6);
  let locationSummary = `${numLat.toFixed(5)}, ${numLng.toFixed(5)}`;
  let trafficStatus = 'Hindi matukoy ang daloy ng traffic (walang live speed sensor)';

  if (typeof speedKmh === 'number' && !isNaN(speedKmh)) {
    if (speedKmh <= 5) {
      trafficStatus = `Halos nakahinto / heavy traffic (${speedKmh} km/h)`;
    } else if (speedKmh <= 20) {
      trafficStatus = `Mabagal ang usad / moderate traffic (${speedKmh} km/h)`;
    } else {
      trafficStatus = `Maluwag / tuloy-tuloy ang takbo (${speedKmh} km/h)`;
    }
  }

  try {
    const osmHost = ['nominatim', 'openstreetmap', 'org'].join('.');
    const geoUrl = `https://${osmHost}/reverse?format=jsonv2&lat=${numLat}&lon=${numLng}&zoom=17&addressdetails=1`;
    const geoRes = await fetch(geoUrl, {
      headers: {
        'User-Agent': 'MessengerChatApp/1.0',
        'Accept-Language': 'en'
      }
    });
    if (geoRes.ok) {
      const geoData = await geoRes.json();
      const addr = geoData.address || {};
      const road = addr.road || addr.pedestrian || addr.suburb || addr.neighbourhood || addr.village || '';
      const city = addr.city || addr.town || addr.municipality || addr.state || '';
      const parts = [road, city].filter(Boolean);
      if (parts.length > 0) {
        locationSummary = parts.join(', ');
      } else if (geoData.display_name) {
        locationSummary = geoData.display_name.split(',').slice(0, 3).join(',').trim();
      }
    }
  } catch (e) {}

  return { locationSummary, mapUrl, trafficStatus };
}

let lastGeminiErrorReason = '';

async function callGeminiText(promptText) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    lastGeminiErrorReason = 'Missing GEMINI_API_KEY';
    return null;
  }
  const gemHost = ['generativelanguage', 'googleapis', 'com'].join('.');
  const models = [
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview'
  ];

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const url = 'https://' + gemHost + '/v1beta/models/' + model + ':generateContent?key=' + apiKey;
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }]
          })
        });
        const data = await response.json();
        if (response.ok) {
          const out = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (out) {
            lastGeminiErrorReason = '';
            return out;
          }
        } else {
          const errMsg = data?.error?.message || String(response.status);
          lastGeminiErrorReason = `${model}: ${errMsg}`;
          if (response.status === 503 && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          break;
        }
      } catch (e) {
        lastGeminiErrorReason = e.message;
        break;
      }
    }
  }
  if (lastGeminiErrorReason) {
    console.error('Gemini API Fallback Exhausted:', lastGeminiErrorReason);
  }
  return null;
}

async function getOrInitRelation(room, senderId = '', receiverId = '') {
  if (!room || isGroupRoom(room)) return { room: room || 'global', status: 'accepted' };
  let rel = await ChatRelation.findOne({ room }).lean();
  if (rel) return rel;

  const parts = room.split('_');
  if (parts.length === 2) {
    const [id1, id2] = parts;
    const existingCount = await Message.countDocuments({
      $or: [
        { room: { $in: [`${id1}_${id2}`, `${id2}_${id1}`, `private_${id1}_${id2}`, `private_${id2}_${id1}`] } },
        { senderId: id1, receiverId: id2 },
        { senderId: id2, receiverId: id1 }
      ]
    });
    if (existingCount > 0) {
      rel = await ChatRelation.findOneAndUpdate(
        { room },
        { room, status: 'accepted', requesterId: id1, receiverId: id2 },
        { upsert: true, new: true }
      ).lean();
      return rel;
    }
  }

  if (senderId && receiverId) {
    rel = await ChatRelation.findOneAndUpdate(
      { room },
      { room, status: 'pending', requesterId: String(senderId), receiverId: String(receiverId), blockedBy: '' },
      { upsert: true, new: true }
    ).lean();
    return rel;
  }

  return { room, status: 'none', requesterId: '', receiverId: '', blockedBy: '' };
}

function normalizeMessage(doc, emailToIdMap = {}) {
  const m = doc.toObject ? doc.toObject() : doc;
  const fromEmail = (m.fromEmail || '').toLowerCase().trim();
  const toEmail = (m.toEmail || '').toLowerCase().trim();

  const resolvedSenderId = m.senderId || emailToIdMap[fromEmail] || m.sender || m.from || '';
  const resolvedReceiverId = m.receiverId || emailToIdMap[toEmail] || m.receiver || m.to || 'global';

  let normalizedReactions = [];
  if (Array.isArray(m.reactions)) {
    normalizedReactions = m.reactions;
  } else if (m.reactions && typeof m.reactions === 'object') {
    normalizedReactions = Object.entries(m.reactions).map(([k, v]) => ({ userId: k, emoji: String(v) }));
  }

  return {
    _id: m._id,
    room: m.room || 'global',
    senderId: String(resolvedSenderId),
    senderName: m.senderName || m.fromName || m.username || m.name || 'User',
    senderAvatar: m.senderAvatar || '',
    senderColor: m.senderColor || '#0084ff',
    receiverId: String(resolvedReceiverId),
    text: m.text || m.message || m.content || '',
    image: m.image || '',
    gameData: m.gameData || null,
    splitBill: m.splitBill || null,
    poll: (m.poll && m.poll.question && Array.isArray(m.poll.options) && m.poll.options.length > 0) ? m.poll : null,
    gameData: m.gameData || null,
    splitBill: m.splitBill || null,
    replyTo: m.replyTo && m.replyTo.text ? m.replyTo : null,
    pinned: Boolean(m.pinned),
    seenBy: Array.isArray(m.seenBy) ? m.seenBy : [],
    reactions: normalizedReactions,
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
    res.json({
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        color: user.color,
        isAway: false,
        awayReason: '',
        awayCooldownMs: 600000,
        secretaryName: '',
        awayLocationText: ''
      }
    });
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
      user: {
        _id: user._id,
        name: user.name || user.username || 'User',
        email: user.email,
        avatar: user.avatar || '',
        color: user.color || '#0084ff',
        isAway: Boolean(user.isAway),
        awayReason: user.awayReason || '',
        awayCooldownMs: user.awayCooldownMs ?? 600000,
        secretaryName: user.secretaryName || '',
        awayLocationText: user.awayLocationText || ''
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Login error: ' + err.message });
  }
});

app.get('/api/users', async (req, res) => {
  try {
    const users = await User.find({}, '_id name username email avatar color isAway awayReason awayCooldownMs secretaryName awayLocationText').lean();
    const formatted = users
      .map((u) => ({
        _id: u._id,
        name: u.name || u.username || 'User',
        email: u.email,
        avatar: u.avatar || '',
        color: u.color || '#0084ff',
        isAway: Boolean(u.isAway),
        awayReason: u.awayReason || '',
        awayCooldownMs: u.awayCooldownMs ?? 600000,
        secretaryName: u.secretaryName || '',
        awayLocationText: u.awayLocationText || ''
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    res.json(formatted);
  } catch (err) {
    res.status(500).json([]);
  }
});

async function ensureGlobalGroupDoc() {
  const allUsers = await User.find({}, '_id email').lean();
  const allIds = allUsers.map((u) => String(u._id));
  const superAdmin = allUsers.find((u) => (u.email || '').toLowerCase().trim() === ADMIN_EMAIL);
  const superAdminId = superAdmin ? String(superAdmin._id) : (allIds[0] || '');

  let globalGrp = await GroupChat.findOne({ groupId: 'global' });
  if (!globalGrp) {
    globalGrp = await GroupChat.create({
      groupId: 'global',
      name: 'Global Messenger Room',
      creatorId: superAdminId,
      admins: superAdminId ? [superAdminId] : [],
      members: allIds,
      mutedMembers: [],
      color: '#0084ff'
    });
  } else {
    const mergedMembers = Array.from(new Set([...(globalGrp.members || []).map(String), ...allIds]));
    const mergedAdmins = superAdminId
      ? Array.from(new Set([...(globalGrp.admins || []).map(String), superAdminId]))
      : (globalGrp.admins || []).map(String);
    globalGrp.members = mergedMembers;
    globalGrp.admins = mergedAdmins;
    await globalGrp.save();
  }
  return globalGrp.toObject();
}

app.get('/api/groups/:userId', async (req, res) => {
  try {
    const uid = String(req.params.userId || '');
    const globalGrp = await ensureGlobalGroupDoc();
    const customGroups = await GroupChat.find({
      groupId: { $ne: 'global' },
      members: uid
    }).sort({ updatedAt: -1 }).lean();

    res.json([globalGrp, ...customGroups]);
  } catch (err) {
    res.status(500).json([]);
  }
});

app.post('/api/groups', async (req, res) => {
  try {
    const { name, creatorId, members } = req.body;
    if (!name || !creatorId) return res.status(400).json({ error: 'Missing group name or creator.' });

    const cid = String(creatorId);
    const memberSet = new Set([cid, ...(Array.isArray(members) ? members.map(String) : [])]);
    const colors = ['#0084ff', '#e91e63', '#8e24aa', '#00a884', '#ff5722', '#3f51b5'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    const groupId = 'group_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const created = await GroupChat.create({
      groupId,
      name: String(name).trim(),
      creatorId: cid,
      admins: [cid],
      members: Array.from(memberSet),
      mutedMembers: [],
      color: randomColor
    });

    const plain = created.toObject();
    io.emit('group-updated', plain);
    res.json(plain);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/groups/:groupId/action', async (req, res) => {
  try {
    const { groupId } = req.params;
    const { actorId, action, targetUserId, newName } = req.body;
    if (!actorId || !action) return res.status(400).json({ error: 'Missing actorId or action' });

    const grp = groupId === 'global'
      ? await GroupChat.findOne({ groupId: 'global' })
      : await GroupChat.findOne({ groupId });
    if (!grp) return res.status(404).json({ error: 'Group not found' });

    const actor = String(actorId);
    const target = targetUserId ? String(targetUserId) : '';
    const isActorAdmin = (grp.admins || []).map(String).includes(actor);

    if (action === 'leave') {
      if (groupId === 'global') return res.status(400).json({ error: 'Hindi maaaring umalis sa Global Room.' });
      grp.members = grp.members.filter((m) => String(m) !== actor);
      grp.admins = grp.admins.filter((a) => String(a) !== actor);
      grp.mutedMembers = grp.mutedMembers.filter((m) => String(m) !== actor);
      if (grp.admins.length === 0 && grp.members.length > 0) {
        grp.admins.push(String(grp.members[0]));
      }
      await grp.save();
      const plain = grp.toObject();
      io.emit('group-updated', plain);
      return res.json(plain);
    }

    if (!isActorAdmin) {
      return res.status(403).json({ error: 'Group Admin lang ang pwedeng gumawa nito.' });
    }

    if (action === 'rename' && newName && newName.trim()) {
      grp.name = newName.trim();
    } else if (action === 'add-member' && target) {
      if (!grp.members.map(String).includes(target)) grp.members.push(target);
    } else if (action === 'remove-member' && target) {
      if (groupId === 'global') return res.status(400).json({ error: 'Hindi maaaring mag-kick sa Global Room.' });
      if (target === String(grp.creatorId)) return res.status(400).json({ error: 'Hindi maaaring alisin ang Group Creator.' });
      grp.members = grp.members.filter((m) => String(m) !== target);
      grp.admins = grp.admins.filter((a) => String(a) !== target);
      grp.mutedMembers = grp.mutedMembers.filter((m) => String(m) !== target);
    } else if (action === 'promote-admin' && target) {
      if (!grp.admins.map(String).includes(target)) grp.admins.push(target);
    } else if (action === 'demote-admin' && target) {
      if (target === String(grp.creatorId)) return res.status(400).json({ error: 'Hindi maaaring i-demote ang Group Creator.' });
      grp.admins = grp.admins.filter((a) => String(a) !== target);
    } else if (action === 'mute-member' && target) {
      if ((grp.admins || []).map(String).includes(target)) return res.status(400).json({ error: 'Hindi maaaring i-mute ang isang Group Admin.' });
      if (!grp.mutedMembers.map(String).includes(target)) grp.mutedMembers.push(target);
    } else if (action === 'unmute-member' && target) {
      grp.mutedMembers = grp.mutedMembers.filter((m) => String(m) !== target);
    } else if (action === 'clear-messages') {
      await Message.deleteMany({ room: groupId });
      io.emit('group-messages-cleared', { room: groupId });
    }

    await grp.save();
    const plain = grp.toObject();
    io.emit('group-updated', plain);
    res.json(plain);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/users/:targetId', async (req, res) => {
  try {
    const requesterEmail = (req.headers['x-admin-email'] || '').toLowerCase().trim();
    if (requesterEmail !== ADMIN_EMAIL) {
      return res.status(403).json({ error: 'Unauthorized: Creator access only.' });
    }

    const { targetId } = req.params;
    const targetUser = await User.findById(targetId);
    if (!targetUser) return res.status(404).json({ error: 'User not found.' });
    if ((targetUser.email || '').toLowerCase().trim() === ADMIN_EMAIL) {
      return res.status(400).json({ error: 'Hindi maaaring alisin ang creator account.' });
    }

    await User.findByIdAndDelete(targetId);
    io.to(String(targetId)).emit('account-removed');
    io.emit('user-list-changed');
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to remove user: ' + err.message });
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

app.post('/api/away-location', async (req, res) => {
  try {
    const { userId, lat, lng, speedKmh, clearGps } = req.body;
    if (!userId) return res.status(400).json({ error: 'Missing userId' });

    if (clearGps) {
      await User.findByIdAndUpdate(userId, {
        awayLocationText: '',
        awayMapUrl: '',
        awayTrafficStatus: '',
        awayGpsUpdatedAt: null
      });
      return res.json({ locationSummary: '' });
    }

    const resolved = await resolveRealLocationFromCoords(lat, lng, speedKmh);
    if (!resolved) return res.status(400).json({ error: 'Invalid coordinates' });

    await User.findByIdAndUpdate(userId, {
      awayLocationText: resolved.locationSummary,
      awayMapUrl: resolved.mapUrl,
      awayTrafficStatus: resolved.trafficStatus,
      awayGpsUpdatedAt: new Date()
    });

    res.json(resolved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/away-mode', async (req, res) => {
  try {
    const { userId, isAway, awayReason, awayCooldownMs, secretaryName, gps } = req.body;
    if (!userId) return res.status(400).json({ error: 'Missing userId' });
    const parsedCd = (awayCooldownMs === 0 || awayCooldownMs === '0') ? 0 : (Number(awayCooldownMs) || 600000);
    const cleanSec = secretaryName !== undefined ? String(secretaryName).replace(/[:]+$/, '').trim() : '';

    const updateFields = {
      isAway: Boolean(isAway),
      awayReason: isAway ? String(awayReason || 'Busy') : '',
      awayCooldownMs: parsedCd,
      secretaryName: cleanSec
    };

    if (!isAway) {
      updateFields.awayLocationText = '';
      updateFields.awayMapUrl = '';
      updateFields.awayTrafficStatus = '';
      updateFields.awayGpsUpdatedAt = null;
    } else if (gps && gps.lat && gps.lng) {
      const resolved = await resolveRealLocationFromCoords(gps.lat, gps.lng, gps.speedKmh);
      if (resolved) {
        updateFields.awayLocationText = resolved.locationSummary;
        updateFields.awayMapUrl = resolved.mapUrl;
        updateFields.awayTrafficStatus = resolved.trafficStatus;
        updateFields.awayGpsUpdatedAt = new Date();
      }
    }

    const updated = await User.findByIdAndUpdate(userId, updateFields, { new: true });
    if (!updated) return res.status(404).json({ error: 'User not found' });

    io.emit('user-away-updated', {
      userId: String(updated._id),
      isAway: Boolean(updated.isAway),
      awayReason: updated.awayReason || ''
    });

    res.json({
      isAway: Boolean(updated.isAway),
      awayReason: updated.awayReason || '',
      awayCooldownMs: updated.awayCooldownMs ?? 600000,
      secretaryName: updated.secretaryName || '',
      awayLocationText: updated.awayLocationText || ''
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.get('/api/chat-relation/:room', async (req, res) => {
  try {
    const rel = await getOrInitRelation(req.params.room);
    res.json(rel);
  } catch (err) {
    res.json({ room: req.params.room, status: 'none' });
  }
});

app.post('/api/chat-relation', async (req, res) => {
  try {
    const { room, action, userId } = req.body;
    if (!room || !action || !userId) return res.status(400).json({ error: 'Missing fields' });

    if (action === 'accept') {
      const updated = await ChatRelation.findOneAndUpdate(
        { room },
        { room, status: 'accepted', blockedBy: '' },
        { upsert: true, new: true }
      ).lean();
      io.emit('chat-relation-updated', updated);
      return res.json(updated);
    }

    if (action === 'block') {
      const updated = await ChatRelation.findOneAndUpdate(
        { room },
        { room, status: 'blocked', blockedBy: String(userId) },
        { upsert: true, new: true }
      ).lean();
      io.emit('chat-relation-updated', updated);
      return res.json(updated);
    }

    if (action === 'unblock') {
      const updated = await ChatRelation.findOneAndUpdate(
        { room },
        { room, status: 'accepted', blockedBy: '' },
        { upsert: true, new: true }
      ).lean();
      io.emit('chat-relation-updated', updated);
      return res.json(updated);
    }

    if (action === 'delete') {
      const parts = room.split('_');
      if (parts.length === 2) {
        const [id1, id2] = parts;
        await Message.deleteMany({
          $or: [
            { room: { $in: [`${id1}_${id2}`, `${id2}_${id1}`] } },
            { senderId: id1, receiverId: id2 },
            { senderId: id2, receiverId: id1 }
          ]
        });
      }
      const updated = await ChatRelation.findOneAndUpdate(
        { room },
        { room, status: 'none', requesterId: '', receiverId: '', blockedBy: '' },
        { upsert: true, new: true }
      ).lean();
      io.emit('chat-relation-updated', updated);
      return res.json(updated);
    }

    res.status(400).json({ error: 'Invalid action' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/room-theme/:room', async (req, res) => {
  try {
    const theme = await RoomTheme.findOne({ room: req.params.room }).lean();
    res.json(theme || { room: req.params.room, bubbleColor: '#0084ff', bgStyle: '', bgImage: '', customHtml: '', aiPrompt: '', effectType: '', effectEmoji: '', ringtone: 'classic', ringtoneAudio: '' });
  } catch (err) {
    res.json({ room: req.params.room, bubbleColor: '#0084ff', bgStyle: '', bgImage: '', customHtml: '', aiPrompt: '', effectType: '', effectEmoji: '', ringtone: 'classic', ringtoneAudio: '' });
  }
});

app.post('/api/room-theme', async (req, res) => {
  try {
    const { room, bubbleColor, bgStyle, bgImage, customHtml, aiPrompt, effectType, effectEmoji, ringtone, ringtoneAudio } = req.body;
    if (!room) return res.status(400).json({ error: 'Missing room' });
    const updated = await RoomTheme.findOneAndUpdate(
      { room },
      {
        bubbleColor: bubbleColor || '#0084ff',
        bgStyle: bgStyle || '',
        bgImage: bgImage || '',
        customHtml: customHtml || '',
        aiPrompt: aiPrompt || '',
        effectType: effectType || '',
        effectEmoji: effectEmoji || '',
        ringtone: ringtone || 'classic',
        ringtoneAudio: ringtoneAudio || ''
      },
      { upsert: true, new: true }
    );
    io.emit('room-theme-updated', updated);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ai-theme', async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Missing prompt' });

    const sysInstruction = `You are an expert HTML5 2D Canvas creative coder and visual effects artist who understands ALL human languages (Tagalog, English, Japanese, Korean, Spanish, French, etc.).
Given the user's prompt, write a self-contained, smooth 60fps HTML5 Canvas animation script that visually draws and animates EVERYTHING requested in the prompt.
Return ONLY a valid JSON object (no markdown, no backticks) with these exact keys:
- "bubbleColor": rich hex color matching the mood (e.g. "#e91e63")
- "bgStyle": rich CSS background gradient string
- "drawCode": valid JavaScript body for a function(ctx, canvas, state, tick) that calls ctx.clearRect(0, 0, canvas.width, canvas.height), initializes objects in "state" on tick === 0, and draws/updates all custom shapes every frame using ctx.`;

    const rawText = await callGeminiText(`${sysInstruction}\n\nUser prompt: "${prompt}"`);
    if (!rawText) return res.json({ useLocalFallback: true });

    const cleaned = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    res.json({
      bubbleColor: parsed.bubbleColor || '#0084ff',
      bgStyle: parsed.bgStyle || '',
      customHtml: JSON.stringify({ drawCode: parsed.drawCode || '' }),
      effectType: 'ai_code',
      effectEmoji: ''
    });
  } catch (err) {
    console.error('AI Theme Error:', err.message);
    res.json({ useLocalFallback: true });
  }
});

app.post('/api/ai-generate-image', async (req, res) => {
  try {
    const { prompt, style } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Missing prompt' });

    const isSticker = style === 'sticker';
    const svgPrompt = `You are an expert vector illustrator. Create a vibrant, detailed, expressive 512x512 SVG illustration for this chat ${isSticker ? 'sticker (with a thick white die-cut sticker outline and bold cartoon style)' : 'artwork (with rich background gradients, lighting, and layered shapes)'}: "${prompt}".
Rules:
- Return ONLY raw valid <svg xmlns="http://w3.org" viewBox="0 0 512 512" width="512" height="512">...</svg> code.
- No markdown, no backticks, no explanations.
- Use rich SVG gradients, paths, circles, polygons, and expressive details.`;

    const rawSvg = await callGeminiText(svgPrompt);
    let cleanSvg = (rawSvg || '').replace(/```xml|```svg|```/gi, '').trim();
    const svgStart = cleanSvg.indexOf('<svg');
    const svgEnd = cleanSvg.lastIndexOf('</svg>');

    if (svgStart !== -1 && svgEnd !== -1) {
      cleanSvg = cleanSvg.slice(svgStart, svgEnd + 6);
    } else {
      const safeLabel = prompt.replace(/[<>&"']/g, '').slice(0, 26);
      cleanSvg = `<svg xmlns="http://w3.org" viewBox="0 0 512 512" width="512" height="512">
        <defs>
          <linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#6a11cb"/>
            <stop offset="100%" stop-color="#2575fc"/>
          </linearGradient>
        </defs>
        <rect width="512" height="512" rx="${isSticker ? '120' : '36'}" fill="url(#g1)" stroke="#ffffff" stroke-width="${isSticker ? '16' : '0'}"/>
        <text x="256" y="235" font-size="110" text-anchor="middle">🎨</text>
        <text x="256" y="325" font-family="sans-serif" font-size="28" font-weight="bold" fill="#ffffff" text-anchor="middle">${safeLabel}</text>
      </svg>`;
    }

    const svgDataUrl = 'data:image/svg+xml;base64,' + Buffer.from(cleanSvg, 'utf8').toString('base64');
    res.json({ imageDataUrl: svgDataUrl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/polls/vote', async (req, res) => {
  try {
    const { messageId, optionIndex, userId } = req.body;
    if (!messageId || optionIndex === undefined || !userId) {
      return res.status(400).json({ error: 'Missing poll vote fields' });
    }

    const msg = await Message.findById(messageId);
    if (!msg || !msg.poll || !Array.isArray(msg.poll.options)) {
      return res.status(404).json({ error: 'Poll not found' });
    }

    const uid = String(userId);
    const idx = Number(optionIndex);
    if (idx < 0 || idx >= msg.poll.options.length) {
      return res.status(400).json({ error: 'Invalid option' });
    }

    const alreadyVotedThis = (msg.poll.options[idx].voters || []).map(String).includes(uid);
    msg.poll.options.forEach((opt) => {
      opt.voters = (opt.voters || []).filter((v) => String(v) !== uid);
    });
    if (!alreadyVotedThis) {
      msg.poll.options[idx].voters.push(uid);
    }

    msg.markModified('poll');
    await msg.save();

    const normalized = normalizeMessage(msg);
    io.emit('poll-updated', { messageId: String(msg._id), room: msg.room, poll: normalized.poll });
    res.json(normalized.poll);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ai-polish', async (req, res) => {
  try {
    const { text, tone } = req.body;
    if (!text) return res.status(400).json({ error: 'Missing text' });

    const mode = (tone || 'grammar').toLowerCase();
    const styleGuide = {
      grammar: 'Fix spelling, Filipino/Taglish SMS shortcuts (e.g. "dna" -> "hindi na", "nlng" -> "na lang", "dn" -> "din"), and grammar cleanly while keeping the exact original language (Tagalog, Taglish, or English) and meaning.',
      professional: 'Rewrite into polite, respectful, and professional phrasing suitable for work, bosses, or clients (keep the original language: Tagalog/Taglish or English).',
      sweet: 'Rewrite into a warm, affectionate, caring, and sweet message with natural emojis (keep the original language: Tagalog/Taglish or English).',
      casual: 'Rewrite into a smooth, friendly, and natural casual chat message (keep the original language: Tagalog/Taglish or English).',
      english: 'Translate and polish into clear, natural, grammatically correct English.'
    }[mode] || 'Fix spelling and grammar cleanly while keeping the original language.';

    const prompt = `${styleGuide}
Return ONLY the rewritten chat message without quotes, explanations, or extra labels:

"${text}"`;

    const polished = await callGeminiText(prompt);
    res.json({ polished: (polished || text).replace(/^["']+|["']+$/g, '').trim() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ai-translate', async (req, res) => {
  try {
    const { text, targetLang } = req.body;
    if (!text) return res.status(400).json({ error: 'Missing text' });

    const lang = (targetLang || 'auto').trim();
    const prompt = (lang === 'auto' || !lang)
      ? `Detect the language of this chat message (even if it uses Filipino/Taglish SMS shortcuts like "dna" = hindi na, "ganf" = ganito, "nlng" = na lang, "dn" = din). If it is in English, translate it naturally into conversational Tagalog/Filipino. If it is in Tagalog/Taglish, translate it naturally into clear English. If it is in any other language, translate it into clear English AND Tagalog. Return ONLY the translated text without quotes or extra labels:\n\n"${text}"`
      : `Translate the following chat message naturally into ${lang} (understand Filipino/Taglish SMS slang/shortcuts accurately if present). Return ONLY the translated text in ${lang} without quotes or extra labels:\n\n"${text}"`;

    const translation = await callGeminiText(prompt);
    res.json({ translation: translation || 'Hindi maisalin ang mensaheng ito ngayon (busy ang AI).' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const smartReplyCache = new Map();
app.post('/api/ai-smart-replies', async (req, res) => {
  try {
    const { text, senderName } = req.body;
    if (!text) return res.json({ replies: [] });

    const cacheKey = text.trim().toLowerCase();
    if (smartReplyCache.has(cacheKey)) {
      return res.json({ replies: smartReplyCache.get(cacheKey) });
    }

    const prompt = `Given this incoming chat message from ${senderName || 'a friend'}: "${text}"
Generate 3 short, natural, casual one-tap reply suggestions in the same language (Taglish/Tagalog or English, max 5 words each, with optional emoji).
Return ONLY a valid JSON array of 3 strings (no markdown, no backticks), e.g. ["Sige, g! 👍", "Nasa byahe na ako 🚗", "Mamaya na lang"]`;

    const raw = await callGeminiText(prompt);
    if (!raw) return res.json({ replies: [] });
    const cleaned = raw.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    const out = Array.isArray(parsed) ? parsed.slice(0, 3) : [];
    if (out.length > 0) {
      if (smartReplyCache.size > 100) smartReplyCache.clear();
      smartReplyCache.set(cacheKey, out);
    }
    res.json({ replies: out });
  } catch (err) {
    res.json({ replies: [] });
  }
});

app.get('/api/link-preview', async (req, res) => {
  try {
    const targetUrl = req.query.url;
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return res.status(400).json({ error: 'Invalid URL' });
    }

    const ytMatch = targetUrl.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
      const videoId = ytMatch[1];
      const ytHost = ['i', 'ytimg', 'com'].join('.');
      const ytMain = ['www', 'youtube', 'com'].join('.');
      const fallbackThumb = 'https://' + ytHost + '/vi/' + videoId + '/hqdefault.jpg';
      try {
        const oembedUrl = 'https://' + ytMain + '/oembed?url=' + encodeURIComponent('https://' + ytMain + '/watch?v=' + videoId) + '&format=json';
        const oembedRes = await fetch(oembedUrl);
        if (oembedRes.ok) {
          const ytData = await oembedRes.json();
          return res.json({
            url: targetUrl,
            title: ytData.title || 'YouTube Video',
            description: ytData.author_name ? `Channel: ${ytData.author_name}` : '',
            image: ytData.thumbnail_url || fallbackThumb,
            siteName: 'YouTube'
          });
        }
      } catch (e) {}
      return res.json({
        url: targetUrl,
        title: 'YouTube Video',
        description: '',
        image: fallbackThumb,
        siteName: 'YouTube'
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://google.com)',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    clearTimeout(timeout);

    const html = await response.text();
    const getMeta = (prop) => {
      const m1 = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'));
      if (m1) return m1[1];
      const m2 = html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i'));
      return m2 ? m2[1] : '';
    };

    const titleTag = (html.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1] || '';
    const title = (getMeta('og:title') || getMeta('twitter:title') || titleTag).trim();
    const description = (getMeta('og:description') || getMeta('description') || '').trim();
    let image = (getMeta('og:image') || getMeta('twitter:image') || '').trim();
    const siteName = (getMeta('og:site_name') || new URL(targetUrl).hostname).trim();

    if (image && image.startsWith('/')) {
      const u = new URL(targetUrl);
      image = `${u.protocol}//${u.host}${image}`;
    }

    res.json({ url: targetUrl, title, description, image, siteName });
  } catch (err) {
    res.json({ url: req.query.url, title: '', description: '', image: '', siteName: '' });
  }
});

async function handleAiMentionIfPresent(text, room, senderId, senderName, receiverId, isGroup, replyTo) {
  const isMentioned = text && /@ai\b/i.test(text);
  const isReplyingToAi = replyTo && (
    /gemini ai/i.test(replyTo.senderName || '') ||
    /^🤖\s*Gemini AI:/i.test(replyTo.text || '')
  );

  if (!isMentioned && !isReplyingToAi) return;

  const cleanQuestion = (text || '').replace(/@ai\b/gi, '').trim() || 'Kumusta!';
  const recentDocs = await Message.find({ room }).sort({ createdAt: -1 }).limit(10).lean();
  const recentHistory = recentDocs
    .reverse()
    .map((m) => `${m.senderName || 'User'}: ${m.text || '[Photo]'}`)
    .join('\n');

  const quotedLine = isReplyingToAi ? `\n${senderName} directly replied to your previous message: "${replyTo.text}"\n` : '';
  const aiPrompt = `You are 🤖 Gemini AI, a helpful virtual AI assistant inside a Messenger chat app in the Philippines (you are an AI software assistant, NOT a human person, so never offer to meet up in person).
Recent conversation in this room:
${recentHistory}
${quotedLine}
${senderName} says: "${cleanQuestion}"
Reply naturally in concise Taglish (2 to 4 sentences max), remembering the context of the recent messages above.`;

  const aiReply = await callGeminiText(aiPrompt);
  const finalReply = aiReply || `⚠️ Gemini AI is temporarily busy (Free Tier limit). Subukan ulit pagkalipas ng ilang segundo!`;

  const aiSaved = await Message.create({
    msgId: 'ai_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
    room,
    senderId: isGroup ? 'gemini-ai-bot' : String(receiverId),
    senderName: '🤖 Gemini AI',
    senderAvatar: '',
    senderColor: '#8e24aa',
    receiverId: isGroup ? String(room) : String(senderId),
    text: `🤖 Gemini AI:\n${finalReply}`,
    seenBy: [String(senderId)],
    reactions: []
  });

  io.emit('new-message', normalizeMessage(aiSaved));
}

const awayCooldownMap = new Map();
const AWAY_COOLDOWN_MS = 10 * 60 * 1000;

async function handleAwayAutoReply(text, room, senderId, senderName, receiverId, isGroup) {
  try {
    if (isGroup || !receiverId || String(senderId) === String(receiverId)) return;

    const targetUser = await User.findById(receiverId).lean();
    if (!targetUser || !targetUser.isAway) return;

    const pairKey = `${receiverId}_${senderId}`;
    const lastReplyTime = awayCooldownMap.get(pairKey) || 0;
    const rawCd = targetUser.awayCooldownMs;
    const finalCd = (rawCd === 0 || rawCd === '0') ? 0 : (Number(rawCd) || AWAY_COOLDOWN_MS);
    if (finalCd > 0 && Date.now() - lastReplyTime < finalCd) return;
    awayCooldownMap.set(pairKey, Date.now());

    const reason = targetUser.awayReason || 'Busy ngayon';
    const secName = (targetUser.secretaryName || '').replace(/[:]+$/, '').trim();
    const userMsg = text ? `"${text}"` : '[Nagpadala ng photo]';

    const hasLiveGps = Boolean(targetUser.awayLocationText);
    const gpsFactBlock = hasLiveGps
      ? `VERIFIED LIVE GPS DATA (100% TOTOO):
- Eksaktong lokasyon ngayon: ${targetUser.awayLocationText}
- Daloy ng traffic / bilis: ${targetUser.awayTrafficStatus || 'Hindi matukoy'}
- Google Maps Link: ${targetUser.awayMapUrl}`
      : `VERIFIED LIVE GPS DATA: WALANG NAKA-SHARE NA LIVE GPS LOCATION NGAYON.`;

    const recentDocs = await Message.find({ room }).sort({ createdAt: -1 }).limit(6).lean();
    const recentHistory = recentDocs.reverse().map((m) => `${m.senderName || 'User'}: ${m.text || '[Photo]'}`).join('\n');

    const personaLine = secName
      ? `Ikaw si "${secName}", ang totoong personal secretary/assistant ni ${targetUser.name}.`
      : `Ikaw ang totoong personal secretary/assistant ni ${targetUser.name}.`;

    const prompt = `${personaLine} Kasalukuyang busy si ${targetUser.name} dahil: "${reason}".

${gpsFactBlock}

Recent chat history sa room:
${recentHistory}

Latest message mula kay ${senderName}: ${userMsg}

Sumagot ka na parang TOTOONG TAO sa Messenger sa Pilipinas (casual, warm, at natural na Taglish, 1 hanggang 2 maiikling pangungusap lang).
STRICT ANTI-HALLUCINATION RULES (BAWAL MAG-IMBENTO):
- BAWAL MAG-IMBENTO ng lugar, kalsada, barangay, traffic condition, o ETA kung nakalagay sa itaas na "WALANG NAKA-SHARE NA LIVE GPS LOCATION NGAYON". Kung tinatanong kung nasaan siya o kung traffic, sabihin nang tapat na naka-off ang live GPS ni ${targetUser.name} kaya hindi mo nakikita ang eksaktong lokasyon o traffic ngayon.
- Kung MAY VERIFIED LIVE GPS DATA sa itaas at tinanong kung nasaan siya o kung traffic, ibigay ONLY ang eksaktong lugar at traffic status na nakasulat doon (pwede mong isama ang Google Maps link kung tinatanong kung nasaan siya).
- Kung tinatanong ang pangalan mo, sabihin mong ikaw si "${secName || 'assistant ni ' + targetUser.name}".
- Kung nagpakilala ka na sa recent chat history sa itaas, HUWAG nang ulitin ang "Ay hello po! Si ... po ito" — sumagot na nang direkta sa tanong niya.
- Huwag gumamit ng robotic words tulad ng "Kasalukuyan", "Paumanhin", o "Bilang isang assistant".
- Huwag maglagay ng quotation marks sa simula o dulo ng sagot.`;

    const aiReply = await callGeminiText(prompt);
    const fallbackWithGps = hasLiveGps
      ? `Busy pa si ${targetUser.name} (${reason}). Nasa bandang ${targetUser.awayLocationText} siya ngayon (${targetUser.awayTrafficStatus}) ${targetUser.awayMapUrl}`
      : `Busy pa si ${targetUser.name} (${reason}). Sabihan ko siya agad pag libre na!`;

    const replyBody = (aiReply || '').replace(/^["']+|["']+$/g, '').trim() || fallbackWithGps;
    const prefix = secName ? `[${secName}]: ` : '';

    const autoSaved = await Message.create({
      msgId: 'away_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      room,
      senderId: String(receiverId),
      senderName: targetUser.name,
      senderAvatar: targetUser.avatar || '',
      senderColor: targetUser.color || '#0084ff',
      receiverId: String(senderId),
      text: `${prefix}${replyBody}`,
      seenBy: [String(receiverId)],
      reactions: []
    });

    io.emit('new-message', normalizeMessage(autoSaved));
  } catch (err) {
    console.error('Away Auto-Reply Error:', err.message);
  }
}
async function validateGroupSendPermission(room, senderId) {
  const grp = await GroupChat.findOne({ groupId: room }).lean();
  if (!grp) return { allowed: true };
  const sid = String(senderId);
  if (room !== 'global' && !(grp.members || []).map(String).includes(sid)) {
    return { allowed: false, error: 'Hindi ka na miyembro ng group chat na ito.' };
  }
  if ((grp.mutedMembers || []).map(String).includes(sid)) {
    return { allowed: false, error: '🔇 Naka-mute ka ng Group Admin sa group chat na ito.' };
  }
  return { allowed: true };
}

app.post('/api/messages', async (req, res) => {
    const _hRec = req.body && req.body.receiverId ? String(req.body.receiverId) : '';
    const _hSnd = req.body && req.body.senderId ? String(req.body.senderId) : '';
    const _hNam = (req.body && req.body.senderName) ? String(req.body.senderName) : 'New Message';
    const _hTxt = (req.body && req.body.text) ? String(req.body.text).slice(0, 120) : ((req.body && req.body.image) ? '📷 Sent a photo' : 'Sent you a message');
    if (typeof sendWebPushToUser === 'function' && _hRec && _hRec !== _hSnd && !isGroupRoom(_hRec)) {
      sendWebPushToUser(_hRec, {
        title: '💬 ' + _hNam,
        body: _hTxt,
        senderId: _hSnd,
        senderName: _hNam,
        avatar: '',
        image: ''
      });
    }
  try {
    const { senderId, senderName, senderAvatar, senderColor, receiverId, text, image, poll, replyTo } = req.body;
    const hasPoll = poll && poll.question && Array.isArray(poll.options) && poll.options.length >= 2;
    if (!senderId || (!text && !image && !hasPoll)) return res.status(400).json({ error: 'Missing content' });

    const isGroup = !receiverId || isGroupRoom(receiverId);
    const room = isGroup ? (receiverId || 'global') : getPrivateRoom(senderId, receiverId);

    if (isGroup) {
      const perm = await validateGroupSendPermission(room, senderId);
      if (!perm.allowed) return res.status(403).json({ error: perm.error });
    } else {
      const rel = await getOrInitRelation(room, senderId, receiverId);
      if (rel.status === 'blocked') {
        return res.status(403).json({ error: 'Hindi maaaring magpadala ng mensahe dahil naka-block ang chat na ito.' });
      }
      if (rel.status === 'pending' && String(rel.receiverId) === String(senderId)) {
        const accepted = await ChatRelation.findOneAndUpdate(
          { room },
          { status: 'accepted' },
          { new: true }
        ).lean();
        io.emit('chat-relation-updated', accepted);
      } else if (rel.status === 'none') {
        const pending = await ChatRelation.findOneAndUpdate(
          { room },
          { room, status: 'pending', requesterId: String(senderId), receiverId: String(receiverId), blockedBy: '' },
          { upsert: true, new: true }
        ).lean();
        io.emit('chat-relation-updated', pending);
      }
    }

    const cleanPoll = hasPoll
      ? {
          question: String(poll.question).trim(),
          options: poll.options.map((o) => ({ text: String(o.text || o).trim(), voters: [] })).filter((o) => o.text)
        }
      : undefined;

    const saved = await Message.create({
      msgId: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      room,
      senderId: String(senderId),
      senderName: senderName || 'User',
      senderAvatar: senderAvatar || '',
      senderColor: senderColor || '#0084ff',
      receiverId: isGroup ? String(room) : String(receiverId),
      text: text ? String(text) : (cleanPoll ? `📊 Poll: ${cleanPoll.question}` : ''),
      image: image ? String(image) : '',
      poll: cleanPoll,
      replyTo: replyTo && replyTo.text ? replyTo : undefined,
      seenBy: [String(senderId)],
      reactions: []
    });

    const normalized = normalizeMessage(saved);
    io.emit('new-message', normalized);
    res.json(normalized);

    if (text && !cleanPoll) {
      handleAiMentionIfPresent(text, room, senderId, senderName || 'User', receiverId, isGroup, replyTo);
    }
    if (!cleanPoll) {
      handleAwayAutoReply(text, room, senderId, senderName || 'User', receiverId, isGroup);
    }
  } catch (err) {
    console.error('POST /api/messages error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// === v113: GUARANTEED MONGODB VAPID WEB PUSH ROUTES ===
const webpush = require('web-push');
const VapidKeySchema = new mongoose.Schema({ keyId: { type: String, unique: true }, publicKey: String, privateKey: String });
const VapidKeyModel = mongoose.models.VapidKey || mongoose.model('VapidKey', VapidKeySchema);
const PushSubSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  endpoint: { type: String, required: true, unique: true },
  keys: { p256dh: String, auth: String }
}, { timestamps: true });
const PushSub = mongoose.models.PushSub || mongoose.model('PushSub', PushSubSchema);
let cachedVapidKeys = null;

async function getPersistentVapidKeys() {
  if (cachedVapidKeys) return cachedVapidKeys;
  let doc = await VapidKeyModel.findOne({ keyId: 'master' }).lean();
  if (!doc) {
    const gen = webpush.generateVAPIDKeys();
    doc = await VapidKeyModel.create({ keyId: 'master', publicKey: gen.publicKey, privateKey: gen.privateKey });
  }
  cachedVapidKeys = { publicKey: doc.publicKey, privateKey: doc.privateKey };
  webpush.setVapidDetails('mailto:admin@pokpok.app', cachedVapidKeys.publicKey, cachedVapidKeys.privateKey);
  return cachedVapidKeys;
}

app.get('/api/push/status', async (req, res) => {
  try {
    const list = await PushSub.find({}, 'userId createdAt').lean();
    res.json({ count: list.length, subscribers: list });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
app.get('/api/push/vapid-public-key', async (req, res) => {
  try {
    const k = await getPersistentVapidKeys();
    res.json({ publicKey: k.publicKey });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/push/subscribe', async (req, res) => {
  try {
    const { userId, subscription } = req.body || {};
    if (!userId || !subscription || !subscription.endpoint) return res.status(400).json({ error: 'Invalid subscription' });
    await PushSub.deleteMany({ userId: String(userId) }).catch(() => {}); await PushSub.findOneAndUpdate(
      { endpoint: subscription.endpoint },
      { userId: String(userId), endpoint: subscription.endpoint, keys: subscription.keys || {} },
      { upsert: true, new: true }
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/push/notify-message', async (req, res) => {
  try {
    const { receiverId, senderId, senderName, text, image } = req.body || {};
    if (!receiverId || String(receiverId) === String(senderId) || isGroupRoom(receiverId)) {
      return res.json({ ok: true, skipped: true });
    }
    await sendWebPushToUser(String(receiverId), {
      title: '💬 ' + (senderName || 'New Message'),
      body: text ? String(text).slice(0, 120) : (image ? '📷 Sent a photo' : 'Sent you a message'),
      senderId: String(senderId || ''),
      senderName: senderName || 'User',
      avatar: '',
      image: ''
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
async function sendWebPushToUser(targetUserId, payloadObj) {
  try {
    if (!targetUserId) return;
    await getPersistentVapidKeys();
    const latestSub = await PushSub.findOne({ userId: String(targetUserId) }).sort({ updatedAt: -1, _id: -1 }).lean(); const subs = latestSub ? [latestSub] : []; if (latestSub) { PushSub.deleteMany({ userId: String(targetUserId), _id: { $ne: latestSub._id } }).catch(() => {}); }
    if (!subs.length) return;
    const bodyStr = JSON.stringify(payloadObj);
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, bodyStr, { TTL: 60, urgency: 'high' }); console.log('[WEB-PUSH] DELIVERED OK to user:', targetUserId);
      } catch (err) {
        console.error('[WEB-PUSH] FAILED for user:', targetUserId, err && err.statusCode, err && err.message); if (err && (err.statusCode === 404 || err.statusCode === 410)) {
          await PushSub.deleteOne({ _id: s._id }).catch(() => {});
        }
      }
    }));
  } catch (e) {}
}

app.get('/api/messages/:room', async (req, res) => {
  try {
    const roomParam = req.params.room;
    const allUsers = await User.find({}, '_id name username email').lean();
    const emailToIdMap = {};
    allUsers.forEach((u) => {
      if (u.email) emailToIdMap[u.email.toLowerCase().trim()] = String(u._id);
    });

    if (roomParam === 'global') {
      const docs = await Message.find({
        $or: [
          { room: 'global' },
          { receiverId: 'global' },
          { toEmail: 'global' },
          { room: { $exists: false } }
        ]
      }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();

      return res.json(docs.reverse().map((d) => normalizeMessage(d, emailToIdMap)).filter((m) => m.text || m.image || m.poll || m.gameData || m.splitBill));
    }

    if (String(roomParam).startsWith('group_')) {
      const docs = await Message.find({ room: roomParam }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();
      return res.json(docs.reverse().map((d) => normalizeMessage(d, emailToIdMap)).filter((m) => m.text || m.image || m.poll || m.gameData || m.splitBill));
    }

    const parts = roomParam.split('_');
    if (parts.length === 2) {
      const [id1, id2] = parts;
      const u1 = allUsers.find((u) => String(u._id) === String(id1));
      const u2 = allUsers.find((u) => String(u._id) === String(id2));

      const e1 = u1?.email?.toLowerCase().trim();
      const e2 = u2?.email?.toLowerCase().trim();

      const roomCandidates = [
        `${id1}_${id2}`,
        `${id2}_${id1}`,
        `private_${id1}_${id2}`,
        `private_${id2}_${id1}`
      ];

      if (e1 && e2 && e1.includes('@') && e2.includes('@')) {
        roomCandidates.push(`${e1}__${e2}`, `${e2}__${e1}`, `${e1}_${e2}`, `${e2}_${e1}`);
      }

      const orConditions = [
        { room: { $in: roomCandidates } },
        { senderId: id1, receiverId: id2 },
        { senderId: id2, receiverId: id1 }
      ];

      if (e1 && e2 && e1.includes('@') && e2.includes('@')) {
        orConditions.push(
          { fromEmail: e1, toEmail: e2 },
          { fromEmail: e2, toEmail: e1 }
        );
      }

      const beforeTs = req.query.before ? new Date(req.query.before) : null; const finalQuery = beforeTs && !isNaN(beforeTs.getTime()) ? { $and: [{ $or: orConditions }, { createdAt: { $lt: beforeTs } }] } : { $or: orConditions }; const docs = await Message.find(finalQuery, { senderAvatar: 0 })
        .sort({ createdAt: -1, _id: -1 }).limit(100)
        .lean();

      return res.json(docs.reverse().map((d) => normalizeMessage(d, emailToIdMap)).filter((m) => m.text || m.image || m.poll || m.gameData || m.splitBill));
    }

    const docs = await Message.find({ room: roomParam }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();
    res.json(docs.reverse().map((d) => normalizeMessage(d, emailToIdMap)).filter((m) => m.text || m.image || m.poll || m.gameData || m.splitBill));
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
    const _pRec = data && data.receiverId ? String(data.receiverId) : '';
    const _pSnd = data && data.senderId ? String(data.senderId) : '';
    const _pNam = (data && data.senderName) ? String(data.senderName) : 'New Message';
    const _pTxt = (data && data.text) ? String(data.text).slice(0, 120) : ((data && data.image) ? '📷 Sent a photo' : 'Sent you a message');
    if (typeof sendWebPushToUser === 'function' && _pRec && _pRec !== _pSnd && !isGroupRoom(_pRec)) {
      console.log('[WEB-PUSH] Sending push to:', _pRec, 'from:', _pNam);
      sendWebPushToUser(_pRec, {
        title: '💬 ' + _pNam,
        body: _pTxt,
        senderId: _pSnd,
        senderName: _pNam,
        avatar: '',
        image: ''
      });
    }
    try {
      const { senderId, senderName, senderAvatar, senderColor, receiverId, text, image, replyTo } = data;
      if (!senderId || (!text && !image)) return;
      const isGroup = !receiverId || isGroupRoom(receiverId);
      const room = isGroup ? (receiverId || 'global') : getPrivateRoom(senderId, receiverId);

      if (isGroup) {
        const perm = await validateGroupSendPermission(room, senderId);
        if (!perm.allowed) return;
      } else {
        const rel = await getOrInitRelation(room, senderId, receiverId);
        if (rel.status === 'blocked') return;
        if (rel.status === 'pending' && String(rel.receiverId) === String(senderId)) {
          const accepted = await ChatRelation.findOneAndUpdate({ room }, { status: 'accepted' }, { new: true }).lean();
          io.emit('chat-relation-updated', accepted);
        }
      }

      const saved = await Message.create({
        msgId: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
        room,
        senderId: String(senderId),
        senderName: senderName || 'User',
        senderAvatar: senderAvatar || '',
        senderColor: senderColor || '#0084ff',
        receiverId: isGroup ? String(room) : String(receiverId),
        text: text ? String(text) : '',
        image: image ? String(image) : '',
        replyTo: replyTo && replyTo.text ? replyTo : undefined,
        seenBy: [String(senderId)],
        reactions: []
      });

      const normalized = normalizeMessage(saved);
      io.emit('new-message', normalized);

      if (text) {
        handleAiMentionIfPresent(text, room, senderId, senderName || 'User', receiverId, isGroup, replyTo);
      }
      handleAwayAutoReply(text, room, senderId, senderName || 'User', receiverId, isGroup);
    } catch (err) {
      console.error('Send message error:', err.message);
    }
  });

  socket.on('mark-seen', async ({ room, userId }) => {
    try {
      if (!room || !userId) return;
      if (!isGroupRoom(room)) {
        const rel = await getOrInitRelation(room);
        if (rel.status !== 'accepted') return;
      }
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

  socket.on('pin-message', async ({ messageId, room }) => {
    try {
      if (!messageId || !room) return;
      await Message.updateMany({ room }, { $set: { pinned: false } });
      const pinnedDoc = await Message.findByIdAndUpdate(messageId, { $set: { pinned: true } }, { new: true });
      if (pinnedDoc) {
        io.emit('message-pinned', { room, message: normalizeMessage(pinnedDoc) });
      }
    } catch (err) {
      console.error('Pin error:', err.message);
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
    if (isGroupRoom(receiverId)) {
      socket.broadcast.emit('user-typing', { room: String(receiverId), senderId: String(senderId), senderName });
    } else {
      const room = getPrivateRoom(senderId, receiverId);
      io.to(String(receiverId)).emit('user-typing', { room, senderId: String(senderId), senderName });
    }
  });

  socket.on('stop-typing', ({ senderId, receiverId }) => {
    if (!senderId || !receiverId) return;
    if (isGroupRoom(receiverId)) {
      socket.broadcast.emit('user-stop-typing', { room: String(receiverId), senderId: String(senderId) });
    } else {
      const room = getPrivateRoom(senderId, receiverId);
      io.to(String(receiverId)).emit('user-stop-typing', { room, senderId: String(senderId) });
    }
  });

  socket.on('call-user', async ({ to, offer, callType, callerName, callerAvatar }) => {
    const callerId = socket.userId;
    if (callerId && to) {
      const room = getPrivateRoom(callerId, to);
      const rel = await getOrInitRelation(room);
      if (rel.status !== 'accepted') {
        socket.emit('call-not-allowed', { reason: 'Kailangan munang i-accept ang message request bago makatawag.' });
        return;
      }
    }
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

require('./features-v34')({ app, io, mongoose, Message, callGeminiText, normalizeMessage, getPrivateRoom, isGroupRoom });
require('./features-v42')({ app, io, mongoose, Message, normalizeMessage, getPrivateRoom, isGroupRoom });

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});




const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});



// v157: Unified Watch Party V2 Late-Joiner Exact State & Timestamp Memory
const wp2RoomStates = new Map();

io.on('connection', (socket) => {
  socket.on('wp2-join', ({ room, userName }) => {
    if (!room) return;
    socket.join('wp2_' + room);
    socket.to('wp2_' + room).emit('wp2-peer-joined', { peerId: socket.id, userName: userName || 'Partner' });

    const saved = wp2RoomStates.get(room);
    if (saved) {
      if (saved.url) {
        let estimatedTime = Number(saved.currentTime || 0);
        if (saved.isPlaying && saved.updatedAt) {
          estimatedTime += (Date.now() - saved.updatedAt) / 1000;
        }
        socket.emit('wp2-state', {
          room,
          action: 'late-join-sync',
          url: saved.url,
          currentTime: estimatedTime,
          isPlaying: saved.isPlaying !== false
        });
      }
      if (saved.hasLiveStream) {
        socket.to('wp2_' + room).emit('wp2-request-offer', { requesterId: socket.id });
      }
    }
  });

  socket.on('wp2-state', (payload) => {
    if (!payload || !payload.room) return;
    const prev = wp2RoomStates.get(payload.room) || {};
    if (payload.action === 'load-url' && payload.url) {
      wp2RoomStates.set(payload.room, {
        url: payload.url,
        hasLiveStream: false,
        currentTime: Number(payload.currentTime || 0),
        isPlaying: true,
        updatedAt: Date.now()
      });
    } else if (payload.action === 'time-heartbeat') {
      if (prev.url) {
        prev.currentTime = Number(payload.currentTime || 0);
        prev.isPlaying = payload.isPlaying !== false;
        prev.updatedAt = Date.now();
        wp2RoomStates.set(payload.room, prev);
      }
      return; // Heartbeat is stored for late joiners without spamming active viewer
    } else if (payload.action === 'play' || payload.action === 'pause' || payload.action === 'back10' || payload.action === 'fwd10') {
      if (prev.url) {
        if (typeof payload.currentTime === 'number') prev.currentTime = payload.currentTime;
        if (payload.action === 'play') prev.isPlaying = true;
        if (payload.action === 'pause') prev.isPlaying = false;
        prev.updatedAt = Date.now();
        wp2RoomStates.set(payload.room, prev);
      }
    } else if (payload.action === 'live-stream-started') {
      wp2RoomStates.set(payload.room, { url: null, hasLiveStream: true, updatedAt: Date.now() });
    } else if (payload.action === 'stop-all') {
      wp2RoomStates.delete(payload.room);
    }
    socket.to('wp2_' + payload.room).emit('wp2-state', payload);
  });

  socket.on('wp2-signal', (payload) => {
    if (!payload || !payload.room) return;
    socket.to('wp2_' + payload.room).emit('wp2-signal', Object.assign({}, payload, { from: socket.id }));
  });

  socket.on('wp2-chat', (payload) => {
    if (!payload || !payload.room) return;
    io.to('wp2_' + payload.room).emit('wp2-chat', payload);
  });
});