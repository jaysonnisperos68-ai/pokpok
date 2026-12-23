// v145: Unified Watch Party Header + Phone-to-Laptop Live Movie Broadcast
(function () {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // Polyfill HTMLVideoElement.captureStream for Android Chrome so local .mp4 files stream to Laptop via WebRTC
  if (typeof HTMLVideoElement !== 'undefined' && !HTMLVideoElement.prototype._v145Capture) {
    const origCap = HTMLVideoElement.prototype.captureStream || HTMLVideoElement.prototype.mozCaptureStream;
    HTMLVideoElement.prototype.captureStream = function (fps) {
      if (typeof origCap === 'function') {
        try {
          const s = origCap.call(this, fps || 30);
          if (s && s.getVideoTracks && s.getVideoTracks().length > 0) return s;
        } catch (e) {}
      }
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const draw = () => {
        if (this.videoWidth && this.videoHeight) {
          if (canvas.width !== this.videoWidth) canvas.width = this.videoWidth;
          if (canvas.height !== this.videoHeight) canvas.height = this.videoHeight;
          try { ctx.drawImage(this, 0, 0, canvas.width, canvas.height); } catch (e) {}
        }
        if (!this.ended) requestAnimationFrame(draw);
      };
      requestAnimationFrame(draw);
      const stream = canvas.captureStream(fps || 30);
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC && !this._wpAC) {
          this._wpAC = new AC();
          const src = this._wpAC.createMediaElementSource(this);
          const dst = this._wpAC.createMediaStreamDestination();
          src.connect(dst);
          src.connect(this._wpAC.destination);
          dst.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        }
      } catch (e) {}
      return stream;
    };
    HTMLVideoElement.prototype._v145Capture = true;
  }

  function triggerMobileMoviePick() {
    const fileInputs = Array.from(document.querySelectorAll('input[type="file"]'));
    const existingVidInp = fileInputs.find((inp) => /video/i.test(inp.accept || ''));
    if (existingVidInp) {
      existingVidInp.click();
      return;
    }
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'video/*';
    picker.onchange = async () => {
      const f = picker.files && picker.files[0];
      if (!f) return;
      const vid = document.querySelector('video');
      if (vid) {
        vid.src = URL.createObjectURL(f);
        vid.muted = false;
        vid.playsInline = true;
        try { await vid.play(); } catch (e) {}
      }
    };
    picker.click();
  }

  function unifyWatchParty() {
    // Match any Share button (even with emoji like "🖥️ Share")
    document.querySelectorAll('button').forEach((btn) => {
      const raw = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      if (/Share$/i.test(raw) || /Share Screen/i.test(raw)) {
        if (!btn.dataset.v145Share) {
          btn.dataset.v145Share = '1';
          btn.innerHTML = '🎬 Share Screen / Movie';
          btn.style.cssText += ';white-space:nowrap !important;font-weight:700 !important;background:#10b981 !important;color:#fff !important;border-radius:10px !important;padding:8px 12px !important;font-size:12px !important;';
          if (isMobile) {
            btn.addEventListener('click', (e) => {
              if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
                e.preventDefault();
                e.stopImmediatePropagation();
                triggerMobileMoviePick();
              }
            }, true);
          }
        }
      }
    });

    // Add "💬 Pop out Live Chat" next to "Leave Room" on mobile so Phone matches Laptop
    const leaveBtn = Array.from(document.querySelectorAll('button')).find((b) => /Leave Room/i.test(b.textContent || ''));
    if (leaveBtn && leaveBtn.parentElement && !leaveBtn.parentElement.querySelector('[data-v145-pop]')) {
      const hasPop = Array.from(leaveBtn.parentElement.querySelectorAll('button')).some((b) => /Pop out Live Chat/i.test(b.textContent || ''));
      if (!hasPop) {
        const popBtn = document.createElement('button');
        popBtn.type = 'button';
        popBtn.dataset.v145Pop = '1';
        popBtn.innerHTML = '💬 Pop out Live Chat';
        popBtn.style.cssText = 'background:#0084ff;color:#fff;border:none;border-radius:10px;padding:7px 10px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;';
        popBtn.onclick = () => {
          const inp = document.querySelector('input[placeholder*="live room" i]');
          if (inp) { inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); inp.focus(); }
        };
        leaveBtn.parentElement.insertBefore(popBtn, leaveBtn);
      }
    }
  }

  setInterval(unifyWatchParty, 300);
})();