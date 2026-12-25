document.addEventListener('DOMContentLoaded', () => {
  // === Динамическая высота шапки для scroll-margin-top ===
  (function initHeaderHeightVar() {
    const header = document.querySelector('.header');
    if (!header) return;
    const setVar = () => {
      const h = header.offsetHeight;
      document.documentElement.style.setProperty('--header-height', h + 'px');
    };
    setVar();
    window.addEventListener('resize', setVar);
    window.addEventListener('orientationchange', setVar);
    const observer = new MutationObserver(setVar);
    observer.observe(header, { attributes: true, attributeFilter: ['class'] });
  })();

  renderCatalog();
  renderHomeProducts();
  initCalc();
  initOrder();

  // === P0-3: если init-data.js обнаружил изменения — перерисовать главную ===
  if (sessionStorage.getItem('bm_products_changed') === '1' ||
      sessionStorage.getItem('bm_categories_changed') === '1') {
    // Сбрасываем флаги (init-data.js уже перезагрузил страницу один раз)
    sessionStorage.removeItem('bm_products_changed');
    sessionStorage.removeItem('bm_categories_changed');
    // Принудительно перерисовываем товары и категории
    renderCatalog(true);
    renderHomeProducts(true);
  }
});

/* ===== Каталог категорий (главная) ===== */
function renderCatalog(force) {
  const root = document.getElementById('catalogRoot');
  if (!root) return;

  // P0-3: если force — перерисовываем даже если уже заполнено
  if (!force && root.children.length > 0) return;

  const cats = DB.getCategories();
  root.innerHTML = '';
  cats.forEach(cat => {
    const card = document.createElement('a');
    card.href = `category.html?cat=${encodeURIComponent(cat.id)}`;
    card.className = 'cat-card';
    card.innerHTML = `<h3>${cat.name}</h3>
      <ul>${cat.subcategories.map(s => `<li>${s.name}</li>`).join('')}</ul>
      <span class="cat-link">Смотреть →</span>`;
    root.appendChild(card);
  });
}

/* ===== Главная: «Все товары и услуги» с фильтром по категориям и подкатегориям ===== */
const HOME_PRODUCTS_LIMIT = 8;
let homeSelectedCat = '';
let homeSelectedSubcat = '';

function renderHomeProducts(force) {
  const root = document.getElementById('homeProductsRoot');
  if (!root) return;

  const prods = DB.getProducts();
  const cats = DB.getCategories();

  // Чипсы рисуем ВСЕГДА — они не зависят от сгенерированного HTML товаров
  renderHomeCatChips(cats);
  renderHomeSubcatChips(cats);

  // P0-3: если не force и товары уже сгенерированы на сервере — не трогаем
  if (!force && root.children.length > 0) return;

  if (!prods.length) {
    root.innerHTML = '<p>Товаров пока нет. Добавьте их в админ-панели.</p>';
    return;
  }

  let filtered = homeSelectedCat
    ? prods.filter(p => p.categoryId === homeSelectedCat)
    : prods;

  if (homeSelectedSubcat) {
    filtered = filtered.filter(p => p.subcategoryId === homeSelectedSubcat);
  }

  if (!homeSelectedCat && filtered.length > HOME_PRODUCTS_LIMIT) {
    filtered = pickDiverseProducts(filtered, HOME_PRODUCTS_LIMIT);
  }

  if (!filtered.length) {
    root.innerHTML = '<p>В этой категории пока нет товаров.</p>';
    return;
  }

  root.innerHTML = filtered.map(p => renderHomeProductCard(p)).join('');
}

/* ===== Главная: чипсы категорий ===== */
function renderHomeCatChips(cats) {
  const root = document.getElementById('homeCatChips');
  if (!root) return;
  if (!cats || !cats.length) {
    root.innerHTML = '';
    return;
  }

  root.innerHTML = `
    <button type="button" class="home-cat-chip ${homeSelectedCat === '' ? 'active' : ''}" data-cat="">Все</button>
    ${cats.map(c => `
      <button type="button" class="home-cat-chip ${homeSelectedCat === c.id ? 'active' : ''}" data-cat="${c.id}">${c.name}</button>
    `).join('')}
  `;
  root.querySelectorAll('.home-cat-chip').forEach(btn => {
    btn.onclick = () => {
      homeSelectedCat = btn.dataset.cat || '';
      homeSelectedSubcat = '';
      renderHomeProducts(true);
    };
  });
}

/* ===== Главная: чипсы подкатегорий (для выбранной категории) ===== */
function renderHomeSubcatChips(cats) {
  const root = document.getElementById('homeSubcatChips');
  if (!root) return;

  if (!homeSelectedCat) {
    root.innerHTML = '';
    root.style.display = 'none';
    return;
  }

  const cat = cats.find(c => c.id === homeSelectedCat);
  if (!cat || !cat.subcategories || !cat.subcategories.length) {
    root.innerHTML = '';
    root.style.display = 'none';
    return;
  }

  root.style.display = '';
  root.innerHTML = `
    <button type="button" class="home-subcat-chip ${homeSelectedSubcat === '' ? 'active' : ''}" data-sub="">Все</button>
    ${cat.subcategories.map(s => `
      <button type="button" class="home-subcat-chip ${homeSelectedSubcat === s.id ? 'active' : ''}" data-sub="${s.id}">${s.name}</button>
    `).join('')}
  `;
  root.querySelectorAll('.home-subcat-chip').forEach(btn => {
    btn.onclick = () => {
      homeSelectedSubcat = btn.dataset.sub || '';
      renderHomeProducts(true);
    };
  });
}

function pickDiverseProducts(prods, limit) {
  const byCat = {};
  prods.forEach(p => {
    const cid = p.categoryId || 'other';
    if (!byCat[cid]) byCat[cid] = [];
    byCat[cid].push(p);
  });

  const result = [];
  const catIds = Object.keys(byCat);
  let i = 0;
  while (result.length < limit && catIds.some(cid => byCat[cid].length > i)) {
    for (const cid of catIds) {
      if (byCat[cid][i] && result.length < limit) {
        result.push(byCat[cid][i]);
      }
    }
    i++;
  }
  return result;
}

function renderHomeProductCard(p) {
  const url = (typeof getProductUrl === 'function')
    ? getProductUrl(p)
    : `product.html?prod=${encodeURIComponent(p.id)}`;
  const priceLabel = (p.productType === 'stamp' || p.productType === 'seal' || p.productType === 'chip' || p.productType === 'paint')
    ? `от ${(Number(p.basePrice) || 0).toFixed(2)} BYN`
    : 'Рассчитать →';
  return `
    <a class="product-card" href="${url}">
      <div class="product-img">
  ${p.image
    ? `<picture>
         <source srcset="${p.image.replace(/\.(jpe?g|png)$/i, '.webp')}" type="image/webp">
         <img src="${p.image}" alt="${p.name}" loading="lazy">
       </picture>`
    : `<div class="product-img-placeholder">Нет фото</div>`}
</div>
      <div class="product-body">
        <h3>${p.name}</h3>
        <p>${p.description || ''}</p>
        <span class="product-price">${priceLabel}</span>
      </div>
    </a>
  `;
}

/* ===== Калькулятор на главной ===== */
function initCalc() {
  const result = document.getElementById('calcResult');
  if (!result) return;

  const fmtSel   = document.getElementById('calcFormat');
  const colorSel = document.getElementById('calcColor');
  const paperSel = document.getElementById('calcPaper');
  const sidesSel = document.getElementById('calcSides');
  const qtyRange = document.getElementById('calcQtyRange');
  const qtyInput = document.getElementById('calcQty');

  if (!fmtSel || !colorSel || !paperSel || !sidesSel || !qtyRange || !qtyInput) return;

  let lastCalc = null;

  function recalc() {
    const qty = Math.max(1, parseInt(qtyInput.value) || 1);
    const params = {
      format:       fmtSel.value,
      qty,
      isColor:      colorSel.value === 'color',
      paperDensity: paperSel.value,
      doubleSide:   sidesSel.value === '2'
    };
    const r = calculatePrice(params);
    lastCalc = { params, result: r };

    const avgUnit = r.total / qty;
    const showDiscountLabel = qty > 1;
    const totalLabel = `Итого: ${r.total} BYN${showDiscountLabel ? ' <span style="color:#16a34a">(с учетом скидки!)</span>' : ''}`;

    result.innerHTML = `
      <p>Цена за 1 изделие: <b>${avgUnit.toFixed(2)} BYN</b></p>
      <p class="total">${totalLabel}</p>
    `;
  }

  qtyRange.addEventListener('input', () => {
    qtyInput.value = qtyRange.value;
    recalc();
  });
  qtyInput.addEventListener('input', () => {
    let v = Math.max(1, parseInt(qtyInput.value) || 1);
    qtyRange.value = Math.min(1000, v);
    recalc();
  });
  qtyInput.addEventListener('change', () => {
    let v = Math.max(1, parseInt(qtyInput.value) || 1);
    qtyInput.value = v;
    qtyRange.value = Math.min(1000, v);
    recalc();
  });

  fmtSel.addEventListener('change', recalc);
  colorSel.addEventListener('change', recalc);
  paperSel.addEventListener('change', recalc);
  sidesSel.addEventListener('change', recalc);

  recalc();
  window.__getLastCalc = () => lastCalc;
}

/* ===== Защита от ботов ===== */
function honeypotTriggered() {
  const hp = document.getElementById('hpField');
  return hp && hp.value.trim() !== '';
}

function getTurnstileToken() {
  const tokenInput = document.querySelector('input[name="cf-turnstile-response"]');
  return tokenInput ? tokenInput.value : '';
}

function validateForm() {
  if (honeypotTriggered()) return 'SPAM';

  // Согласие на обработку персональных данных (Закон РБ № 99-З)
  const consent = document.getElementById('pdConsent');
  if (consent && !consent.checked) {
    return 'Пожалуйста, подтвердите согласие на обработку персональных данных';
  }

  if (!getTurnstileToken()) return 'Подтвердите, что вы не робот';
  return null;
}

function registerSubmit() {
  localStorage.setItem('bm_last_submit', String(Date.now()));
}

/* ===== Отправка заявки ===== */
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

function initOrder() {
  const status = document.getElementById('orderStatus');
  if (!status) return;

  const btnTg = document.getElementById('sendTelegram');
  const btnEmail = document.getElementById('sendEmail');
  const btnViber = document.getElementById('sendViber');
  if (!btnTg || !btnEmail || !btnViber) return;

  btnTg.addEventListener('click', async () => {
    const lc = window.__getLastCalc ? window.__getLastCalc() : null;
    if (!lc) return;
    const err = validateForm();
    if (err === 'SPAM') { status.textContent = 'Заявка отправлена'; return; }
    if (err) { status.textContent = err; return; }

    const name = document.getElementById('orderName').value || '—';
    const phone = document.getElementById('orderPhone').value || '—';
    const comment = document.getElementById('orderComment').value || '';
    const p = lc.params, r = lc.result;

    const text = `🆕 Заявка Бренд Медиа плюс
Имя: ${name}
Телефон: ${phone}
Формат листа: ${p.format}
Тираж: ${p.qty}
Печать: ${p.isColor ? 'Цветная' : 'Ч/Б'}
Бумага плотность: ${p.paperDensity} г/м²
Стороны печати: ${p.doubleSide ? '2' : '1'}
Итого: ${r.total} BYN
Комментарий: ${comment}`;

    try {
      const { ok, data } = await sendOrderToServer({
        name, phone, comment,
        turnstile: getTurnstileToken(),
        hp: document.getElementById('hpField').value,
        text
      });
      if (ok) { status.textContent = 'Заявка отправлена в Telegram ✅'; registerSubmit(); }
      else status.textContent = 'Ошибка: ' + ((data && data.error) || 'не удалось отправить');
    } catch (e) {
      status.textContent = 'Сеть недоступна';
    }
  });

  btnEmail.addEventListener('click', () => {
    const lc = window.__getLastCalc ? window.__getLastCalc() : null;
    if (!lc) return;
    const err = validateForm();
    if (err === 'SPAM') { status.textContent = 'Заявка отправлена'; return; }
    if (err) { status.textContent = err; return; }
    const s = DB.getSettings();
    const name = document.getElementById('orderName').value || '';
    const phone = document.getElementById('orderPhone').value || '';
    const p = lc.params, r = lc.result;
    const subject = encodeURIComponent('Заявка Бренд Медиа плюс');
    const body = encodeURIComponent(
      `Имя: ${name}\nТелефон: ${phone}\nФормат: ${p.format}\nТираж: ${p.qty}\nПечать: ${p.isColor ? 'Цвет' : 'Ч/Б'}\nБумага: ${p.paperDensity}\nИтого: ${r.total} BYN`
    );
    window.location.href = `mailto:${s.email}?subject=${subject}&body=${body}`;
    status.textContent = 'Открыт почтовый клиент ✉️';
    registerSubmit();
  });

  btnViber.addEventListener('click', () => {
    const lc = window.__getLastCalc ? window.__getLastCalc() : null;
    if (!lc) return;
    const err = validateForm();
    if (err === 'SPAM') { status.textContent = 'Заявка отправлена'; return; }
    if (err) { status.textContent = err; return; }
    const s = DB.getSettings();
    if (!s.viberPhone) { status.textContent = 'Viber не настроен'; return; }
    window.location.href = `viber://chat?number=${encodeURIComponent(s.viberPhone)}`;
    status.textContent = 'Открывается Viber';
    registerSubmit();
  });
}