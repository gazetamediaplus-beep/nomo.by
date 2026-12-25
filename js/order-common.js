/* ============================================================
 * order-common.js
 * Общий блок для всех product-*.js:
 *   - honeypot / turnstile / validateForm / registerSubmit
 *   - sendOrderToServer / absUrl
 *   - sendTelegram / sendEmail / sendViber (кнопки)
 *   - pricePanel / stickyBar / pricePanelModal (модалка «Параметры заказа»)
 *
 * Использование в product-*.js:
 *   initOrderCommon({
 *     getText: () => buildText(),
 *     getEmailSubject: () => 'Заявка: ' + p.name,
 *     onAfterSubmit: () => {}
 *   });
 * ============================================================ */

(function (global) {
  'use strict';

  /* ===== Низкоуровневые хелперы ===== */

  function honeypotTriggered() {
    const hp = document.getElementById('hpField');
    return hp && hp.value.trim() !== '';
  }

  function getTurnstileToken() {
    const t = document.querySelector('input[name="cf-turnstile-response"]');
    return t ? t.value : '';
  }

  function getPdConsent() {
    const cb = document.getElementById('pdConsent');
    return cb ? cb.checked : false;
  }

  function validateForm() {
    if (honeypotTriggered()) return 'SPAM';

    // Согласие на обработку персональных данных (Закон РБ № 99-З)
    if (!getPdConsent()) {
      return 'Пожалуйста, подтвердите согласие на обработку персональных данных';
    }

    if (!getTurnstileToken()) return 'Подтвердите, что вы не робот';
    return null;
  }

  function registerSubmit() {
    try { localStorage.setItem('bm_last_submit', String(Date.now())); } catch (e) {}
  }

  async function sendOrderToServer(payload) {
    const res = await fetch('api/send-order.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    return { ok: res.ok && data && data.ok, data };
  }

  function absUrl(src) {
    if (!src) return '';
    if (/^https?:\/\//i.test(src)) return src;
    return location.origin + '/' + String(src).replace(/^\/+/, '');
  }

  /* ===== Инициализация формы заявки ===== */

  function initOrderCommon(options) {
    const opts = options || {};
    const getText = opts.getText;
    if (typeof getText !== 'function') {
      console.warn('initOrderCommon: getText() не передан — кнопки заявки не будут работать');
      return;
    }

    const status = document.getElementById('orderStatus');

    function setStatus(msg) {
      if (status) status.textContent = msg || '';
    }

    function getEmailSubject() {
      if (typeof opts.getEmailSubject === 'function') {
        try { return opts.getEmailSubject(); } catch (e) { return ''; }
      }
      return '';
    }

    function afterSubmit() {
      if (typeof opts.onAfterSubmit === 'function') {
        try { opts.onAfterSubmit(); } catch (e) {}
      }
    }

    /* ===== Telegram ===== */
    const btnTg = document.getElementById('sendTelegram');
    if (btnTg) {
      btnTg.onclick = async () => {
        const err = validateForm();
        if (err === 'SPAM') { setStatus('Заявка отправлена'); return; }
        if (err) { setStatus(err); return; }

        let text = '';
        try { text = getText() || ''; } catch (e) { setStatus('Ошибка формирования заявки'); return; }

        try {
          const { ok, data } = await sendOrderToServer({
            name: (document.getElementById('orderName') || {}).value || '',
            phone: (document.getElementById('orderPhone') || {}).value || '',
            comment: (document.getElementById('orderComment') || {}).value || '',
            turnstile: getTurnstileToken(),
            hp: (document.getElementById('hpField') || {}).value || '',
            text: text
          });
          if (ok) { setStatus('Отправлено ✅'); registerSubmit(); afterSubmit(); }
          else setStatus('Ошибка: ' + ((data && data.error) || 'не удалось отправить'));
        } catch (e) {
          setStatus('Сеть недоступна');
        }
      };
    }

    /* ===== Email ===== */
    const btnEmail = document.getElementById('sendEmail');
    if (btnEmail) {
      btnEmail.onclick = () => {
        const err = validateForm();
        if (err === 'SPAM') { setStatus('Заявка отправлена'); return; }
        if (err) { setStatus(err); return; }

        let text = '';
        try { text = getText() || ''; } catch (e) { setStatus('Ошибка формирования заявки'); return; }

        const s = (typeof DB !== 'undefined' && DB.getSettings) ? DB.getSettings() : { email: '' };
        const email = s.email || '';
        if (!email) { setStatus('Email не настроен в админке'); return; }

        const subject = encodeURIComponent(getEmailSubject() || 'Заявка Бренд Медиа плюс');
        const name = (document.getElementById('orderName') || {}).value || '';
        const phone = (document.getElementById('orderPhone') || {}).value || '';
        const comment = (document.getElementById('orderComment') || {}).value || '';
        const body = encodeURIComponent(
          text +
          (name ? `\nИмя: ${name}` : '') +
          (phone ? `\nТелефон: ${phone}` : '') +
          (comment ? `\nКомментарий: ${comment}` : '')
        );
        window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
        setStatus('Открыт почтовый клиент');
        registerSubmit();
        afterSubmit();
      };
    }

    /* ===== Viber ===== */
    const btnViber = document.getElementById('sendViber');
    if (btnViber) {
      btnViber.onclick = () => {
        const err = validateForm();
        if (err === 'SPAM') { setStatus('Заявка отправлена'); return; }
        if (err) { setStatus(err); return; }

        const s = (typeof DB !== 'undefined' && DB.getSettings) ? DB.getSettings() : { viberPhone: '' };
        const phone = s.viberPhone || '';
        if (!phone) { setStatus('Viber не настроен в админке'); return; }

        window.location.href = `viber://chat?number=${encodeURIComponent(phone)}`;
        setStatus('Открывается Viber');
        registerSubmit();
        afterSubmit();
      };
    }

    /* ===== Price panel + sticky bar + modal ===== */
    initPricePanel();
  }

  /* ===== Модалка «Параметры заказа» + sticky bar ===== */
  function initPricePanel() {
    const pricePanel = document.getElementById('pricePanel');
    const pricePanelModal = document.getElementById('pricePanelModal');
    const pricePanelMount = document.getElementById('pricePanelMount');
    const stickyBar = document.getElementById('stickyPriceBar');
    const stickyDetailsBtn = document.getElementById('stickyPriceDetailsBtn');
    const collapseBtn = document.getElementById('pricePanelCollapseBtn');

    if (!pricePanel || !pricePanelModal || !pricePanelMount) return;

    const pricePanelOriginalParent = pricePanel.parentElement;

    function openPricePanelModal() {
      pricePanelMount.appendChild(pricePanel);
      pricePanelModal.style.display = 'flex';
      document.body.classList.add('price-panel-open');
    }

    function closePricePanelModal() {
      if (pricePanelOriginalParent) pricePanelOriginalParent.appendChild(pricePanel);
      pricePanelModal.style.display = 'none';
      document.body.classList.remove('price-panel-open');
    }

    if (stickyBar) stickyBar.hidden = false;
    if (stickyDetailsBtn) stickyDetailsBtn.onclick = openPricePanelModal;
    if (collapseBtn) collapseBtn.onclick = closePricePanelModal;

    pricePanelModal.addEventListener('click', (e) => {
      if (e.target === pricePanelModal) closePricePanelModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && pricePanelModal.style.display !== 'none') {
        closePricePanelModal();
      }
    });

    global.openPricePanelModal = openPricePanelModal;
    global.closePricePanelModal = closePricePanelModal;
  }

  /* ===== Экспорт в глобал ===== */
  global.initOrderCommon = initOrderCommon;
  global.orderCommonHelpers = {
    honeypotTriggered,
    getTurnstileToken,
    getPdConsent,
    validateForm,
    registerSubmit,
    sendOrderToServer,
    absUrl
  };

})(window);