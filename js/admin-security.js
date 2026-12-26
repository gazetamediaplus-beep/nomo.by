/* 2FA и оптимизация изображений (вкладка «Настройки»). */
document.addEventListener('DOMContentLoaded', function () {
  if (sessionStorage.getItem('bm_admin_auth') !== '1') return;
  var box = document.getElementById('totpBox');
  var json = function (url, body) {
    return apiFetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json(); });
  };
  function render() {
    json('api/totp.php').then(function (d) {
      if (!d.ok) return;
      box.innerHTML = d.enabled
        ? '<p><b style="color:#15803d">2FA включена.</b> Чтобы отключить, введите код из приложения.</p>' +
          '<input id="totpCode" inputmode="numeric" maxlength="6" placeholder="Код из приложения"><button class="btn btn-danger" id="totpOff">Отключить 2FA</button>'
        : '<p>2FA выключена.</p><button class="btn" id="totpSetup">Настроить 2FA</button>';
      var off = document.getElementById('totpOff');
      if (off) off.onclick = function () { confirmCode('disable'); };
      var setup = document.getElementById('totpSetup');
      if (setup) setup.onclick = start;
    });
  }
  function start() {
    json('api/totp.php', { action: 'setup' }).then(function (d) {
      if (!d.ok) return alert(d.error);
      var qr = qrcode(0, 'M'); qr.addData(d.uri); qr.make();
      box.innerHTML = '<p>1. Отсканируйте QR-код в Google Authenticator / Aegis / 2FAS.</p>' + qr.createImgTag(4, 8) +
        '<p>Или введите ключ вручную: <code>' + esc(d.secret) + '</code></p><p>2. Введите 6 цифр из приложения:</p>' +
        '<input id="totpCode" inputmode="numeric" maxlength="6" placeholder="123456"><button class="btn" id="totpOn">Включить 2FA</button>';
      document.getElementById('totpOn').onclick = function () { confirmCode('enable'); };
    });
  }
  function confirmCode(action) {
    json('api/totp.php', { action: action, code: document.getElementById('totpCode').value }).then(function (d) {
      if (!d.ok) return alert(d.error);
      render();
    });
  }
  if (box) render();

  var opt = document.getElementById('optimizeImagesBtn');
  if (opt) opt.onclick = function () {
    var status = document.getElementById('optimizeStatus'), total = 0;
    opt.disabled = true;
    (function step() {
      status.textContent = 'Обработка… готово: ' + total;
      json('api/optimize-images.php', {}).then(function (d) {
        if (!d.ok) throw new Error(d.error);
        total += d.converted;
        if (d.left > 0 && d.converted > 0) return step();
        status.textContent = 'Готово. Создано WebP: ' + total + (d.skipped ? ', пропущено: ' + d.skipped : '');
        opt.disabled = false;
      }).catch(function (e) { status.textContent = 'Ошибка: ' + e.message; opt.disabled = false; });
    })();
  };
});
