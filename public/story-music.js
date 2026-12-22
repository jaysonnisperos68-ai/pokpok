(function () {
  let activeStoryAudioCtx = null;
  let activeStoryAudioTimer = null;
  let activeStoryHtmlAudio = null;
  let storyMuted = false;

  const PRESET_TRACKS = {
    '': { label: '🔇 No Music', notes: [] },
    'preset:piano': { label: '🎹 Romantic Piano', tempo: 380, wave: 'sine', notes: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 698.46, 880, 783.99] },
    'preset:lofi': { label: '🎧 Chill Lo-Fi Beat', tempo: 440, wave: 'triangle', notes: [329.63, 392.00, 493.88, 587.33, 493.88, 392.00, 293.66, 349.23, 440.00, 523.25] },
    'preset:acoustic': { label: '🎸 Acoustic Sunset', tempo: 340, wave: 'triangle', notes: [392.00, 493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 440.00] },
    'preset:dreamy': { label: '✨ Dreamy Midnight', tempo: 480, wave: 'sine', notes: [440.00, 554.37, 659.25, 880.00, 830.61, 659.25, 554.37, 493.88] },
    'preset:pop': { label: '🔥 Upbeat Vibe', tempo: 260, wave: 'sine', notes: [523.25, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.50, 783.99] }
  };

  window.stopStoryMusic = function () {
    clearInterval(activeStoryAudioTimer);
    activeStoryAudioTimer = null;
    if (activeStoryAudioCtx) {
      try { activeStoryAudioCtx.close(); } catch (e) {}
      activeStoryAudioCtx = null;
    }
    if (activeStoryHtmlAudio) {
      try { activeStoryHtmlAudio.pause(); activeStoryHtmlAudio.src = ''; } catch (e) {}
      activeStoryHtmlAudio = null;
    }
  };

  window.playStoryMusic = function (musicData) {
    stopStoryMusic();
    if (!musicData || storyMuted) return;
    if (musicData.startsWith('data:audio') || musicData.startsWith('http')) {
      activeStoryHtmlAudio = new Audio(musicData);
      activeStoryHtmlAudio.loop = true;
      activeStoryHtmlAudio.volume = 0.85;
      activeStoryHtmlAudio.play().catch(() => {});
      return;
    }
    const preset = PRESET_TRACKS[musicData];
    if (!preset || !preset.notes.length) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      activeStoryAudioCtx = ctx;
      let step = 0;
      const playStep = () => {
        if (!activeStoryAudioCtx || storyMuted) return;
        const freq = preset.notes[step % preset.notes.length];
        step++;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = preset.wave || 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.16, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (preset.tempo / 1000) * 0.92);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + (preset.tempo / 1000) * 0.95);
      };
      playStep();
      activeStoryAudioTimer = setInterval(playStep, preset.tempo);
    } catch (e) {}
  };

  function upgradeCreateStoryModal() {
    const ov = document.getElementById('createStoryOverlay');
    if (!ov || ov.dataset.musicUpgraded === '1') return;
    ov.dataset.musicUpgraded = '1';
    window._selectedStoryGradient = 'linear-gradient(135deg, #0084ff, #8e24aa)';
    window._customStoryAudioData = '';

    ov.innerHTML = `
      <div class="login-card" style="max-width:410px; width:94%; border-radius:22px; padding:18px; display:flex; flex-direction:column; gap:12px;" onclick="event.stopPropagation()">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <h3 style="font-size:17px; font-weight:800; margin:0;">✨ Create Story (My Day)</h3>
          <button type="button" class="dots-btn" onclick="stopStoryMusic(); document.getElementById('createStoryOverlay').style.display='none'">✕</button>
        </div>

        <div id="storyLivePreviewCard" style="height:190px; border-radius:18px; background:linear-gradient(135deg, #0084ff, #8e24aa); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:14px; text-align:center; color:#fff; position:relative; overflow:hidden; box-shadow:0 8px 24px rgba(0,0,0,0.28);">
          <img id="storyPreviewImgTag" style="display:none; max-width:100%; max-height:130px; border-radius:12px; object-fit:contain; margin-bottom:6px;">
          <div id="storyPreviewCaptionTag" style="font-size:15px; font-weight:800; text-shadow:0 2px 8px rgba(0,0,0,0.45);">Ano ang kwento mo ngayon?</div>
          <div id="storyPreviewMusicBadge" style="display:none; position:absolute; bottom:10px; left:12px; right:12px; background:rgba(0,0,0,0.55); backdrop-filter:blur(6px); padding:5px 10px; border-radius:99px; font-size:11.5px; font-weight:700;">🎵 No Music</div>
        </div>

        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
          <span style="font-size:11.5px; font-weight:700; opacity:0.8;">Theme:</span>
          <div style="display:flex; gap:7px;">
            ${[
              'linear-gradient(135deg, #0084ff, #8e24aa)',
              'linear-gradient(135deg, #ff512f, #dd2476)',
              'linear-gradient(135deg, #11998e, #38ef7d)',
              'linear-gradient(135deg, #f7971e, #ffd200)',
              'linear-gradient(135deg, #1e293b, #0f172a)'
            ].map((g) => `<button type="button" onclick="window._selectedStoryGradient='${g}'; document.getElementById('storyLivePreviewCard').style.background='${g}';" style="width:24px; height:24px; border-radius:50%; border:2px solid #fff; background:${g}; cursor:pointer;"></button>`).join('')}
          </div>
        </div>

        <input type="text" id="storyCaptionInput" oninput="document.getElementById('storyPreviewCaptionTag').textContent = this.value.trim() || 'Ano ang kwento mo ngayon?';" placeholder="Aa  Maglagay ng caption sa My Day..." style="border-radius:12px; padding:11px 12px;">

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <label style="display:flex; align-items:center; justify-content:center; gap:6px; background:rgba(0,132,255,0.14); color:#38bdf8; border:1px solid rgba(56,189,248,0.35); padding:10px; border-radius:12px; font-size:12.5px; font-weight:800; cursor:pointer;">
            <span>🖼️ Photo</span>
            <input type="file" id="storyPhotoFileInput" accept="image/*" style="display:none;" onchange="const f=this.files[0]; if(f){ const u=URL.createObjectURL(f); const im=document.getElementById('storyPreviewImgTag'); im.src=u; im.style.display='block'; }">
          </label>
          <label style="display:flex; align-items:center; justify-content:center; gap:6px; background:rgba(236,72,153,0.14); color:#f472b6; border:1px solid rgba(244,114,182,0.35); padding:10px; border-radius:12px; font-size:12.5px; font-weight:800; cursor:pointer;">
            <span>🎵 Upload MP3</span>
            <input type="file" id="storyCustomAudioInput" accept="audio/*" style="display:none;" onchange="handleStoryAudioUpload(this)">
          </label>
        </div>

        <div style="display:flex; gap:6px; align-items:center;">
          <select id="storyMusicPresetSelect" onchange="handleStoryPresetChange(this)" style="flex:1; padding:10px; border-radius:12px; background:var(--bg-input, #1f2937); color:var(--text-main, #fff); border:1px solid rgba(148,163,184,0.3); font-size:12.5px; font-weight:700;">
            <option value="">🔇 Walang Kanta (Silent)</option>
            <option value="preset:piano">🎹 Romantic Piano</option>
            <option value="preset:lofi">🎧 Chill Lo-Fi Beat</option>
            <option value="preset:acoustic">🎸 Acoustic Sunset</option>
            <option value="preset:dreamy">✨ Dreamy Midnight</option>
            <option value="preset:pop">🔥 Upbeat Vibe</option>
          </select>
          <button type="button" onclick="previewSelectedStoryMusic()" style="background:rgba(16,185,129,0.2); color:#34d399; border:1px solid rgba(52,211,153,0.4); padding:10px 12px; border-radius:12px; font-size:12px; font-weight:800; cursor:pointer;">▶️ Test</button>
        </div>

        <button type="button" onclick="submitNewStory()" style="background:linear-gradient(135deg,#0084ff,#0066cc); color:#fff; border:none; padding:12px; border-radius:14px; font-size:14px; font-weight:800; cursor:pointer; width:100%; box-shadow:0 6px 18px rgba(0,132,255,0.35);">🚀 Share to Story (24h)</button>
      </div>
    `;
  }

  window.handleStoryPresetChange = function (sel) {
    window._customStoryAudioData = '';
    const badge = document.getElementById('storyPreviewMusicBadge');
    if (badge) {
      if (sel.value) {
        badge.style.display = 'block';
        badge.textContent = '🎵 ' + sel.options[sel.selectedIndex].text;
      } else {
        badge.style.display = 'none';
      }
    }
    playStoryMusic(sel.value);
  };

  window.handleStoryAudioUpload = function (inp) {
    const file = inp.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      alert('Pumili ng audio clip na mas maliit sa 3.5MB para mabilis mag-play sa My Day.');
      inp.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      window._customStoryAudioData = ev.target.result;
      window._customStoryAudioName = file.name.replace(/\.[^/.]+$/, '');
      const sel = document.getElementById('storyMusicPresetSelect');
      if (sel) sel.value = '';
      const badge = document.getElementById('storyPreviewMusicBadge');
      if (badge) {
        badge.style.display = 'block';
        badge.textContent = '🎵 ' + window._customStoryAudioName;
      }
      playStoryMusic(window._customStoryAudioData);
    };
    reader.readAsDataURL(file);
  };

  window.previewSelectedStoryMusic = function () {
    const data = window._customStoryAudioData || document.getElementById('storyMusicPresetSelect')?.value || '';
    if (!data) { alert('Pumili muna ng kanta o mag-upload ng MP3.'); return; }
    playStoryMusic(data);
  };

  window.submitNewStory = async function () {
    stopStoryMusic();
    const text = (document.getElementById('storyCaptionInput')?.value || '').trim();
    const file = document.getElementById('storyPhotoFileInput')?.files?.[0];
    const presetVal = document.getElementById('storyMusicPresetSelect')?.value || '';
    const musicData = window._customStoryAudioData || presetVal;
    const musicTitle = window._customStoryAudioData
      ? ('🎵 ' + (window._customStoryAudioName || 'Custom Sound'))
      : (presetVal ? (PRESET_TRACKS[presetVal]?.label || '') : '');

    if (!text && !file) {
      alert('Maglagay ng caption o pumili ng photo para sa My Day.');
      return;
    }

    const postStoryPayload = async (imageDataUrl) => {
      await fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: String(currentUser._id),
          userName: currentUser.name,
          userAvatar: currentUser.avatar || '',
          userColor: currentUser.color || '#0084ff',
          text,
          image: imageDataUrl || '',
          bgGradient: window._selectedStoryGradient || 'linear-gradient(135deg, #0084ff, #8e24aa)',
          musicTitle,
          musicData
        })
      });
      window._customStoryAudioData = '';
      document.getElementById('createStoryOverlay').style.display = 'none';
      if (typeof loadStoriesStrip === 'function') loadStoriesStrip();
    };

    if (!file) { await postStoryPayload(''); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const max = 900;
        let w = img.width, h = img.height;
        if (w > max || h > max) {
          if (w > h) { h = Math.round((h * max) / w); w = max; }
          else { w = Math.round((w * max) / h); h = max; }
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        await postStoryPayload(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const origOpenViewer = window.openStoryViewer;
  window.openStoryViewer = async function (st) {
    if (typeof origOpenViewer === 'function') await origOpenViewer(st);
    const box = document.getElementById('storyViewerContent');
    if (box && st && st.musicTitle) {
      const oldBadge = document.getElementById('activeStoryMusicPill');
      if (oldBadge) oldBadge.remove();
      const pill = document.createElement('div');
      pill.id = 'activeStoryMusicPill';
      pill.style.cssText = 'margin-top:10px; display:inline-flex; align-items:center; gap:8px; background:rgba(0,0,0,0.6); border:1px solid rgba(255,255,255,0.25); padding:6px 12px; border-radius:99px; font-size:12px; font-weight:700; color:#fff;';
      pill.innerHTML = `<span>${st.musicTitle}</span><button type="button" onclick="event.stopPropagation(); stopStoryMusic();" style="background:none; border:none; color:#fca5a5; font-weight:800; cursor:pointer;">🔇</button>`;
      box.appendChild(pill);
    }
    if (st && st.musicData) playStoryMusic(st.musicData);
  };

  const viewOv = document.getElementById('viewStoryOverlay');
  if (viewOv) {
    viewOv.addEventListener('click', (e) => {
      if (e.target === viewOv || e.target.closest('.dots-btn')) stopStoryMusic();
    });
  }

  setInterval(upgradeCreateStoryModal, 400);
})();
(function injectLuxury3dStoryCss() {
  if (document.getElementById('luxury3dStoryReactCss')) return;
  const st = document.createElement('style');
  st.id = 'luxury3dStoryReactCss';
  st.textContent = `
    @keyframes luxury3dEmojiFloat {
      0% {
        opacity: 0;
        transform: translate3d(0, 20px, -120px) scale(0.35) rotateY(-35deg) rotateX(20deg);
        filter: drop-shadow(0 0 8px rgba(251, 191, 36, 0.85)) brightness(1.15);
      }
      18% {
        opacity: 1;
        transform: translate3d(var(--tx1), -45px, 60px) scale(1.28) rotateY(18deg) rotateX(-10deg);
        filter: drop-shadow(0 12px 20px rgba(245, 158, 11, 0.75)) drop-shadow(0 0 14px rgba(255, 255, 255, 0.6)) brightness(1.2);
      }
      65% {
        opacity: 1;
        transform: translate3d(var(--tx2), -180px, 110px) scale(1.12) rotateY(-14deg) rotateZ(var(--rz));
        filter: drop-shadow(0 18px 26px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 12px rgba(251, 191, 36, 0.55));
      }
      100% {
        opacity: 0;
        transform: translate3d(var(--tx3), -310px, 30px) scale(0.85) rotateY(25deg) rotateZ(var(--rz));
        filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.3));
      }
    }
    @keyframes luxuryGoldRipple {
      0% { transform: translate(-50%, -50%) scale(0.2); opacity: 0.95; }
      100% { transform: translate(-50%, -50%) scale(2.8); opacity: 0; }
    }
    .luxury-3d-stage {
      position: fixed;
      inset: 0;
      perspective: 950px;
      transform-style: preserve-3d;
      pointer-events: none;
      z-index: 99999;
      overflow: hidden;
    }
    .luxury-3d-emoji {
      position: absolute;
      bottom: 16%;
      user-select: none;
      will-change: transform, opacity, filter;
      animation: luxury3dEmojiFloat var(--dur) cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .luxury-gold-ring {
      position: fixed;
      bottom: 16%;
      width: 58px;
      height: 58px;
      border-radius: 50%;
      border: 2.5px solid rgba(251, 191, 36, 0.9);
      box-shadow: 0 0 22px rgba(245, 158, 11, 0.85), inset 0 0 14px rgba(255, 255, 255, 0.6);
      pointer-events: none;
      z-index: 99998;
      animation: luxuryGoldRipple 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
  `;
  document.head.appendChild(st);
})();

window.show3DLuxuryStoryEmoji = function (emoji) {
  let stage = document.getElementById('luxury3dEmojiStage');
  if (!stage) {
    stage = document.createElement('div');
    stage.id = 'luxury3dEmojiStage';
    stage.className = 'luxury-3d-stage';
    document.body.appendChild(stage);
  }
  const baseLeft = 58 + (Math.random() * 18 - 9);
  const ring = document.createElement('div');
  ring.className = 'luxury-gold-ring';
  ring.style.left = baseLeft + '%';
  document.body.appendChild(ring);
  setTimeout(() => ring.remove(), 800);

  const sparkles = ['✨', '💫'];
  for (let i = 0; i < 9; i++) {
    const el = document.createElement('div');
    el.className = 'luxury-3d-emoji';
    el.textContent = i >= 7 ? sparkles[i % 2] : emoji;
    const spread = (Math.random() - 0.5) * 140;
    el.style.left = (baseLeft + (Math.random() - 0.5) * 26) + '%';
    el.style.fontSize = (i >= 7 ? 20 : (32 + Math.random() * 18)) + 'px';
    el.style.animationDelay = (i * 0.045) + 's';
    el.style.setProperty('--dur', (1.25 + Math.random() * 0.45) + 's');
    el.style.setProperty('--tx1', (spread * 0.45) + 'px');
    el.style.setProperty('--tx2', (spread * 0.95) + 'px');
    el.style.setProperty('--tx3', (spread * 1.3) + 'px');
    el.style.setProperty('--rz', ((Math.random() - 0.5) * 44) + 'deg');
    stage.appendChild(el);
    setTimeout(() => el.remove(), 1850);
  }
};
(function(){const _oa=window.alert;window.alert=function(m){if(typeof m==='string'&&m.includes('reaction to')&&m.includes('story!'))return;return _oa.apply(this,arguments);};})();

// v97: 0ms Instant 3D Luxury Emoji Burst on Tap + Auto-Stop Music on Screen Off / Hidden Story
(function () {
  document.addEventListener('pointerdown', (e) => {
    const reactBtn = e.target.closest('#viewStoryOverlay button[onclick*="reactToActiveStory"]');
    if (reactBtn) {
      const em = (reactBtn.textContent || '').trim();
      if (em && typeof window.show3DLuxuryStoryEmoji === 'function') {
        window.show3DLuxuryStoryEmoji(em);
      }
    }
  }, true);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && typeof window.stopStoryMusic === 'function') {
      window.stopStoryMusic();
    }
  });
  window.addEventListener('pagehide', () => {
    if (typeof window.stopStoryMusic === 'function') window.stopStoryMusic();
  });
  window.addEventListener('blur', () => {
    if (typeof window.stopStoryMusic === 'function') window.stopStoryMusic();
  });

  setInterval(() => {
    const vOv = document.getElementById('viewStoryOverlay');
    const cOv = document.getElementById('createStoryOverlay');
    const vOpen = vOv && vOv.style.display !== 'none' && getComputedStyle(vOv).display !== 'none';
    const cOpen = cOv && cOv.style.display !== 'none' && getComputedStyle(cOv).display !== 'none';
    if (!vOpen && !cOpen && typeof window.stopStoryMusic === 'function') {
      window.stopStoryMusic();
    }
  }, 250);
})();

// v98: Continuous playback while viewing + clean stop on close + fresh restart on re-open + 1 reaction per user
(function () {
  const _origPlay = window.playStoryMusic;
  window.playStoryMusic = function (musicData) {
    if (typeof window.stopStoryMusic === 'function') window.stopStoryMusic();
    if (typeof _origPlay === 'function') _origPlay(musicData);
  };

  // Prevent accidental stop when clicking inside the open story viewer (e.g. tapping emojis)
  document.addEventListener('click', (e) => {
    const vOv = document.getElementById('viewStoryOverlay');
    if (vOv && e.target === vOv && typeof window.stopStoryMusic === 'function') {
      window.stopStoryMusic();
    }
  }, true);
})();

// v99: 0ms Instant Audio on Story Open + Real-Time Incoming 3D Emoji Burst from Other Users
(function () {
  const _prevOpen = window.openStoryViewer;
  window.openStoryViewer = async function (st) {
    if (st && st.musicData && typeof window.playStoryMusic === 'function') {
      window.playStoryMusic(st.musicData);
    }
    if (typeof _prevOpen === 'function') {
      // Avoid double-restarting music inside _prevOpen
      const savedPlay = window.playStoryMusic;
      window.playStoryMusic = function () {};
      try { await _prevOpen(st); } finally { window.playStoryMusic = savedPlay; }
    }
  };

  if (typeof socket !== 'undefined' && socket) {
    socket.off('story-reacted');
    socket.on('story-reacted', (payload) => {
      if (!payload || typeof currentUser === 'undefined' || !currentUser) return;
      if (String(payload.userId) === String(currentUser._id)) return;
      const vOv = document.getElementById('viewStoryOverlay');
      const isViewingThisStory = vOv && vOv.style.display !== 'none' &&
        typeof activeViewedStory !== 'undefined' && activeViewedStory &&
        String(activeViewedStory._id) === String(payload.storyId);
      if (isViewingThisStory || String(payload.ownerId) === String(currentUser._id)) {
        if (typeof window.show3DLuxuryStoryEmoji === 'function') {
          window.show3DLuxuryStoryEmoji(payload.emoji || '❤️');
        }
      }
      if (isViewingThisStory) {
        const namesEl = document.getElementById('storyViewersNames');
        if (namesEl && Array.isArray(payload.reactions)) {
          const reactsTxt = payload.reactions.map((r) => `${r.userName} ${r.emoji}`).join(', ');
          const baseSeen = namesEl.textContent.split('•')[0].trim();
          namesEl.textContent = reactsTxt ? `${baseSeen ? baseSeen + ' • ' : ''}${reactsTxt}` : baseSeen;
        }
      }
    });
  }
})();

// v100: 0ms Optimistic Reaction List Update for Both Sender & Post Owner
(function () {
  function renderStoryViewersAndReacts(storyObj) {
    if (!storyObj) return;
    const namesEl = document.getElementById('storyViewersNames');
    const countEl = document.getElementById('storyViewersCount');
    const viewers = Array.isArray(storyObj.viewers) ? storyObj.viewers : [];
    const reactions = Array.isArray(storyObj.reactions) ? storyObj.reactions : [];
    if (countEl) {
      countEl.textContent = `👁️ ${viewers.length} view${viewers.length === 1 ? '' : 's'}`;
    }
    if (namesEl) {
      const seenStr = viewers.length ? 'Seen by: ' + viewers.map((v) => v.userName).join(', ') : '';
      const reactStr = reactions.length ? 'Reactions: ' + reactions.map((r) => `${r.userName} ${r.emoji}`).join(', ') : '';
      namesEl.textContent = [seenStr, reactStr].filter(Boolean).join(' • ');
    }
  }

  // 1. 0ms instant update on sender's screen when tapping an emoji
  document.addEventListener('pointerdown', (e) => {
    const reactBtn = e.target.closest('#viewStoryOverlay button[onclick*="reactToActiveStory"]');
    if (!reactBtn || typeof activeViewedStory === 'undefined' || !activeViewedStory || typeof currentUser === 'undefined' || !currentUser) return;
    const em = (reactBtn.textContent || '').trim();
    if (!em) return;
    const myId = String(currentUser._id);
    activeViewedStory.reactions = (activeViewedStory.reactions || []).filter((r) => String(r.userId) !== myId);
    activeViewedStory.reactions.push({ userId: myId, userName: currentUser.name || 'You', emoji: em });
    renderStoryViewersAndReacts(activeViewedStory);
  }, true);

  // 2. Real-time update on owner & all viewers' screens when 'story-reacted' arrives
  if (typeof socket !== 'undefined' && socket) {
    socket.on('story-reacted', (payload) => {
      if (!payload || typeof activeViewedStory === 'undefined' || !activeViewedStory) return;
      if (String(activeViewedStory._id) === String(payload.storyId) && Array.isArray(payload.reactions)) {
        activeViewedStory.reactions = payload.reactions;
        renderStoryViewersAndReacts(activeViewedStory);
      }
    });
  }
})();

// v103: Single persistent AudioContext + clean HTMLAudio reset so unlimited in/out/in/out always plays
(function () {
  const TRACKS = {
    'preset:piano': { tempo: 380, wave: 'sine', notes: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 698.46, 880, 783.99] },
    'preset:lofi': { tempo: 440, wave: 'triangle', notes: [329.63, 392.00, 493.88, 587.33, 493.88, 392.00, 293.66, 349.23, 440.00, 523.25] },
    'preset:acoustic': { tempo: 340, wave: 'triangle', notes: [392.00, 493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 440.00] },
    'preset:dreamy': { tempo: 480, wave: 'sine', notes: [440.00, 554.37, 659.25, 880.00, 830.61, 659.25, 554.37, 493.88] },
    'preset:pop': { tempo: 260, wave: 'sine', notes: [523.25, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.50, 783.99] }
  };

  let loopTimer = null;
  let htmlAudio = null;

  function getSharedAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!window._sharedStoryAudioCtx || window._sharedStoryAudioCtx.state === 'closed') {
      window._sharedStoryAudioCtx = new Ctx();
    }
    if (window._sharedStoryAudioCtx.state === 'suspended') {
      window._sharedStoryAudioCtx.resume().catch(() => {});
    }
    return window._sharedStoryAudioCtx;
  }

  window.stopStoryMusic = function () {
    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
    if (htmlAudio) {
      try {
        htmlAudio.pause();
        htmlAudio.currentTime = 0;
      } catch (e) {}
      htmlAudio = null;
    }
  };

  window.playStoryMusic = function (musicData) {
    window.stopStoryMusic();
    if (!musicData) return;

    if (musicData.startsWith('data:audio') || musicData.startsWith('http')) {
      htmlAudio = new Audio(musicData);
      htmlAudio.loop = true;
      htmlAudio.volume = 0.85;
      htmlAudio.currentTime = 0;
      htmlAudio.play().catch(() => {});
      return;
    }

    const preset = TRACKS[musicData];
    if (!preset || !preset.notes.length) return;
    const ctx = getSharedAudioCtx();
    if (!ctx) return;

    let step = 0;
    const playNote = () => {
      if (!loopTimer) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const freq = preset.notes[step % preset.notes.length];
      step++;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = preset.wave || 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (preset.tempo / 1000) * 0.92);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + (preset.tempo / 1000) * 0.95);
      } catch (e) {}
    };

    loopTimer = setInterval(playNote, preset.tempo);
    playNote();
  };
})();

// v104: Zero-Delay Story Open + Persistent Audio Engine for Unlimited In/Out/In/Out
(function () {
  const TRACKS = {
    'preset:piano': { tempo: 380, wave: 'sine', notes: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 698.46, 880, 783.99] },
    'preset:lofi': { tempo: 440, wave: 'triangle', notes: [329.63, 392.00, 493.88, 587.33, 493.88, 392.00, 293.66, 349.23, 440.00, 523.25] },
    'preset:acoustic': { tempo: 340, wave: 'triangle', notes: [392.00, 493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 440.00] },
    'preset:dreamy': { tempo: 480, wave: 'sine', notes: [440.00, 554.37, 659.25, 880.00, 830.61, 659.25, 554.37, 493.88] },
    'preset:pop': { tempo: 260, wave: 'sine', notes: [523.25, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.50, 783.99] }
  };

  let timerId = null;
  const reusableAudio = new Audio();
  reusableAudio.loop = true;
  reusableAudio.volume = 0.85;

  function ensureAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!window._pokpokMasterAudioCtx || window._pokpokMasterAudioCtx.state === 'closed') {
      window._pokpokMasterAudioCtx = new Ctx();
    }
    if (window._pokpokMasterAudioCtx.state === 'suspended') {
      window._pokpokMasterAudioCtx.resume().catch(() => {});
    }
    return window._pokpokMasterAudioCtx;
  }

  window.stopStoryMusic = function () {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    try {
      reusableAudio.pause();
      reusableAudio.currentTime = 0;
    } catch (e) {}
  };

  window.playStoryMusic = function (musicData) {
    window.stopStoryMusic();
    if (!musicData) return;

    if (musicData.startsWith('data:audio') || musicData.startsWith('http')) {
      try {
        if (reusableAudio.src !== musicData) reusableAudio.src = musicData;
        reusableAudio.currentTime = 0;
        reusableAudio.play().catch(() => {});
      } catch (e) {}
      return;
    }

    const preset = TRACKS[musicData];
    if (!preset || !preset.notes.length) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;

    let step = 0;
    const tick = () => {
      if (timerId === null) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const freq = preset.notes[step % preset.notes.length];
      step++;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = preset.wave || 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (preset.tempo / 1000) * 0.92);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + (preset.tempo / 1000) * 0.95);
      } catch (e) {}
    };

    timerId = setInterval(tick, preset.tempo);
    tick();
  };

  // Direct zero-delay openStoryViewer replacement (no stacked closures)
  window.openStoryViewer = function (st) {
    if (!st) return;
    window.activeViewedStory = st;
    if (typeof activeViewedStory !== 'undefined') activeViewedStory = st;

    // 1. 0ms Instant Audio Start
    window.stopStoryMusic();
    if (st.musicData) window.playStoryMusic(st.musicData);

    // 2. 0ms Instant UI Render
    const authorEl = document.getElementById('storyViewerAuthor');
    if (authorEl) authorEl.textContent = `📸 ${st.userName || 'User'}'s Story`;
    const box = document.getElementById('storyViewerContent');
    if (box) {
      box.style.background = st.bgGradient || 'linear-gradient(135deg, #1e293b, #0f172a)';
      box.innerHTML =
        (st.image ? `<img src="${st.image}" style="max-width:100%; max-height:260px; border-radius:12px; margin-bottom:8px;">` : '') +
        (st.text ? `<div style="font-size:17px; font-weight:700;">${String(st.text).replace(/</g, '&lt;')}</div>` : '') +
        (st.musicTitle ? `<div id="activeStoryMusicPill" style="margin-top:10px; display:inline-flex; align-items:center; gap:8px; background:rgba(0,0,0,0.6); border:1px solid rgba(255,255,255,0.25); padding:6px 12px; border-radius:99px; font-size:12px; font-weight:700; color:#fff;"><span>${st.musicTitle}</span><button type="button" onclick="event.stopPropagation(); stopStoryMusic();" style="background:none; border:none; color:#fca5a5; font-weight:800; cursor:pointer;">🔇</button></div>` : '');
    }

    const viewers = Array.isArray(st.viewers) ? st.viewers : [];
    const reactions = Array.isArray(st.reactions) ? st.reactions : [];
    const countEl = document.getElementById('storyViewersCount');
    const namesEl = document.getElementById('storyViewersNames');
    if (countEl) countEl.textContent = `👁️ ${viewers.length} view${viewers.length === 1 ? '' : 's'}`;
    if (namesEl) {
      const seenStr = viewers.length ? 'Seen by: ' + viewers.map((v) => v.userName).join(', ') : '';
      const reactStr = reactions.length ? 'Reactions: ' + reactions.map((r) => `${r.userName} ${r.emoji}`).join(', ') : '';
      namesEl.textContent = [seenStr, reactStr].filter(Boolean).join(' • ');
    }

    const vOv = document.getElementById('viewStoryOverlay');
    if (vOv) vOv.style.display = 'flex';

    // 3. Non-blocking background sync for view count & latest reactions
    if (typeof currentUser !== 'undefined' && currentUser && st._id) {
      fetch(`/api/stories/${st._id}/view`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: String(currentUser._id), userName: currentUser.name })
      }).then((r) => r.json()).then((updated) => {
        if (!updated || !updated.viewers) return;
        st.viewers = updated.viewers;
        st.reactions = updated.reactions || st.reactions || [];
        if (countEl) countEl.textContent = `👁️ ${st.viewers.length} view${st.viewers.length === 1 ? '' : 's'}`;
        if (namesEl) {
          const s2 = st.viewers.length ? 'Seen by: ' + st.viewers.map((v) => v.userName).join(', ') : '';
          const r2 = st.reactions.length ? 'Reactions: ' + st.reactions.map((r) => `${r.userName} ${r.emoji}`).join(', ') : '';
          namesEl.textContent = [s2, r2].filter(Boolean).join(' • ');
        }
      }).catch(() => {});
    }
  };
})();