/* Яндекс.Метрика — счётчик + цели (nomo.by) */
(function (m, e, t, r, i, k, a) {
  m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
  m[i].l = 1 * new Date();
  for (var j = 0; j < document.scripts.length; j++) { if (document.scripts[j].src === r) { return; } }
  k = e.createElement(t); a = e.getElementsByTagName(t)[0]; k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
})(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js?id=114196323', 'ym');
ym(114196323, 'init', { ssr: true, webvisor: true, clickmap: true, ecommerce: 'dataLayer', referrer: document.referrer, url: location.href, accurateTrackBounce: true, trackLinks: true });
if (/category\.(html|php)$/.test(location.pathname)) {
  ym(60170857, 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: true });
}

/* ===== Цели =====
 * click_phone    — клик по любой ссылке tel:
 * click_viber    — клик по ссылке viber: / viber://
 * click_telegram — клик по ссылке t.me / telegram.me / tg://
 * click_instagram— клик по ссылке instagram.com/brendmediaplus
 * send_form      — успешная отправка заявки (вызывается из order-common.js / catalog.js)
 * События отправляются на оба счётчика: 114196323 (основной) и 60170857 (категории).
 */
(function () {
  var MAIN = 114196323;
  var EXTRA = 60170857;

  window.bmGoal = function (id, params) {
    try {
      if (typeof window.ym === 'function') {
        window.ym(MAIN, 'reachGoal', id, params || {});
        if (/category\.(html|php)$/.test(location.pathname)) window.ym(EXTRA, 'reachGoal', id, params || {});
      }
    } catch (err) { /* цели не должны ломать сайт */ }
    return id;
  };

  function classify(href) {
    var h = String(href || '');
    if (h.indexOf('tel:') === 0) return 'click_phone';
    if (h.indexOf('viber:') === 0 || h.indexOf('viber://') === 0 || h.indexOf('pa-viber:') === 0) return 'click_viber';
    if (h.indexOf('tg://') === 0 || h.indexOf('t.me') !== -1 || h.indexOf('telegram.me') !== -1) return 'click_telegram';
    if (h.indexOf('instagram.com') !== -1) return 'click_instagram';
    if (h.indexOf('mailto:') === 0) return 'click_email';
    return '';
  }

  /* Клик по ссылке: перехват на фазе capture, чтобы не пропустить клики по вложенным svg/span */
  document.addEventListener('click', function (ev) {
    var node = ev.target;
    while (node && node !== document.body) {
      if (node.tagName === 'A' || node.getAttribute && node.getAttribute('data-href')) {
        var href = node.getAttribute('href') || node.getAttribute('data-href') || '';
        var goal = classify(href);
        if (goal) window.bmGoal(goal);
        return;
      }
      node = node.parentNode;
    }
  }, true);

  /* Отправка любой формы (если где-то используется обычный submit) */
  document.addEventListener('submit', function (ev) {
    var f = ev.target;
    if (f && f.tagName === 'FORM') window.bmGoal('send_form');
  }, true);

  /* Копирование телефона из текста контактов (если телефон не является ссылкой) */
  document.addEventListener('copy', function () {
    var sel = '';
    try { sel = String(window.getSelection() || ''); } catch (err) { sel = ''; }
    if (sel.replace(/\D/g, '').length >= 9) window.bmGoal('copy_phone');
  }, true);
})();
