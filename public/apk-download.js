(function () {
  function injectApkDownloadEverywhere() {
    const loginCard = document.querySelector('#loginOverlay .login-card, .login-card');
    if (loginCard && !document.getElementById('apkDirectDownloadLinkBox')) {
      const box = document.createElement('div');
      box.id = 'apkDirectDownloadLinkBox';
      box.style.cssText = 'margin-top:14px; padding-top:12px; border-top:1px solid rgba(128,128,128,0.25); text-align:center;';
      box.innerHTML = `<a href="/PokpokMessenger.apk" download="PokpokMessenger.apk" style="display:flex; align-items:center; justify-content:center; gap:8px; background:linear-gradient(135deg,#0084ff,#8b5cf6); color:#fff; text-decoration:none; padding:10px 14px; border-radius:12px; font-size:13px; font-weight:800;"><span>📲</span><span>Download Android App (.APK)</span></a>`;
      loginCard.appendChild(box);
    }

    const targets = [
      document.getElementById('cleanSettingsConvoTools'),
      document.getElementById('convoToolsSettingsBox')
    ];
    targets.forEach((box) => {
      if (box && !box.querySelector('.apk-settings-dl-btn')) {
        const a = document.createElement('a');
        a.href = '/PokpokMessenger.apk';
        a.setAttribute('download', 'PokpokMessenger.apk');
        a.className = 'apk-settings-dl-btn';
        a.style.cssText = 'display:flex; align-items:center; gap:10px; background:linear-gradient(135deg,#0084ff,#8b5cf6); color:#fff; text-decoration:none; padding:10px 12px; border-radius:12px; font-size:13.5px; font-weight:800; cursor:pointer; width:100%; box-sizing:border-box;';
        a.innerHTML = '<span style="font-size:18px;">📲</span><span>Download Android App (.APK)</span>';
        box.insertBefore(a, box.firstElementChild || null);
      }
    });
  }
  setInterval(injectApkDownloadEverywhere, 500);
})();