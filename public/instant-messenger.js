(function () {
  // 1. Remove old skeleton loader from smooth-ui.js so chat switches in 0ms like real Messenger
  const smoothPath = 'public/smooth-ui.js';
  // True Per-Room Instant Memory Cache + Race-Condition Blocker
  const roomMemoryStore = new Map();
  let currentTargetPartnerId = '';

  function getActivePartnerId() {
    return (typeof activeChat !== 'undefined' && activeChat && activeChat.id) ? String(activeChat.id) : '';
  }

  function getMsgBox() {
    return document.getElementById('messagesContainer') || document.querySelector('.messages-container');
  }

  // Save current room's clean DOM snapshot before leaving it
  function saveCurrentRoomSnapshot(partnerId) {
    if (!partnerId) return;
    const box = getMsgBox();
    if (!box) return;
    // Only save if header matches partnerId so corrupted views are never cached
    const hdrName = (document.getElementById('chatHeaderName')?.textContent || '').trim().toLowerCase();
    const activeName = (typeof activeChat !== 'undefined' && activeChat?.name) ? activeChat.name.trim().toLowerCase() : '';
    if (hdrName && activeName && hdrName === activeName && box.children.length > 0) {
      roomMemoryStore.set(partnerId, box.innerHTML);
    }
  }

  // Intercept every /api/messages fetch to block late responses from previous chats!
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const url = String(args[0] || '');
    const isMsgApi = url.includes('/api/messages');
    const reqPartnerAtStart = getActivePartnerId();

    const response = await origFetch.apply(this, args);

    if (isMsgApi && reqPartnerAtStart) {
      const reqPartnerNow = getActivePartnerId();
      // If user already switched to another chat while this request was in flight, DROP IT!
      if (reqPartnerNow && reqPartnerNow !== reqPartnerAtStart) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }
    return response;
  };

  // Instant 0ms room switch watcher (No loading screen, instant cached convo)
  setInterval(() => {
    const partnerId = getActivePartnerId();
    const box = getMsgBox();
    if (!box || !partnerId) return;

    if (partnerId !== currentTargetPartnerId) {
      if (currentTargetPartnerId) {
        saveCurrentRoomSnapshot(currentTargetPartnerId);
      }
      currentTargetPartnerId = partnerId;

      if (roomMemoryStore.has(partnerId)) {
        box.innerHTML = roomMemoryStore.get(partnerId);
        box.scrollTop = box.scrollHeight;
      } else {
        box.innerHTML = '';
      }
    } else {
      // Continuously keep snapshot fresh while viewing the active room
      saveCurrentRoomSnapshot(partnerId);
    }
  }, 40);
})();