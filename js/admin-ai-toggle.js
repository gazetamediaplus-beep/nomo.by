/*
 * admin-ai-toggle.js — быстрый переключатель «ИИ-агент на сайте» в шапке админки
 * и ссылка на вкладку «ИИ-ассистент». Внешний файл: на admin.html действует CSP без inline-скриптов.
 */
(function () {
  'use strict';
  var link = document.getElementById('aiTabLink');
  var btn = document.getElementById('aiWidgetToggle');
  if (!btn) return;

  function token() { try { return localStorage.getItem('bm_admin_token') || ''; } catch (e) { return ''; } }
  function call(method, body) {
    return fetch('api/ai-admin.php', {
      method: method, headers: { 'X-Admin-Token': token(), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json(); });
  }
  var on = true, loaded = false;
  function paint() {
    btn.hidden = false;
    btn.textContent = on ? 'ИИ-агент на сайте: ВКЛ' : 'ИИ-агент на сайте: ВЫКЛ';
    btn.style.background = on ? '#16a34a' : '#dc2626';
    btn.title = on ? 'Нажмите, чтобы скрыть ИИ-агента на сайте' : 'Нажмите, чтобы снова показывать ИИ-агента на сайте';
  }
  function refresh() {
    if (!token()) { btn.hidden = true; return; }
    call('GET').then(function (st) {
      if (!st || !st.ok) { btn.hidden = true; return; }
      on = !st.config || st.config.widgetEnabled !== false; loaded = true; paint();
    }).catch(function () { btn.hidden = true; });
  }
  function reloadFrame() {
    var f = document.querySelector('#tab-ai iframe');
    try { if (f && f.contentWindow) f.contentWindow.location.reload(); } catch (e) {}
  }

  btn.addEventListener('click', function (e) {
    e.preventDefault();
    if (!loaded) return;
    var want = !on;
    btn.disabled = true;
    call('POST', { action: 'set_widget', enabled: want }).then(function (st) {
      btn.disabled = false;
      if (!st || !st.ok) { alert((st && st.error) || 'Не удалось сохранить'); return; }
      on = !st.config || st.config.widgetEnabled !== false; paint(); reloadFrame();
    }).catch(function () { btn.disabled = false; alert('Нет связи с сервером'); });
  });

  if (link) link.addEventListener('click', function (e) {
    e.preventDefault();
    var tab = document.querySelector('.tab[data-tab="ai"]');
    if (tab) { tab.click(); tab.scrollIntoView({ block: 'center' }); }
  });

  // кнопка появляется, когда вы вошли в админку
  var app = document.getElementById('adminApp');
  if (app && window.MutationObserver) {
    new MutationObserver(function () { if (app.style.display !== 'none') refresh(); else btn.hidden = true; })
      .observe(app, { attributes: true, attributeFilter: ['style'] });
  }
  refresh();
})();
