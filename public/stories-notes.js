(function () {
  function findStoriesContainer() {
    // Find the "+ My Day" element directly and get its parent bar
    const candidates = Array.from(document.querySelectorAll('div, button, span'));
    for (const el of candidates) {
      if (el.children.length <= 3 && (el.textContent || '').trim().replace(/\s+/g, ' ') === '+ My Day') {
        if (el.parentElement && el.parentElement.children.length >= 2) {
          return el.parentElement;
        }
      }
    }
    return document.getElementById('storiesList') || document.getElementById('storiesRow') || document.querySelector('.stories-container, .stories-bar');
  }

  function processMyDayBar() {
    const bar = findStoriesContainer();
    if (!bar) return;

    const myName = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name.trim().toLowerCase() : '';
    const seen = new Map();

    Array.from(bar.children).forEach((item) => {
      const rawTxt = (item.textContent || '').replace(/✕/g, '').trim();
      if (!rawTxt || rawTxt.includes('My Day')) return;

      const labelEl = item.querySelector('span, p, small, div:last-child');
      const ownerName = (labelEl ? labelEl.textContent : rawTxt).replace(/✕/g, '').trim();
      const ownerKey = ownerName.toLowerCase();
      if (!ownerKey) return;

      // Deduplicate: keep only 1 circle per user
      if (seen.has(ownerKey)) {
        item.style.display = 'none';
        return;
      }
      seen.set(ownerKey, item);
      item.style.display = '';
      item.style.position = 'relative';

      // Show red X delete button on the user's OWN story circle
      const isMine = myName && (ownerKey === myName || ownerKey === 'you');
      if (isMine && !item.querySelector('.my-story-red-x')) {
        const xBtn = document.createElement('button');
        xBtn.type = 'button';
        xBtn.className = 'my-story-red-x';
        xBtn.textContent = '✕';
        xBtn.title = 'Delete my My Day post';
        xBtn.style.cssText = 'position:absolute; top:-3px; right:0px; width:20px; height:20px; border-radius:50%; background:#ef4444; color:#ffffff; border:2px solid #0f172a; font-size:11px; font-weight:900; line-height:1; display:flex; align-items:center; justify-content:center; cursor:pointer; z-index:20; padding:0; box-shadow:0 2px 6px rgba(0,0,0,0.5);';
        xBtn.onclick = async (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!confirm('I-delete ang My Day post mo?')) return;
          Array.from(bar.children).forEach((c) => {
            if ((c.textContent || '').toLowerCase().includes(ownerKey)) c.remove();
          });
          try {
            await fetch('/api/stories/delete-by-user', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userName: currentUser?.name || ownerName })
            });
          } catch (err) {}
        };
        item.appendChild(xBtn);
      }
    });
  }

  // Also add a red "Delete My Story" button inside the full-screen Story Viewer modal
  function injectDeleteInsideStoryViewer() {
    const viewer = document.getElementById('storyViewerOverlay') || document.querySelector('[id*="storyViewer"], [class*="story-viewer"]');
    if (!viewer || viewer.style.display === 'none') return;
    const myName = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name.trim().toLowerCase() : '';
    if (!myName) return;

    const viewerText = (viewer.textContent || '').toLowerCase();
    if (viewerText.includes(myName) && !document.getElementById('viewerDeleteOwnStoryBtn')) {
      const delBtn = document.createElement('button');
      delBtn.id = 'viewerDeleteOwnStoryBtn';
      delBtn.type = 'button';
      delBtn.textContent = '🗑️ Delete';
      delBtn.style.cssText = 'position:fixed; top:18px; right:56px; z-index:9999; background:#ef4444; color:#fff; border:none; padding:6px 12px; border-radius:12px; font-size:12px; font-weight:800; cursor:pointer;';
      delBtn.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm('I-delete ang My Day post mo?')) return;
        viewer.style.display = 'none';
        try {
          await fetch('/api/stories/delete-by-user', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userName: currentUser.name })
          });
        } catch (err) {}
        processMyDayBar();
      };
      viewer.appendChild(delBtn);
    }
  }

  setInterval(() => {
    processMyDayBar();
    injectDeleteInsideStoryViewer();
  }, 400);
})();
(function () {
  // Automatically trigger one-time database purge of all old stories before v66
  if (!localStorage.getItem('purgedOldStoriesV66')) {
    fetch('/api/stories/clear-all', { method: 'POST' })
      .then(() => {
        localStorage.setItem('purgedOldStoriesV66', '1');
        // Remove all existing story circles except "+ My Day" immediately
        document.querySelectorAll('div, button, span').forEach((el) => {
          if (el.children.length <= 3 && (el.textContent || '').trim().replace(/\s+/g, ' ') === '+ My Day' && el.parentElement) {
            Array.from(el.parentElement.children).forEach((child) => {
              if (child !== el) child.remove();
            });
          }
        });
      })
      .catch(() => {});
  }
})();