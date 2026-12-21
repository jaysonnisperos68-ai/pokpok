(function () {
  function parseMusicInput(rawUrl) {
    const clean = String(rawUrl || '').trim();
    if (!clean) return null;

    // 1. Spotify Track / Album / Playlist / Episode
    const spMatch = clean.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|episode)\/([a-zA-Z0-9]+)/i);
    if (spMatch) {
      return {
        provider: 'Spotify',
        type: 'iframe',
        height: spMatch[1].toLowerCase() === 'track' ? 152 : 232,
        src: `https://spotify.com{spMatch[1].toLowerCase()}/${spMatch[2]}?utm_source=generator&theme=0`
      };
    }

    // 2. SoundCloud Track / Set
    if (/soundcloud\.com\/[^/]+\/[^/]+/i.test(clean)) {
      return {
        provider: 'SoundCloud',
        type: 'iframe',
        height: 166,
        src: `https://soundcloud.com{encodeURIComponent(clean)}&color=%23ff5500&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`
      };
    }

    // 3. YouTube / YouTube Music Link
    const ytMatch = clean.match(/(?:music\.youtube\.com|youtube\.com|youtu\.be)\/(?:watch\?v=|embed\/|shorts\/)?([a-zA-Z0-9_-]{11})/i);
    if (ytMatch) {
      const ytHost = ['www', 'youtube', 'com'].join('.');
      return {
        provider: 'YouTube Music',
        type: 'iframe',
        height: 180,
        src: `https://${ytHost}/embed/${ytMatch[1]}?rel=0&playsinline=1`
      };
    }

    // 4. Direct Audio File (.mp3, .wav, .ogg, .m4a)
    if (/\.(mp3|wav|ogg|m4a)(\?.*)?$/i.test(clean)) {
      return {
        provider: 'Audio Track',
        type: 'audio',
        height: 54,
        src: clean
      };
    }

    return null;
  }

  function ensureMusicJamModal() {
    if (document.getElementById('musicJamModalOverlay')) return;
    const ov = document.createElement('div');
    ov.id = 'musicJamModalOverlay';
    ov.className = 'login-overlay';
    ov.style.cssText = 'display:none; z-index:9790;';
    ov.onclick = () => { ov.style.display = 'none'; };
    ov.innerHTML = `
      <div class="login-card" style="max-width:410px; width:92%; text-align:left;" onclick="event.stopPropagation()">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(128,128,128,0.2); padding-bottom:10px; margin-bottom:10px;">
          <h3 style="font-size:17px; margin:0;">🎵 Music Jam / Song Share</h3>
          <button type="button" class="dots-btn" onclick="document.getElementById('musicJamModalOverlay').style.display='none'">✕</button>
        </div>
        <label style="font-size:12px; font-weight:700; color:var(--text-sub);">SONG URL (Spotify, SoundCloud, YouTube Music, o .mp3)</label>
        <input type="text" id="musicJamUrlInput" placeholder="https://spotify.com..." style="margin-top:4px; margin-bottom:10px;">
        <label style="font-size:12px; font-weight:700; color:var(--text-sub);">DEDICATION / CAPTION (Optional)</label>
        <input type="text" id="musicJamNoteInput" placeholder="Para sa'yo tong kanta na 'to 🎧" style="margin-top:4px; margin-bottom:12px;">
        <button type="button" onclick="submitMusicJamCard()" style="background:linear-gradient(135deg,#1db954,#15803d); color:#fff; border:none; padding:11px; border-radius:11px; font-size:14px; font-weight:800; cursor:pointer; width:100%;">
          🎵 Share Music Jam Card
        </button>
      </div>
    `;
    document.body.appendChild(ov);
  }

  window.openMusicJamModal = function () {
    ensureMusicJamModal();
    document.getElementById('musicJamUrlInput').value = '';
    document.getElementById('musicJamNoteInput').value = '';
    document.getElementById('musicJamModalOverlay').style.display = 'flex';
  };

  window.submitMusicJamCard = function () {
    const rawUrl = (document.getElementById('musicJamUrlInput')?.value || '').trim();
    const note = (document.getElementById('musicJamNoteInput')?.value || '').trim();
    const parsed = parseMusicInput(rawUrl);
    if (!parsed) {
      alert('Maglagay ng valid Spotify, SoundCloud, YouTube Music, o .mp3 link.');
      return;
    }
    if (typeof activeChat === 'undefined' || !activeChat || typeof currentUser === 'undefined' || !currentUser) return;

    const payload = `[MUSIC_JAM]|${encodeURIComponent(rawUrl)}|${encodeURIComponent(note || 'Now Playing 🎧')}`;
    const msgObj = {
      senderId: String(currentUser._id),
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar || '',
      senderColor: currentUser.color || '#1db954',
      receiverId: String(activeChat.id),
      room: typeof getRoomId === 'function' ? getRoomId(activeChat.id) : String(activeChat.id),
      text: payload,
      createdAt: new Date().toISOString()
    };

    if (typeof socket !== 'undefined' && socket) {
      socket.emit('send-message', msgObj);
    }
    document.getElementById('musicJamModalOverlay').style.display = 'none';
  };

  function upgradeMusicJamBubbles() {
    document.querySelectorAll('[id^="bubble-text-"]').forEach((el) => {
      if (el.dataset.musicRendered === '1') return;
      const rawText = (el.textContent || '').trim();
      if (!rawText.startsWith('[MUSIC_JAM]|')) return;

      const parts = rawText.split('|');
      const songUrl = decodeURIComponent(parts[1] || '');
      const note = decodeURIComponent(parts[2] || 'Now Playing 🎧');
      const parsed = parseMusicInput(songUrl);
      if (!parsed) return;

      el.dataset.musicRendered = '1';
      const safeNote = note.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const playerHtml = parsed.type === 'audio'
        ? `<audio controls preload="none" src="${parsed.src}" style="width:100%; height:40px; margin-top:8px;"></audio>`
        : `<iframe src="${parsed.src}" width="100%" height="${parsed.height}" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" style="border-radius:12px; margin-top:8px; display:block; background:#121212;"></iframe>`;

      el.innerHTML = `
        <div onclick="event.stopPropagation()" style="min-width:255px; max-width:340px; background:linear-gradient(135deg,#0f172a,#1e293b); border:1.5px solid #1db954; border-radius:16px; padding:11px 12px; color:#fff;">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; font-weight:800; color:#4ade80; letter-spacing:0.5px;">
            <span>🎵 MUSIC JAM • ${parsed.provider.toUpperCase()}</span>
            <a href="${songUrl.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer" style="color:#94a3b8; text-decoration:none; font-size:11px;">↗ Open</a>
          </div>
          <div style="font-size:13.5px; font-weight:700; margin-top:4px; color:#f8fafc;">${safeNote}</div>
          ${playerHtml}
        </div>
      `;
    });
  }

  function injectMusicJamButton() {
    const targets = [
      document.getElementById('cleanSettingsConvoTools'),
      document.getElementById('convoToolsSettingsBox')
    ];
    targets.forEach((box) => {
      if (box && !box.querySelector('.music-jam-tool-btn')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'music-jam-tool-btn';
        btn.style.cssText = 'display:flex; align-items:center; gap:10px; background:var(--bg-input); color:var(--text-main); border:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:700; cursor:pointer; width:100%;';
        btn.innerHTML = '<span style="font-size:18px;">🎵</span><span>Music Jam / Share Song</span>';
        btn.onclick = () => {
          document.querySelectorAll('.login-overlay').forEach((ov) => {
            if (ov.id !== 'musicJamModalOverlay') ov.style.display = 'none';
          });
          openMusicJamModal();
        };
        box.insertBefore(btn, box.children[1] || null);
      }
    });
  }

  setInterval(() => {
    injectMusicJamButton();
    upgradeMusicJamBubbles();
  }, 500);
})();