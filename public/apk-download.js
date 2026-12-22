(function () {
  function moveApkToThreeDots() {
    document.querySelectorAll('#apkDirectDownloadLinkBox, .apk-settings-dl-btn').forEach((el) => el.remove());
    document.querySelectorAll('.dropdown-menu, #sidebarMenu, [id*="Dropdown"], [class*="dropdown"]').forEach((menu) => {
      const txt = (menu.textContent || '');
      if ((txt.includes('Log Out') || txt.includes('Logout') || txt.includes('Settings') || txt.includes('New Group')) && !menu.querySelector('.apk-3dots-dl-item')) {
        const a = document.createElement('a');
        a.href = '/PokpokMessenger.apk';
        a.setAttribute('download', 'PokpokMessenger.apk');
        a.className = 'apk-3dots-dl-item';
        a.style.cssText = 'display:flex; align-items:center; gap:8px; padding:10px 14px; color:#38bdf8; text-decoration:none; font-size:13.5px; font-weight:800; border-top:1px solid rgba(128,128,128,0.2); cursor:pointer;';
        a.innerHTML = '<span>📲</span><span>Download App (.APK)</span>';
        menu.appendChild(a);
      }
    });
  }
  setInterval(moveApkToThreeDots, 450);
})();