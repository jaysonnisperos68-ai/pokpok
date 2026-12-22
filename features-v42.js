module.exports = function mountFeaturesV42({ app, io, mongoose, Message, normalizeMessage, getPrivateRoom, isGroupRoom }) {
  const roomMetaSchema = new mongoose.Schema({
    room: { type: String, unique: true, index: true },
    nicknames: { type: mongoose.Schema.Types.Mixed, default: {} },
    watchVideoId: { type: String, default: '' },
    watchPlaying: { type: Boolean, default: false }
  }, { timestamps: true, strict: false });

  const RoomMeta = mongoose.models.RoomMeta || mongoose.model('RoomMeta', roomMetaSchema);

  app.get('/api/room-meta/:room', async (req, res) => {
    try {
      const doc = await RoomMeta.findOne({ room: req.params.room }).lean();
      res.json(doc || { room: req.params.room, nicknames: {}, watchVideoId: '', watchPlaying: false });
    } catch (e) {
      res.json({ room: req.params.room, nicknames: {}, watchVideoId: '', watchPlaying: false });
    }
  });

  app.post('/api/room-nickname', async (req, res) => {
    try {
      const { room, targetUserId, nickname } = req.body;
      if (!room || !targetUserId) return res.status(400).json({ error: 'Missing fields' });

      let doc = await RoomMeta.findOne({ room });
      if (!doc) doc = await RoomMeta.create({ room, nicknames: {} });

      const nicks = Object.assign({}, doc.nicknames || {});
      if (nickname && String(nickname).trim()) {
        nicks[String(targetUserId)] = String(nickname).trim();
      } else {
        delete nicks[String(targetUserId)];
      }
      doc.nicknames = nicks;
      doc.markModified('nicknames');
      await doc.save();

      io.emit('room-nickname-updated', { room, nicknames: nicks });
      res.json({ room, nicknames: nicks });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  io.on('connection', (socket) => {
    socket.on('watch-together-sync', async ({ room, videoId, action, currentTime, senderName, chatText }) => {
      if (!room) return;
      try {
        if (videoId) {
          await RoomMeta.findOneAndUpdate(
            { room },
            { room, watchVideoId: String(videoId), watchPlaying: action !== 'pause' },
            { upsert: true }
          );
        }
      } catch (e) {}
      io.emit('watch-together-broadcast', { room, videoId, action, currentTime, senderName, chatText });
    });
  });

  app.post('/api/split-bill/create', async (req, res) => {
    try {
      const { senderId, senderName, senderAvatar, senderColor, receiverId, title, totalAmount, participants } = req.body;
      if (!senderId || !title || !totalAmount) return res.status(400).json({ error: 'Missing bill details' });

      const amt = Number(totalAmount);
      if (isNaN(amt) || amt <= 0) return res.status(400).json({ error: 'Invalid amount' });

      const isGroup = !receiverId || isGroupRoom(receiverId);
      const room = isGroup ? (receiverId || 'global') : getPrivateRoom(senderId, receiverId);

      const cleanMembers = Array.isArray(participants) && participants.length > 0
        ? participants.map((p) => ({
            userId: String(p.userId),
            name: String(p.name || 'User'),
            paid: String(p.userId) === String(senderId)
          }))
        : [{ userId: String(senderId), name: String(senderName || 'User'), paid: true }];

      const splitBill = {
        title: String(title).trim(),
        totalAmount: amt,
        createdBy: String(senderId),
        createdByName: String(senderName || 'User'),
        members: cleanMembers
      };

      const saved = await Message.create({
        msgId: 'bill_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        room,
        senderId: String(senderId),
        senderName: senderName || 'User',
        senderAvatar: senderAvatar || '',
        senderColor: senderColor || '#0084ff',
        receiverId: isGroup ? String(room) : String(receiverId),
        text: `💸 Split Bill: ${splitBill.title} (₱${amt.toLocaleString()})`,
        splitBill,
        seenBy: [String(senderId)],
        reactions: []
      });

      const plain = normalizeMessage(saved);
      plain.splitBill = saved.splitBill;
      io.emit('new-message', plain);
      res.json(plain);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/split-bill/toggle-paid', async (req, res) => {
    try {
      const { messageId, userId } = req.body;
      const msg = await Message.findById(messageId);
      if (!msg || !msg.splitBill) return res.status(404).json({ error: 'Bill not found' });

      const uid = String(userId);
      const member = (msg.splitBill.members || []).find((m) => String(m.userId) === uid);
      if (!member) return res.status(403).json({ error: 'Hindi ka kasali sa split bill na ito.' });

      member.paid = !member.paid;
      msg.markModified('splitBill');
      await msg.save();

      io.emit('split-bill-updated', { messageId: String(msg._id), room: msg.room, splitBill: msg.splitBill });
      res.json(msg.splitBill);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // Universal Safe Video Link Resolver for Watch Party Room
  app.post('/api/watch/resolve', async (req, res) => {
    try {
      const rawUrl = String(req.body?.url || '').trim();
      if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
        return res.status(400).json({ error: 'Invalid URL' });
      }
      const lower = rawUrl.toLowerCase();
      const blocked = ['porn', 'xxx', 'xvideos', 'xnxx', 'redtube', 'youporn', 'xhamster', 'brazzers', 'onlyfans', 'nsfw'];
      if (blocked.some((w) => lower.includes(w))) {
        return res.status(403).json({ error: 'Adult or explicit links are not allowed.' });
      }

      const ytMatch = rawUrl.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      if (ytMatch) {
        const ytHost = ['www', 'youtube', 'com'].join('.');
        return res.json({ mode: 'yt', src: `https://${ytHost}/embed/${ytMatch[1]}?enablejsapi=1&autoplay=1&rel=0&playsinline=1` });
      }

      const vimeoMatch = rawUrl.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
      if (vimeoMatch) {
        return res.json({ mode: 'iframe', src: `https://vimeo.com{vimeoMatch[1]}?autoplay=1` });
      }

      const dmMatch = rawUrl.match(/(?:dailymotion\.com\/video\/|dai\.ly\/)([a-zA-Z0-9]+)/i);
      if (dmMatch) {
        return res.json({ mode: 'iframe', src: `https://dailymotion.com{dmMatch[1]}?autoplay=1` });
      }

      const tkMatch = rawUrl.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/i);
      if (tkMatch) {
        return res.json({ mode: 'iframe', src: `https://tiktok.com{tkMatch[1]}` });
      }

      if (lower.includes('facebook.com') && (lower.includes('/videos/') || lower.includes('watch') || lower.includes('/reel/'))) {
        return res.json({ mode: 'iframe', src: `https://facebook.com{encodeURIComponent(rawUrl)}&show_text=false&autoplay=true` });
      }

      if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(rawUrl)) {
        return res.json({ mode: 'html5', src: rawUrl });
      }

      // Fetch page metadata to extract direct og:video / mp4 stream if available
      const resp = await fetch(rawUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      const html = await resp.text();
      const ogVid = html.match(/<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/i)
                 || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url|:url)?["']/i);
      if (ogVid && ogVid[1]) {
        const found = ogVid[1].replace(/&amp;/g, '&');
        const isDirectFile = /\.(mp4|webm|ogg)(\?.*)?$/i.test(found);
        return res.json({ mode: isDirectFile ? 'html5' : 'iframe', src: found });
      }

      return res.json({ mode: 'iframe', src: rawUrl });
    } catch (err) {
      return res.status(500).json({ error: 'Hindi ma-resolve ang video link na ito.' });
    }
  });

  io.on('connection', (socket) => {
    socket.on('wt-rtc-signal', ({ room, toSocketId, fromUserId, fromName, signalType, sdp, candidate }) => {
      if (!room) return;
      if (toSocketId) {
        io.to(toSocketId).emit('wt-rtc-signal', { room, fromSocketId: socket.id, fromUserId, fromName, signalType, sdp, candidate });
      } else {
        socket.broadcast.emit('wt-rtc-signal', { room, fromSocketId: socket.id, fromUserId, fromName, signalType, sdp, candidate });
      }
    });
  });

  io.on('connection', (socket) => { socket.on('user-note-updated', (data) => { if (data) io.emit('user-note-broadcast', data); }); });

  app.post('/api/stories/delete-by-user', async (req, res) => {
    try {
      const mongoose = require('mongoose');
      const uName = String(req.body?.userName || '').trim();
      if (uName && mongoose.models.Story) {
        await mongoose.models.Story.deleteMany({ userName: new RegExp('^' + uName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') });
      }
      res.json({ ok: true });
    } catch (e) {
      res.json({ ok: false });
    }
  });

  app.post('/api/stories/clear-all', async (req, res) => {
    try {
      const mongoose = require('mongoose');
      for (const modelName of Object.keys(mongoose.models)) {
        if (modelName.toLowerCase().includes('stor')) {
          await mongoose.models[modelName].deleteMany({});
        }
      }
      if (mongoose.connection && mongoose.connection.db) {
        const cols = await mongoose.connection.db.listCollections().toArray();
        for (const c of cols) {
          if (c.name.toLowerCase().includes('stor')) {
            await mongoose.connection.db.collection(c.name).deleteMany({});
          }
        }
      }
      res.json({ ok: true });
    } catch (e) {
      res.json({ ok: false });
    }
  });

  io.on('connection', (socket) => { socket.on('send-nudge-buzz', (data) => { if (data) socket.broadcast.emit('receive-nudge-buzz', data); }); socket.on('send-message', (data) => { if (data && data.receiverId) socket.broadcast.emit('incoming-chat-push', data); }); });
};