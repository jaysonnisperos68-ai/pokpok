module.exports = function mountFeaturesV34({ app, io, mongoose, Message, callGeminiText, normalizeMessage, getPrivateRoom, isGroupRoom }) {
  const storySchema = new mongoose.Schema({
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    userAvatar: { type: String, default: '' },
    userColor: { type: String, default: '#0084ff' },
    text: { type: String, default: '' },
    image: { type: String, default: '' },
    bgGradient: { type: String, default: 'linear-gradient(135deg, #0084ff, #8e24aa)' },
    musicTitle: { type: String, default: '' },
    musicData: { type: String, default: '' },
    viewers: [{ userId: String, userName: String }],
    reactions: [{ userId: String, userName: String, emoji: String }],
    expiresAt: { type: Date, required: true, index: true }
  }, { timestamps: true });

  const scheduledMsgSchema = new mongoose.Schema({
    room: { type: String, required: true },
    senderId: { type: String, required: true },
    senderName: { type: String, required: true },
    senderAvatar: { type: String, default: '' },
    senderColor: { type: String, default: '#0084ff' },
    receiverId: { type: String, required: true },
    text: { type: String, required: true },
    sendAt: { type: Date, required: true, index: true },
    sent: { type: Boolean, default: false }
  }, { timestamps: true });

  const Story = mongoose.models.Story || mongoose.model('Story', storySchema);
  const ScheduledMessage = mongoose.models.ScheduledMessage || mongoose.model('ScheduledMessage', scheduledMsgSchema);

  // 1. AI Chat Summary & Catch-Up
  app.post('/api/ai-catchup', async (req, res) => {
    try {
      const { room, userName } = req.body;
      if (!room) return res.status(400).json({ error: 'Missing room' });

      const docs = await Message.find({ room }).sort({ createdAt: -1 }).limit(40).lean();
      if (!docs.length) {
        return res.json({ summary: '• Walang pang messages sa conversation na ito.' });
      }

      const transcript = docs
        .reverse()
        .map((m) => `${m.senderName || 'User'}: ${m.text || (m.image ? '[Photo]' : '[Activity]')}`)
        .join('\n');

      const prompt = `Ikaw ay isang helpful AI assistant sa Messenger. I-summarize ang huling ${docs.length} messages sa chat room na ito para kay ${userName || 'User'} sa 3 hanggang 5 maiikling Taglish bullet points (gamitin ang "• " sa simula ng bawat bullet).
I-highlight ang:
- Pinag-usapang plano, lugar, o oras
- Mga napagkasunduan o poll results
- Mga tanong na hindi pa nasasagot

Chat transcript:
${transcript}`;

      const summary = await callGeminiText(prompt);
      res.json({
        summary: summary || '• Hindi ma-generate ang AI summary ngayon (busy ang AI). Subukan ulit pagkalipas ng ilang segundo.'
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 2. 24-Hour Stories / My Day
  app.get('/api/stories', async (req, res) => {
    try {
      const active = await Story.find({ expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean();
      res.json(active);
    } catch (err) {
      res.status(500).json([]);
    }
  });

  app.post('/api/stories', async (req, res) => {
    try {
      const { userId, userName, userAvatar, userColor, text, image, bgGradient, musicTitle, musicData } = req.body;
      if (!userId || (!text && !image)) return res.status(400).json({ error: 'Missing story content' });

      const created = await Story.create({
        userId: String(userId),
        userName: userName || 'User',
        userAvatar: userAvatar || '',
        userColor: userColor || '#0084ff',
        text: text ? String(text).trim() : '',
        image: image ? String(image) : '',
        bgGradient: bgGradient || 'linear-gradient(135deg, #0084ff, #8e24aa)',
        musicTitle: musicTitle ? String(musicTitle).trim() : '',
        musicData: musicData ? String(musicData) : '',
        viewers: [],
        reactions: [],
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      });

      const plain = created.toObject();
      io.emit('stories-updated');
      res.json(plain);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/stories/:id/view', async (req, res) => {
    try {
      const { userId, userName } = req.body;
      if (!userId) return res.json({ ok: true });
      const story = await Story.findById(req.params.id);
      if (!story) return res.status(404).json({ error: 'Story not found' });

      if (String(story.userId) !== String(userId)) {
        const already = (story.viewers || []).some((v) => String(v.userId) === String(userId));
        if (!already) {
          story.viewers.push({ userId: String(userId), userName: userName || 'User' });
          await story.save();
          io.emit('stories-updated');
        }
      }
      res.json(story.toObject());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/stories/:id/react', async (req, res) => {
    try {
      const { userId, userName, emoji } = req.body;
      const story = await Story.findById(req.params.id);
      if (!story) return res.status(404).json({ error: 'Story not found' });

      story.reactions = (story.reactions || []).filter((r) => String(r.userId) !== String(userId));
      story.reactions.push({ userId: String(userId), userName: userName || 'User', emoji: emoji || '❤️' });
      await story.save();
      io.emit('stories-updated');
      io.emit('story-reacted', { storyId: String(story._id), ownerId: String(story.userId), userId: String(userId), userName: userName || 'User', emoji: emoji || '❤️', reactions: story.reactions || [] });
      res.json(story.toObject());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 3. Mini Chat Games (Tic-Tac-Toe & Rock-Paper-Scissors)
  app.post('/api/games/create', async (req, res) => {
    try {
      const { senderId, senderName, senderAvatar, senderColor, receiverId, gameType } = req.body;
      if (!senderId || !gameType) return res.status(400).json({ error: 'Missing game fields' });

      const isGroup = !receiverId || isGroupRoom(receiverId);
      const room = isGroup ? (receiverId || 'global') : getPrivateRoom(senderId, receiverId);

      const gameData = gameType === 'rps'
        ? {
            type: 'rps',
            p1: { id: String(senderId), name: senderName || 'Player 1', choice: '' },
            p2: { id: isGroup ? '' : String(receiverId), name: isGroup ? 'Waiting...' : 'Opponent', choice: '' },
            winner: ''
          }
        : {
            type: 'ttt',
            board: ['', '', '', '', '', '', '', '', ''],
            xPlayer: { id: String(senderId), name: senderName || 'Player X' },
            oPlayer: isGroup ? null : { id: String(receiverId), name: 'Player O' },
            turn: 'X',
            winner: ''
          };

      const saved = await Message.create({
        msgId: 'game_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        room,
        senderId: String(senderId),
        senderName: senderName || 'User',
        senderAvatar: senderAvatar || '',
        senderColor: senderColor || '#0084ff',
        receiverId: isGroup ? String(room) : String(receiverId),
        text: gameType === 'rps' ? '🎮 Rock-Paper-Scissors Challenge!' : '🎮 Tic-Tac-Toe Challenge!',
        gameData,
        seenBy: [String(senderId)],
        reactions: []
      });

      const plain = normalizeMessage(saved);
      plain.gameData = saved.gameData;
      io.emit('new-message', plain);
      res.json(plain);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/games/move', async (req, res) => {
    try {
      const { messageId, userId, userName, cellIndex, choice } = req.body;
      const msg = await Message.findById(messageId);
      if (!msg || !msg.gameData) return res.status(404).json({ error: 'Game not found' });

      const g = msg.gameData;
      const uid = String(userId);

      if (g.type === 'ttt') {
        if (g.winner) return res.json(g);
        const idx = Number(cellIndex);
        if (idx < 0 || idx > 8 || g.board[idx]) return res.json(g);

        if (g.turn === 'X') {
          if (String(g.xPlayer.id) !== uid) return res.status(403).json({ error: 'Turn ni Player X!' });
          g.board[idx] = 'X';
          g.turn = 'O';
        } else {
          if (!g.oPlayer || !g.oPlayer.id) {
            if (String(g.xPlayer.id) === uid) return res.status(403).json({ error: 'Hintayin ang kalaban para sa O!' });
            g.oPlayer = { id: uid, name: userName || 'Player O' };
          } else if (String(g.oPlayer.id) !== uid) {
            return res.status(403).json({ error: 'Turn ni Player O!' });
          } else if (userName && g.oPlayer.name === 'Player O') {
            g.oPlayer.name = userName;
          }
          g.board[idx] = 'O';
          g.turn = 'X';
        }

        const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
        for (const [a, b, c] of lines) {
          if (g.board[a] && g.board[a] === g.board[b] && g.board[a] === g.board[c]) {
            g.winner = g.board[a];
            break;
          }
        }
        if (!g.winner && g.board.every((cell) => cell !== '')) {
          g.winner = 'draw';
        }
      } else if (g.type === 'rps') {
        if (g.winner) return res.json(g);
        if (!['rock', 'paper', 'scissors'].includes(choice)) return res.status(400).json({ error: 'Invalid move' });

        if (String(g.p1.id) === uid) {
          g.p1.choice = choice;
        } else {
          if (!g.p2.id) {
            g.p2.id = uid;
            g.p2.name = userName || 'Player 2';
          } else if (String(g.p2.id) !== uid) {
            return res.status(403).json({ error: 'Full na ang 2-player game na ito.' });
          } else if (userName && g.p2.name === 'Opponent') {
            g.p2.name = userName;
          }
          g.p2.choice = choice;
        }

        if (g.p1.choice && g.p2.choice) {
          const c1 = g.p1.choice;
          const c2 = g.p2.choice;
          if (c1 === c2) g.winner = 'draw';
          else if ((c1 === 'rock' && c2 === 'scissors') || (c1 === 'paper' && c2 === 'rock') || (c1 === 'scissors' && c2 === 'paper')) {
            g.winner = g.p1.name;
          } else {
            g.winner = g.p2.name;
          }
        }
      }

      msg.markModified('gameData');
      await msg.save();
      io.emit('game-updated', { messageId: String(msg._id), room: msg.room, gameData: msg.gameData });
      res.json(msg.gameData);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 4. Scheduled Messages (Send Later)
  app.get('/api/scheduled-messages/:userId', async (req, res) => {
    try {
      const list = await ScheduledMessage.find({ senderId: String(req.params.userId), sent: false }).sort({ sendAt: 1 }).lean();
      res.json(list);
    } catch (err) {
      res.status(500).json([]);
    }
  });

  app.post('/api/scheduled-messages', async (req, res) => {
    try {
      const { senderId, senderName, senderAvatar, senderColor, receiverId, text, sendAt } = req.body;
      if (!senderId || !receiverId || !text || !sendAt) return res.status(400).json({ error: 'Missing schedule fields' });

      const targetDate = new Date(sendAt);
      if (isNaN(targetDate.getTime())) return res.status(400).json({ error: 'Invalid date/time' });

      const isGroup = isGroupRoom(receiverId);
      const room = isGroup ? String(receiverId) : getPrivateRoom(senderId, receiverId);

      const created = await ScheduledMessage.create({
        room,
        senderId: String(senderId),
        senderName: senderName || 'User',
        senderAvatar: senderAvatar || '',
        senderColor: senderColor || '#0084ff',
        receiverId: String(receiverId),
        text: String(text).trim(),
        sendAt: targetDate,
        sent: false
      });
      res.json(created.toObject());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/scheduled-messages/:id', async (req, res) => {
    try {
      await ScheduledMessage.findByIdAndDelete(req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Background worker every 5 seconds to deliver due scheduled messages
  setInterval(async () => {
    try {
      const dueList = await ScheduledMessage.find({ sent: false, sendAt: { $lte: new Date() } }).limit(20);
      for (const item of dueList) {
        item.sent = true;
        await item.save();

        const saved = await Message.create({
          msgId: 'sched_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          room: item.room,
          senderId: item.senderId,
          senderName: item.senderName,
          senderAvatar: item.senderAvatar,
          senderColor: item.senderColor,
          receiverId: item.receiverId,
          text: `⏰ ${item.text}`,
          seenBy: [item.senderId],
          reactions: []
        });

        io.emit('new-message', normalizeMessage(saved));
        io.to(String(item.senderId)).emit('scheduled-delivered', { id: String(item._id) });
      }
    } catch (e) {}
  }, 5000);
};
