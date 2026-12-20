(function () {
  function ensurePollOverlays() {
    if (!document.getElementById('centerPollFloatOverlay')) {
      const floatOv = document.createElement('div');
      floatOv.id = 'centerPollFloatOverlay';
      floatOv.style.cssText = 'display:none; position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); z-index:9500; width:calc(100% - 100px); max-width:660px; min-width:290px; background:linear-gradient(135deg, #1e293b, #0f172a); color:#fff; border:2px solid #38bdf8; border-radius:24px; padding:22px 24px; box-shadow:0 22px 55px rgba(0,0,0,0.85);';
      floatOv.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <span style="font-size:13px; font-weight:800; color:#38bdf8; letter-spacing:0.6px;">📊 LIVE POLL</span>
          <button type="button" onclick="try{const d=JSON.parse(localStorage.getItem('dismissedPolls')||'[]');const id=document.getElementById('centerPollFloatOverlay').dataset.msgId;if(id&&!d.includes(id)){d.push(id);localStorage.setItem('dismissedPolls',JSON.stringify(d));}}catch(e){}document.getElementById('centerPollFloatOverlay').style.display='none'" style="background:rgba(255,255,255,0.14); border:none; color:#fff; padding:6px 12px; border-radius:10px; font-size:12px; font-weight:700; cursor:pointer;">✕ Hide</button>
        </div>
        <div id="centerPollCardBody"></div>
      `;
      document.body.appendChild(floatOv);
    }

    if (!document.getElementById('pollVotersOverlay')) {
      const voterOv = document.createElement('div');
      voterOv.id = 'pollVotersOverlay';
      voterOv.className = 'login-overlay';
      voterOv.style.cssText = 'display:none; z-index:9750;';
      voterOv.onclick = () => { voterOv.style.display = 'none'; };
      voterOv.innerHTML = `
        <div class="login-card" style="max-width:390px; width:90%;" onclick="event.stopPropagation()">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(128,128,128,0.2); padding-bottom:10px;">
            <h3 id="pollVotersModalTitle" style="font-size:16px;">👥 Voters List</h3>
            <button type="button" class="dots-btn" onclick="document.getElementById('pollVotersOverlay').style.display='none'">✕</button>
          </div>
          <div id="pollVotersListBody" style="display:flex; flex-direction:column; gap:8px; margin-top:10px; max-height:280px; overflow-y:auto;"></div>
        </div>
      `;
      document.body.appendChild(voterOv);
    }
  }

  window.openPollVotersList = function (e, msgId, optionIndex) {
    if (e) e.stopPropagation();
    ensurePollOverlays();
    const msg = typeof messageDataStore !== 'undefined' ? messageDataStore[msgId] : null;
    if (!msg || !msg.poll) return;
    const opt = msg.poll.options[optionIndex];
    if (!opt) return;

    document.getElementById('pollVotersModalTitle').textContent = '👥 ' + opt.text;
    const listBox = document.getElementById('pollVotersListBody');
    listBox.innerHTML = '';

    const voters = (opt.voters || []).map(String);
    if (!voters.length) {
      listBox.innerHTML = '<p style="text-align:center; font-size:13px; color:var(--text-sub); padding:18px 0;">Wala pang pumipili sa option na ito.</p>';
    } else {
      voters.forEach((uid) => {
        const u = (typeof allUsers !== 'undefined' ? allUsers : []).find((x) => String(x._id) === uid);
        const name = u ? u.name : (typeof currentUser !== 'undefined' && currentUser && uid === String(currentUser._id) ? currentUser.name : 'User');
        const color = u ? (u.color || '#0084ff') : '#0084ff';
        const avatarHtml = (u && u.avatar)
          ? '<img src="' + u.avatar + '" style="width:34px; height:34px; border-radius:50%; object-fit:cover;">'
          : '<div style="width:34px; height:34px; border-radius:50%; background:' + color + '; color:#fff; font-weight:700; display:flex; align-items:center; justify-content:center;">' + name.charAt(0).toUpperCase() + '</div>';

        const row = document.createElement('div');
        row.style.cssText = 'display:flex; align-items:center; gap:10px; padding:8px 12px; background:var(--bg-input); border-radius:12px;';
        row.innerHTML = avatarHtml + '<span style="font-size:14px; font-weight:700;">' + name.replace(/</g, '&lt;') + '</span>';
        listBox.appendChild(row);
      });
    }
    document.getElementById('pollVotersOverlay').style.display = 'flex';
  };

  window.voteOnPoll = async function (e, msgId, optionIndex) {
    if (e) e.stopPropagation();
    const msg = typeof messageDataStore !== 'undefined' ? messageDataStore[msgId] : null;
    const myId = (typeof currentUser !== 'undefined' && currentUser) ? String(currentUser._id) : '';
    if (!msg || !msg.poll || !myId) return;

    const alreadyVotedAny = msg.poll.options.some((opt) => (opt.voters || []).map(String).includes(myId));
    if (alreadyVotedAny) {
      alert('Nakapili ka na sa poll na ito! Pindutin ang ▶ arrow sa gilid para makita ang listahan ng mga bumoto.');
      return;
    }

    try {
      const res = await fetch('/api/polls/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: msgId, optionIndex, userId: myId })
      });
      if (res.ok) {
        const updatedPoll = await res.json();
        window.updatePollBubbleUI(msgId, updatedPoll);
      }
    } catch (err) {}
  };

  function buildCenterPollHtml(msgId, poll) {
    const myId = (typeof currentUser !== 'undefined' && currentUser) ? String(currentUser._id) : '';
    const totalVotes = poll.options.reduce((sum, opt) => sum + (opt.voters ? opt.voters.length : 0), 0);
    const hasVoted = poll.options.some((opt) => (opt.voters || []).map(String).includes(myId));

    const optionsHtml = poll.options.map((opt, idx) => {
      const voters = (opt.voters || []).map(String);
      const count = voters.length;
      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
      const isSelected = voters.includes(myId);

      return `
        <div style="display:flex; align-items:stretch; gap:8px; margin-top:10px;">
          <button type="button" onclick="voteOnPoll(event, '${msgId}', ${idx})" style="position:relative; flex:1; text-align:left; background:rgba(255,255,255,0.08); border:${isSelected ? '2px solid #76ff03' : '1px solid rgba(255,255,255,0.22)'}; border-radius:14px; padding:14px 16px; color:#fff; cursor:${hasVoted ? 'default' : 'pointer'}; overflow:hidden;">
            <div style="position:absolute; top:0; left:0; bottom:0; width:${pct}%; background:${isSelected ? 'rgba(118,255,3,0.28)' : 'rgba(56,189,248,0.24)'}; transition:width 0.25s ease; pointer-events:none;"></div>
            <div style="position:relative; z-index:2; display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:15.5px; font-weight:700;">
              <span>${isSelected ? '✅ ' : ''}${opt.text.replace(/</g, '&lt;')}</span>
              <span style="font-size:13px; opacity:0.95;">${count} (${pct}%)</span>
            </div>
          </button>
          <button type="button" onclick="openPollVotersList(event, '${msgId}', ${idx})" title="Tingnan kung sino ang pumili" style="background:rgba(255,255,255,0.16); border:1px solid rgba(255,255,255,0.28); color:#fff; padding:0 15px; border-radius:14px; font-size:14px; font-weight:800; cursor:pointer; display:flex; align-items:center; gap:5px; flex-shrink:0;">
            <span>${count}</span>
            <span style="font-size:14px;">▶</span>
          </button>
        </div>
      `;
    }).join('');

    return `
      <div style="width:100%;">
        <div style="font-size:19px; font-weight:800; line-height:1.35; margin-bottom:8px;">${poll.question.replace(/</g, '&lt;')}</div>
        ${optionsHtml}
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; opacity:0.88; margin-top:12px;">
          <span>${totalVotes} total vote${totalVotes === 1 ? '' : 's'}</span>
          <span>${hasVoted ? '🔒 Voted • Tap ▶ for list' : 'Tap choice to vote • ▶ for list'}</span>
        </div>
      </div>
    `;
  }

  window.openCenterPollCard = function (msgId, poll) {
    ensurePollOverlays();
    const ov = document.getElementById('centerPollFloatOverlay');
    const body = document.getElementById('centerPollCardBody');
    if (!ov || !body || !poll) return;
    ov.dataset.msgId = String(msgId);
    body.innerHTML = buildCenterPollHtml(msgId, poll);
    ov.style.display = 'block';
  };

  window.renderPollHtml = function (msgId, poll) {
    if (!poll || !poll.question) return '';
    const totalVotes = (poll.options || []).reduce((sum, opt) => sum + (opt.voters ? opt.voters.length : 0), 0);
    return `
      <div id="poll-box-${msgId}" onclick="event.stopPropagation(); openCenterPollCard('${msgId}', messageDataStore['${msgId}'].poll)" style="display:inline-flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:700;">
        <span>📊 ${poll.question.replace(/</g, '&lt;')}</span>
        <span style="background:rgba(255,255,255,0.22); padding:3px 9px; border-radius:10px; font-size:11.5px;">Open (${totalVotes})</span>
      </div>
    `;
  };

  window.updatePollBubbleUI = function (msgId, poll) {
    if (typeof messageDataStore !== 'undefined' && messageDataStore[msgId]) {
      messageDataStore[msgId].poll = poll;
    }
    const box = document.getElementById('poll-box-' + msgId);
    if (box) box.outerHTML = window.renderPollHtml(msgId, poll);

    const ov = document.getElementById('centerPollFloatOverlay');
    if (ov && ov.style.display !== 'none' && ov.dataset.msgId === String(msgId)) {
      window.openCenterPollCard(msgId, poll);
    }
  };

  const origRenderMessages = window.renderMessages;
  if (typeof origRenderMessages === 'function') {
    window.renderMessages = function (messages) {
      origRenderMessages.apply(this, arguments);
      const ov = document.getElementById('centerPollFloatOverlay');
      if (ov) ov.style.display = 'none';
      const polls = (messages || []).filter((m) => m && m.poll && m.poll.question);
      if (polls.length > 0 && !(JSON.parse(localStorage.getItem('dismissedPolls')||'[]')).includes(String(polls[polls.length - 1]._id))) {
        const latest = polls[polls.length - 1];
        window.openCenterPollCard(latest._id, latest.poll);
      }
    };
  }

  const origAppend = window.appendMessageToUI;
  if (typeof origAppend === 'function') {
    window.appendMessageToUI = function (msg) {
      origAppend.apply(this, arguments);
      if (msg && msg.poll && msg.poll.question && !(JSON.parse(localStorage.getItem('dismissedPolls')||'[]')).includes(String(msg._id))) {
        window.openCenterPollCard(msg._id, msg.poll);
      }
    };
  }
})();
