(function () {
  function injectApkDownloadBanner() {
    const loginCard = document.querySelector('#loginOverlay .login-card, .login-card');
    if (!loginCard || document.getElementById('apkDirectDownloadLinkBox')) return;
    const box = document.createElement('div');
    box.id = 'apkDirectDownloadLinkBox';
    box.style.cssText = 'margin-top:14px; padding-top:12px; border-top:1px solid rgba(128,128,128,0.25); text-align:center;';
    box.innerHTML = `
      <a href="/PokpokMessenger.apk" download="PokpokMessenger.apk" style="display:flex; align-items:center; justify-content:center; gap:8px; background:linear-gradient(135deg,#0084ff,#8b5cf6); color:#fff; text-decoration:none; padding:10px 14px; border-radius:12px; font-size:13px; font-weight:800; box-shadow:0 6px 18px rgba(0,132,255,0.35);">
        <span>📲</span><span>Download Android App (.APK)</span>
      </a>
    `;
    loginCard.appendChild(box);
  }
  setInterval(injectApkDownloadBanner, 600);
})();