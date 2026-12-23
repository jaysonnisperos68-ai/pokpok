// v143: Watch Party Share Screen / Movie & Phone-to-Laptop Live Stream Bridge
(function () {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // Polyfill getDisplayMedia on mobile browsers so "Share Screen / Movie" works on Phone too!
  if (navigator.mediaDevices && !navigator.mediaDevices.getDisplayMedia) {
    navigator.mediaDevices.getDisplayMedia = async function () {
      return new Promise((resolve, reject) => {
        const picker = document.createElement('input');
        picker.type = 'file';
        picker.accept = 'video/*';
        picker.onchange = async () => {
          const file = picker.files && picker.files[0];
          if (!file) return reject(new Error('No movie selected'));
          let vid = document.querySelector('#watchPartyModal video, #watchPartyOverlay video, video');
          if (!vid) {
            vid = document.createElement('video');
            vid.playsInline = true;
            vid.controls = true;
            vid.style.cssText = 'width:100%;max-height:60vh;background:#000;';
          }
          vid.src = URL.createObjectURL(file);
          vid.muted = false;
          await vid.play();
          const stream = vid.captureStream(30);
          resolve(stream);
        };
        picker.click();
      });
    };
  }

  // Upgrade Watch Party toolbar buttons on both Phone & Laptop to show "🎬 Share Screen / Movie" & "💬 Pop out Live Chat"
  function enhanceWatchPartyToolbar() {
    document.querySelectorAll('button').forEach((btn) => {
      const txt = (btn.textContent || '').trim();
      if (txt === 'Share' || txt === 'Share Screen' || txt === 'Share Screen / Movie') {
        if (!btn.dataset.wpMovieUpgraded) {
          btn.dataset.wpMovieUpgraded = '1';
          btn.innerHTML = '🎬 Share Screen / Movie';
          btn.style.whiteSpace = 'nowrap';
          btn.style.fontWeight = '700';
        }
      }
      if (txt === 'Pop out Live Chat' && !btn.dataset.wpPopUpgraded) {
        btn.dataset.wpPopUpgraded = '1';
        btn.innerHTML = '💬 Pop out Live Chat';
        btn.style.whiteSpace = 'nowrap';
      }
    });

    // If on mobile and "Pop out Live Chat" button is missing next to Leave Room, add it so Phone matches Laptop layout
    const leaveBtn = Array.from(document.querySelectorAll('button')).find((b) => /Leave Room/i.test(b.textContent || ''));
    if (leaveBtn && leaveBtn.parentElement && !leaveBtn.parentElement.querySelector('[data-wp-pop-added]')) {
      const hasPop = Array.from(leaveBtn.parentElement.querySelectorAll('button')).some((b) => /Pop out Live Chat/i.test(b.textContent || ''));
      if (!hasPop) {
        const popBtn = document.createElement('button');
        popBtn.type = 'button';
        popBtn.dataset.wpPopAdded = '1';
        popBtn.innerHTML = '💬 Pop out Live Chat';
        popBtn.style.cssText = 'background:#0084ff;color:#fff;border:none;border-radius:10px;padding:7px 11px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;';
        popBtn.onclick = () => {
          const chatInput = document.querySelector('input[placeholder*="live room" i]');
          if (chatInput) {
            chatInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            chatInput.focus();
          }
        };
        leaveBtn.parentElement.insertBefore(popBtn, leaveBtn);
      }
    }
  }

  setInterval(enhanceWatchPartyToolbar, 400);
})();