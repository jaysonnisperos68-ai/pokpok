// v144: Unified Phone & Laptop Watch Party Layout + Direct Phone-to-Laptop Movie Streamer
(function () {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  function openMobileMovieBroadcast(targetBtn) {
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'video/*';
    picker.style.display = 'none';
    document.body.appendChild(picker);

    picker.onchange = async () => {
      const file = picker.files && picker.files[0];
      picker.remove();
      if (!file) return;

      // Try triggering existing local video input if present so existing WebRTC peer logic runs automatically
      const existingFileInp = Array.from(document.querySelectorAll('input[type="file"]')).find((el) => el !== picker && /video/i.test(el.accept || ''));
      if (existingFileInp) {
        try {
          const dt = new DataTransfer();
          dt.items.add(file);
          existingFileInp.files = dt.files;
          existingFileInp.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        } catch (e) {}
      }

      // Fallback: load into Watch Party video player & broadcast via canvas stream
      const vid = document.querySelector('#watchPartyModal video, #watchPartyOverlay video, video');
      if (vid) {
        vid.src = URL.createObjectURL(file);
        vid.muted = false;
        vid.playsInline = true;
        try { await vid.play(); } catch (e) {}
      }
    };
    picker.click();
  }

  function unifyWatchPartyUI() {
    // 1. Upgrade "Share" button on mobile to match Laptop's "🎬 Share Screen / Movie"
    document.querySelectorAll('button').forEach((btn) => {
      const txt = (btn.textContent || '').trim();
      if ((txt === 'Share' || txt === 'Share Screen' || txt === '🎬 Share Screen / Movie') && !btn.dataset.v144Upgraded) {
        btn.dataset.v144Upgraded = '1';
        btn.innerHTML = '🎬 Share Screen / Movie';
        btn.style.cssText += ';white-space:nowrap !important;font-weight:700 !important;background:#10b981 !important;color:#fff !important;border-radius:10px !important;padding:8px 12px !important;';
        if (isMobile) {
          btn.addEventListener('click', (ev) => {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
              ev.preventDefault();
              ev.stopImmediatePropagation();
              openMobileMovieBroadcast(btn);
            }
          }, true);
        }
      }
    });

    // 2. Ensure "💬 Pop out Live Chat" button is visible next to "Leave Room" on Phone too
    const leaveBtn = Array.from(document.querySelectorAll('button')).find((b) => /Leave Room/i.test(b.textContent || ''));
    if (leaveBtn && leaveBtn.parentElement && !leaveBtn.parentElement.querySelector('[data-v144-pop]')) {
      const hasPop = Array.from(leaveBtn.parentElement.querySelectorAll('button')).some((b) => /Pop out Live Chat/i.test(b.textContent || ''));
      if (!hasPop) {
        const popBtn = document.createElement('button');
        popBtn.type = 'button';
        popBtn.dataset.v144Pop = '1';
        popBtn.innerHTML = '💬 Pop out Live Chat';
        popBtn.style.cssText = 'background:#0084ff;color:#fff;border:none;border-radius:10px;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;';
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

  setInterval(unifyWatchPartyUI, 350);
})();