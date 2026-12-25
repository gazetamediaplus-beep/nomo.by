document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(location.search);
  const prodId = params.get('prod');
  const prods = DB.getProducts();
  const cats = DB.getCategories();
  const p = prods.find(x => x.id === prodId);

  if (!p) {
    document.getElementById('prodTitle').textContent = 'Товар не найден';
    document.getElementById('prodCalcBox').style.display = 'none';
    document.getElementById('breadcrumbs').innerHTML =
      '<a href="index.html">Главная</a> / Товар не найден';
    return;
  }

  const cat = cats.find(c => c.id === p.categoryId);
  const sub = cat ? cat.subcategories.find(s => s.id === p.subcategoryId) : null;

  document.getElementById('breadcrumbs').innerHTML =
    `<a href="index.html">Главная</a> /
     ${cat ? `<a href="category.html?cat=${cat.id}">${cat.name}</a> /` : ''}
     <span>${p.name}</span>`;

  document.getElementById('prodTitle').textContent = p.name;
  document.getElementById('prodDesc').textContent = p.description || '';
  document.title = p.name + ' — Brend Media';

  /* ===== Состояние выбора ===== */
  const state = {
    bodyId: null,
    clicheId: null,
    customClicheDataUrl: null
  };

  /* ===== Основное изображение ===== */
  const mainImg = document.getElementById('mainImg');
  const mainPh  = document.getElementById('mainImgPlaceholder');
  function setMainImage(src) {
  if (src) {
    const webpSrc = src.replace(/\.(jpe?g|png)$/i, '.webp');
    if (webpSrc !== src) {
      mainImg.onerror = function() {
        this.onerror = null;
        this.src = src;
      };
      mainImg.src = webpSrc;
    } else {
      mainImg.src = src;
    }
    mainImg.style.display = 'block';
    mainPh.style.display = 'none';
  } else {
    mainImg.style.display = 'none';
    mainPh.style.display = 'block';
  }
}
  setMainImage(p.image || (p.bodies && p.bodies[0] && p.bodies[0].image));

  /* ===== Оснастки ===== */
  const bodiesRoot = document.getElementById('bodyVariants');
  const bodies = p.bodies || [];
  if (bodies.length) {
    state.bodyId = bodies[0].id;
    bodiesRoot.innerHTML = bodies.map(b => `
      <div class="variant-card ${b.id === state.bodyId ? 'selected' : ''}" data-id="${b.id}">
        <div class="variant-thumb">
          ${b.image
            ? `<img src="${b.image}" alt="${b.name}">`
            : '<div class="variant-placeholder">—</div>'}
        </div>
        <div class="variant-name">${b.name}</div>
      </div>
    `).join('');

    bodiesRoot.querySelectorAll('.variant-card').forEach(card => {
      card.onclick = () => {
        bodiesRoot.querySelectorAll('.variant-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        state.bodyId = card.dataset.id;
        const chosen = bodies.find(b => b.id === state.bodyId);
        if (chosen && chosen.image) setMainImage(chosen.image);
        recalcIfNeeded();
      };
    });
  } else {
    bodiesRoot.innerHTML = '<p class="muted">Для этого товара оснастки не указаны.</p>';
  }

  /* ===== Клише ===== */
  const clicheRoot = document.getElementById('clicheVariants');
  const cliches = p.cliches || [];
  if (cliches.length) {
    state.clicheId = cliches[0].id;
    clicheRoot.innerHTML = cliches.map(c => `
      <div class="variant-card ${c.id === state.clicheId ? 'selected' : ''}" data-id="${c.id}">
        <div class="variant-thumb">
          ${c.image
            ? `<img src="${c.image}" alt="${c.name}">`
            : '<div class="variant-placeholder">—</div>'}
        </div>
        <div class="variant-name">${c.name}</div>
      </div>
    `).join('');

    clicheRoot.querySelectorAll('.variant-card').forEach(card => {
      card.onclick = () => {
        clicheRoot.querySelectorAll('.variant-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        state.clicheId = card.dataset.id;
        state.customClicheDataUrl = null;
        document.getElementById('uploadedPreview').innerHTML = '';
      };
    });
  } else {
    clicheRoot.innerHTML = '<p class="muted">Готовых клише нет — загрузите свой эскиз.</p>';
  }

  /* ===== Загрузка своего эскиза ===== */
  const fileInput = document.getElementById('clicheFile');
  const preview   = document.getElementById('uploadedPreview');
  fileInput.onchange = () => {
    const file = fileInput.files[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      alert('Файл слишком большой (максимум 3 МБ)');
      fileInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      state.customClicheDataUrl = e.target.result;
      state.clicheId = null;
      clicheRoot.querySelectorAll('.variant-card').forEach(c => c.classList.remove('selected'));
      preview.innerHTML = `
        <img src="${e.target.result}" alt="Ваш эскиз">
        <button type="button" class="btn btn-small btn-outline" id="clearCustom">Убрать</button>
      `;
      document.getElementById('clearCustom').onclick = () => {
        state.customClicheDataUrl = null;
        preview.innerHTML = '';
        fileInput.value = '';
      };
    };
    reader.readAsDataURL(file);
  };

  /* ===== Калькулятор ===== */
  let lastCalc = null;
  const calcResult = document.getElementById('calcResult');
  const orderForm  = document.getElementById('orderForm');

  function getSelectedBody() {
    return (p.bodies || []).find(b => b.id === state.bodyId) || null;
  }
  function getSelectedCliche() {
    return (p.cliches || []).find(c => c.id === state.clicheId) || null;
  }

  function computeParams() {
    return {
      format:       document.getElementById('calcFormat').value,
      qty:          parseInt(document.getElementById('calcQty').value) || 1,
      isColor:      document.getElementById('calcColor').value === 'color',
      paperDensity: document.getElementById('calcPaper').value,
      doubleSide:   document.getElementById('calcSides').value === '2'
    };
  }

  function recalcIfNeeded() {
    if (lastCalc) doCalc();
  }

  function doCalc() {
    const params = computeParams();
    const r = calculatePrice(params);

    const body = getSelectedBody();
    const bodyAdd = body ? (body.priceAdd || 0) : 0;
    const total = r.total + bodyAdd * params.qty;

    lastCalc = { params, result: r, body, bodyAdd, total };

    calcResult.style.display = 'block';
    calcResult.innerHTML = `
      <p>Цена за 1 изделие (печать): <b>${r.pricePerUnit} BYN</b></p>
      <p>Подытог печати: <b>${r.subtotal} BYN</b></p>
      <p>Скидка за тираж: <b>${r.discountPercent}%</b> (−${r.discountAmount} BYN)</p>
      ${bodyAdd > 0
        ? `<p>Надбавка за оснастку: <b>+${bodyAdd} BYN/шт</b> (×${params.qty} = ${bodyAdd * params.qty} BYN)</p>`
        : ''}
      <p class="total">Итого: ${total.toFixed(2)} BYN</p>
    `;
    orderForm.style.display = 'flex';
  }

  document.getElementById('calcBtn').onclick = doCalc;

  /* ===== Форма заявки (капча, honeypot, кулдаун) ===== */
  const status = document.getElementById('orderStatus');
  const a = Math.floor(Math.random() * 9) + 1;
  const b = Math.floor(Math.random() * 9) + 1;
  document.getElementById('captchaQuestion').textContent = `${a} + ${b}`;
  const captchaSum = a + b;

  function validateForm() {
    if (document.getElementById('hpField').value.trim() !== '') return 'SPAM';
    if (parseInt(document.getElementById('captchaAnswer').value) !== captchaSum)
      return 'Неверный ответ на проверку';
    const last = parseInt(localStorage.getItem('bm_last_submit') || '0');
    if (Date.now() - last < 60_000) return 'Подождите минуту перед новой заявкой';
    return null;
  }

  function registerSubmit() {
    localStorage.setItem('bm_last_submit', String(Date.now()));
  }

  function buildOrderText() {
    if (!lastCalc) return '';
    const body = lastCalc.body;
    const cliche = getSelectedCliche();
    const customLabel = state.customClicheDataUrl ? 'Свой эскиз (загружен)' : '—';
    const p = lastCalc.params;
    return `🆕 Заявка Brend Media
Товар: ${p ? '' : ''}${document.getElementById('prodTitle').textContent}
Оснастка: ${body ? body.name : '—'}
Клише: ${cliche ? cliche.name : customLabel}
Формат: ${p.format}
Тираж: ${p.qty}
Печать: ${p.isColor ? 'Цветная' : 'Ч/Б'}
Бумага: ${p.paperDensity}
Итого: ${lastCalc.total.toFixed(2)} BYN`;
  }

  document.getElementById('sendTelegram').onclick = async () => {
    if (!lastCalc) return;
    const err = validateForm();
    if (err === 'SPAM') { status.textContent = 'Заявка отправлена'; return; }
    if (err) { status.textContent = err; return; }

    const s = DB.getSettings();
    if (!s.telegramToken || !s.telegramChatId) {
      status.textContent = 'Telegram не настроен в админке';
      return;
    }

    // Если пользователь загрузил свой эскиз — отправляем фото отдельным сообщением
    if (state.customClicheDataUrl) {
      const blob = await (await fetch(state.customClicheDataUrl)).blob();
      const fd = new FormData();
      fd.append('chat_id', s.telegramChatId);
      fd.append('photo', blob, 'cliche.png');
      fd.append('caption', 'Свой эскиз клише от клиента');
      try {
        await fetch(`https://api.telegram.org/bot${s.telegramToken}/sendPhoto`, {
          method: 'POST', body: fd
        });
      } catch (e) { /* не блокируем основной текст */ }
    }

    try {
      const res = await fetch(`https://api.telegram.org/bot${s.telegramToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: s.telegramChatId, text: buildOrderText() })
      });
      if (res.ok) { status.textContent = 'Заявка отправлена в Telegram ✅'; registerSubmit(); }
      else status.textContent = 'Ошибка Telegram';
    } catch { status.textContent = 'Сеть недоступна'; }
  };

  document.getElementById('sendEmail').onclick = () => {
    if (!lastCalc) return;
    const err = validateForm();
    if (err === 'SPAM') { status.textContent = 'Заявка отправлена'; return; }
    if (err) { status.textContent = err; return; }
    const s = DB.getSettings();
    const subject = encodeURIComponent('Заявка Brend Media: ' + document.getElementById('prodTitle').textContent);
    const body = encodeURIComponent(buildOrderText() +
      `\nИмя: ${document.getElementById('orderName').value}` +
      `\nТелефон: ${document.getElementById('orderPhone').value}` +
      `\nКомментарий: ${document.getElementById('orderComment').value}`);
    window.location.href = `mailto:${s.email}?subject=${subject}&body=${body}`;
    status.textContent = 'Открыт почтовый клиент';
    registerSubmit();
  };

  document.getElementById('sendViber').onclick = () => {
    if (!lastCalc) return;
    const err = validateForm();
    if (err === 'SPAM') { status.textContent = 'Заявка отправлена'; return; }
    if (err) { status.textContent = err; return; }
    const s = DB.getSettings();
    if (!s.viberPhone) { status.textContent = 'Viber не настроен'; return; }
    window.location.href = `viber://chat?number=${encodeURIComponent(s.viberPhone)}`;
    status.textContent = 'Открывается Viber';
    registerSubmit();
  };
});