(function () {
  // 1. Deduplicate My Day circles so ONLY ONE circle appears per user
  function groupDuplicateStoryCircles() {
    const row = document.getElementById('storiesRow') || document.querySelector('.stories-row, .stories-bar');
    if (!row) return;

    const seenUsers = new Map();
    const items = Array.from(row.children);

    items.forEach((el) => {
      // Keep the "+ My Day" add button untouched
      const txt = (el.textContent || '').trim();
      if (txt === '+My Day' || txt === '+ My Day' || el.classList.contains('add-story-btn') || el.querySelector('.add-story-plus')) {
        return;
      }

      const nameEl = el.querySelector('span, small, p, div:last-child');
      const userName = (nameEl ? nameEl.textContent : txt).trim().toLowerCase();
      if (!userName) return;

      if (!seenUsers.has(userName)) {
        seenUsers.set(userName, { firstEl: el, count: 1 });
        el.style.display = '';
      } else {
        const entry = seenUsers.get(userName);
        entry.count += 1;
        el.style.display = 'none';

        // Add subtle count badge on the single user circle if > 1 story
        let badge = entry.firstEl.querySelector('.story-group-count-badge');
        if (!badge) {
          entry.firstEl.style.position = 'relative';
          badge = document.createElement('span');
          badge.className = 'story-group-count-badge';
          badge.style.cssText = 'position:absolute; top:0; right:2px; background:#0084ff; color:#fff; font-size:10px; font-weight:800; padding:1px 5px; border-radius:10px; border:1.5px solid #0f172a; z-index:5;';
          entry.firstEl.appendChild(badge);
        }
        badge.textContent = String(entry.count);
      }
    });
  }

  // 2. Prevent accidental double-click duplicate story uploads
  function guardStorySubmitButtons() {
    document.querySelectorAll('button').forEach((btn) => {
      if (btn.dataset.storyGuard === '1') return;
      const label = (btn.textContent || '').toLowerCase();
      if (label.includes('post story') || label.includes('share to story') || label.includes('add to my day')) {
        btn.dataset.storyGuard = '1';
        btn.addEventListener('click', () => {
          if (btn.dataset.submitting === '1') return;
          btn.dataset.submitting = '1';
          btn.style.opacity = '0.6';
          btn.style.pointerEvents = 'none';
          setTimeout(() => {
            btn.dataset.submitting = '0';
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
          }, 3000);
        }, true);
      }
    });
  }

  // 3. Messenger-Style "Notes + Music" Bubble above My Day Bar
  function ensureNoteModal() {
    if (document.getElementById('messengerNoteModalOverlay')) return;
    const ov = document.createElement('div');
    ov.id = 'messengerNoteModalOverlay';
    ov.className = 'login-overlay';
    ov.style.cssText = 'display:none; z-index:9798;';
    ov.onclick = () => { ov.style.display = 'none'; };
    ov.innerHTML = `
      <div class="login-card" style="max-width:390px; width:92%; text-align:left;" onclick="event.stopPropagation()">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(128,128,128,0.2); padding-bottom:10px; margin-bottom:10px;">
          <h3 style="font-size:17px; margin:0;">💭 Share a Note & Music</h3>
          <button type="button" class="dots-btn" onclick="document.getElementById('messengerNoteModalOverlay').style.display='none'">✕</button>
        </div>
        <label style="font-size:12px; font-weight:700; color:var(--text-sub);">THOUGHT / NOTE (Max 60 chars)</label>
        <input type="text" id="messengerNoteTextInput" maxlength="60" placeholder="Share a thought... 💭" style="margin-top:4px; margin-bottom:10px;">
        <label style="font-size:12px; font-weight:700; color:var(--text-sub);">MUSIC LINK (Optional: Spotify, YouTube Music, SoundCloud)</label>
        <input type="text" id="messengerNoteMusicInput" placeholder="https://spotify.com..." style="margin-top:4px; margin-bottom:12px;">
        <div style="display:flex; gap:8px;">
          <button type="button" onclick="clearMyMessengerNote()" style="flex:1; background:rgba(239,68,68,0.18); color:#f87171; border:1px solid rgba(239,68,68,0.35); padding:10px; border-radius:11px; font-size:13px; font-weight:800; cursor:pointer;">
            🗑️ Clear Note
          </button>
          <button type="button" onclick="saveMyMessengerNote()" style="flex:2; background:#0084ff; color:#fff; border:none; padding:10px; border-radius:11px; font-size:13.5px; font-weight:800; cursor:pointer;">
            💭 Share Note
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(ov);
  }

  window.openMessengerNoteModal = function () {
    ensureNoteModal();
    try {
      const saved = JSON.parse(localStorage.getItem('myMessengerNoteV1') || '{}');
      document.getElementById('messengerNoteTextInput').value = saved.text || '';
      document.getElementById('messengerNoteMusicInput').value = saved.musicUrl || '';
    } catch (e) {}
    document.getElementById('messengerNoteModalOverlay').style.display = 'flex';
  };

  window.saveMyMessengerNote = function () {
    const text = (document.getElementById('messengerNoteTextInput')?.value || '').trim();
    const musicUrl = (document.getElementById('messengerNoteMusicInput')?.value || '').trim();
    if (!text && !musicUrl) {
      alert('Maglagay ng maikling Note o Music link.');
      return;
    }
    const noteData = {
      userId: String(currentUser?._id || ''),
      userName: currentUser?.name || 'User',
      avatar: currentUser?.avatar || '',
      text: text || '🎵 Listening to music',
      musicUrl,
      updatedAt: Date.now()
    };
    localStorage.setItem('myMessengerNoteV1', JSON.stringify(noteData));
    if (typeof socket !== 'undefined' && socket) {
      socket.emit('user-note-updated', noteData);
    }
    renderNotesStrip();
    document.getElementById('messengerNoteModalOverlay').style.display = 'none';
  };

  window.clearMyMessengerNote = function () {
    localStorage.removeItem('myMessengerNoteV1');
    if (typeof socket !== 'undefined' && socket && currentUser) {
      socket.emit('user-note-updated', { userId: String(currentUser._id), cleared: true });
    }
    renderNotesStrip();
    document.getElementById('messengerNoteModalOverlay').style.display = 'none';
  };

  const allUserNotes = {};
  if (typeof socket !== 'undefined' && socket) {
    socket.on('user-note-broadcast', (data) => {
      if (!data || !data.userId) return;
      if (data.cleared) delete allUserNotes[data.userId];
      else allUserNotes[data.userId] = data;
      renderNotesStrip();
    });
  }

  function renderNotesStrip() {
    const row = document.getElementById('storiesRow') || document.querySelector('.stories-row, .stories-bar');
    if (!row || !row.parentElement) return;

    let strip = document.getElementById('messengerNotesStrip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'messengerNotesStrip';
      strip.style.cssText = 'display:flex; align-items:center; gap:8px; padding:6px 12px 2px; overflow-x:auto; scrollbar-width:none;';
      row.parentElement.insertBefore(strip, row);
    }

    let mySaved = null;
    try {
      const raw = JSON.parse(localStorage.getItem('myMessengerNoteV1') || 'null');
      if (raw && (Date.now() - (raw.updatedAt || 0) < 86400000)) mySaved = raw;
    } catch (e) {}

    const myBubbleText = mySaved
      ? `${mySaved.musicUrl ? '🎵 ' : '💭 '}${mySaved.text}`
      : '💭 Leave a note + music...';

    let html = `
      <div onclick="openMessengerNoteModal()" style="cursor:pointer; flex-shrink:0; background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.45); color:var(--text-main); padding:5px 11px; border-radius:16px; font-size:11.5px; font-weight:700; max-width:210px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
        ${myBubbleText.replace(/</g, '&lt;')}
      </div>
    `;

    Object.values(allUserNotes).forEach((n) => {
      if (!n || String(n.userId) === String(currentUser?._id || '')) return;
      const label = `${n.userName}: ${n.musicUrl ? '🎵 ' : '💭 '}${n.text}`.replace(/</g, '&lt;');
      const clickAttr = n.musicUrl ? `onclick="window.open('${n.musicUrl.replace(/'/g, '%27')}', '_blank')"` : '';
      html += `
        <div ${clickAttr} style="cursor:${n.musicUrl ? 'pointer' : 'default'}; flex-shrink:0; background:rgba(168,85,247,0.18); border:1px solid rgba(168,85,247,0.45); color:var(--text-main); padding:5px 11px; border-radius:16px; font-size:11.5px; font-weight:700; max-width:220px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
          ${label}
        </div>
      `;
    });

    strip.innerHTML = html;
  }

  setInterval(() => {
    groupDuplicateStoryCircles();
    guardStorySubmitButtons();
    renderNotesStrip();
  }, 500);
})();
(function () {
  function getDeletedStoryKeys() {
    try { return JSON.parse(localStorage.getItem('deletedStoryUserKeys') || '[]'); }
    catch (e) { return []; }
  }
  function markStoryDeleted(key) {
    try {
      const arr = getDeletedStoryKeys();
      if (!arr.includes(key)) { arr.push(key); localStorage.setItem('deletedStoryUserKeys', JSON.stringify(arr)); }
    } catch (e) {}
  }

  function attachStoryDeleteButtons() {
    const row = document.getElementById('storiesRow') || document.querySelector('.stories-row, .stories-bar');
    if (!row) return;
    const deletedKeys = getDeletedStoryKeys();

    Array.from(row.children).forEach((el) => {
      const txt = (el.textContent || '').trim();
      if (txt === '+My Day' || txt === '+ My Day' || el.classList.contains('add-story-btn') || el.querySelector('.add-story-plus')) {
        return;
      }

      const nameEl = el.querySelector('span, small, p, div:last-child');
      const userName = (nameEl ? nameEl.textContent : txt).replace(/✕/g, '').trim();
      const key = userName.toLowerCase();
      if (!key) return;

      if (deletedKeys.includes(key)) {
        el.style.display = 'none';
        return;
      }

      if (el.dataset.delBtnAdded === '1') return;
      el.dataset.delBtnAdded = '1';
      el.style.position = 'relative';

      const xBtn = document.createElement('button');
      xBtn.type = 'button';
      xBtn.textContent = '✕';
      xBtn.title = 'Delete My Day Story';
      xBtn.style.cssText = 'position:absolute; top:-2px; left:2px; width:18px; height:18px; border-radius:50%; background:#ef4444; color:#fff; border:1.5px solid #0f172a; font-size:10px; font-weight:900; line-height:1; display:flex; align-items:center; justify-content:center; cursor:pointer; z-index:10; padding:0;';
      xBtn.onclick = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        markStoryDeleted(key);
        Array.from(row.children).forEach((c) => {
          if ((c.textContent || '').toLowerCase().includes(key)) c.style.display = 'none';
        });
        try {
          await fetch('/api/stories/delete-by-user', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userName })
          });
        } catch (err) {}
      };
      el.appendChild(xBtn);
    });
  }

  document.addEventListener('click', (e) => {
    const label = (e.target?.textContent || '').toLowerCase();
    if (label.includes('post story') || label.includes('share to story') || label.includes('add to my day')) {
      localStorage.removeItem('deletedStoryUserKeys');
    }
  }, true);

  setInterval(attachStoryDeleteButtons, 500);
})();