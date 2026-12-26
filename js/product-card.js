document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(location.search);
  const prodId = params.get('prod');
  const prods = DB.getProducts();
  const cats  = DB.getCategories();
  const p = prods.find(x => x.id === prodId);

  if (!p) {
    document.getElementById('prodTitle').textContent = 'Товар не найден';
    document.getElementById('breadcrumbs').innerHTML = '<a href="index.html">Главная</a> / Не найдено';
    return;
  }

  const cat = cats.find(c => c.id === p.categoryId);
  document.getElementById('breadcrumbs').innerHTML =
    `<a href="index.html">Главная</a> / ${cat ? `<a href="category.html?cat=${esc(cat.id)}">${esc(cat.name)}</a> /` : ''}<span>${esc(p.name)}</span>`;
  document.getElementById('prodTitle').textContent = p.name;
  document.getElementById('prodDesc').textContent = p.description || '';
  document.title = p.name + ' — Бренд Медиа плюс';

  const badgeColor = (p.imageBadge && p.imageBadge.color) || '#dc2626';

  const variants = p.cardVariants || [];
  const qtyTiers = CARD_QTY_TIERS || [24, 48, 96, 192, 288, 384, 480, 576, 672, 768, 864, 960];

  if (!variants.length) {
    document.getElementById('cardVariants').innerHTML = '<p class="muted">В админке не заданы варианты визиток.</p>';
    document.getElementById('cardQtyGrid').innerHTML = '';
    document.getElementById('calcResult').innerHTML = '<p>Нечего рассчитывать.</p>';
    return;
  }

  const state = { variantId: variants[0].id, qty: qtyTiers[0] };

  const mainImg = document.getElementById('mainImg');
  const mainPh  = document.getElementById('mainImgPlaceholder');

  let mainImgBadge = null;
  (function ensureMainImgBadge() {
    const parent = mainImg && mainImg.parentElement;
    if (!parent) return;
    mainImgBadge = document.getElementById('mainImgBadge');
    if (!mainImgBadge) {
      mainImgBadge = document.createElement('span');
      mainImgBadge.id = 'mainImgBadge';
      mainImgBadge.className = 'main-img-badge';
      parent.appendChild(mainImgBadge);
    }
  })();

  function updateMainBadge(price) {
    if (!mainImgBadge) return;
    const v = Number(price) || 0;
    if (v > 0) {
      mainImgBadge.textContent = v.toFixed(2) + ' BYN';
      mainImgBadge.style.background = badgeColor;
      mainImgBadge.classList.add('show');
    } else {
      mainImgBadge.classList.remove('show');
    }
  }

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
  function currentVariant() { return variants.find(v => v.id === state.variantId) || variants[0]; }

  function groupByPaper(list) {
    const groups = {};
    list.forEach(v => {
      const key = (v.paper || 'Без названия') + ' ' + (v.density || '');
      if (!groups[key]) groups[key] = { paper: v.paper, density: v.density, items: [] };
      groups[key].items.push(v);
    });
    return Object.values(groups);
  }

  const varRoot = document.getElementById('cardVariants');
  function renderVariants() {
    const groups = groupByPaper(variants);
    varRoot.innerHTML = groups.map(g => `
      <div class="variant-group">
        <div class="variant-group-title">${esc(g.paper || '')} ${esc(g.density ? g.density + ' г/м²' : '')}</div>
        <div class="variant-group-items">
          ${g.items.map(v => `<div class="variant-chip ${v.id === state.variantId ? 'selected' : ''}" data-id="${esc(v.id)}"><div class="variant-chip-name">${esc(v.name)}</div></div>`).join('')}
        </div>
      </div>
    `).join('');
    varRoot.querySelectorAll('.variant-chip').forEach(chip => {
      chip.onclick = () => { state.variantId = chip.dataset.id; renderVariants(); doCalc(); };
    });
  }

  const qtyRoot = document.getElementById('cardQtyGrid');
  function renderQty() {
    qtyRoot.innerHTML = qtyTiers.map(q => `<button class="qty-btn ${q === state.qty ? 'selected' : ''}" data-q="${q}">${q} шт</button>`).join('');
    qtyRoot.querySelectorAll('.qty-btn').forEach(btn => {
      btn.onclick = () => { state.qty = Number(btn.dataset.q); renderQty(); doCalc(); };
    });
  }

  let lastCalc = null;
  const calcResult = document.getElementById('calcResult');
  const stickyValue = document.getElementById('stickyPriceValue');

  function doCalc() {
    const v = currentVariant();
    setMainImage(v.image);
    const r = calculateCardPrice(v, state.qty, qtyTiers);
    lastCalc = { variant: v, qty: state.qty, price: r.price, hasDiscount: r.hasDiscount };

    updateMainBadge(r.price);

    calcResult.innerHTML = `
      <p><b>Вариант:</b> ${esc(v.name)}</p>
      <p><b>Тираж:</b> ${state.qty} шт</p>
      <p class="total">Итого: ${r.price.toFixed(2)} BYN${r.hasDiscount ? ' <span style="color:#16a34a;font-weight:600">(с учетом скидки!)</span>' : ''}</p>
    `;
    if (stickyValue) stickyValue.textContent = r.price.toFixed(2) + ' BYN';
  }

  renderVariants();
  renderQty();
  doCalc();

  document.getElementById('orderForm').style.display = 'flex';

  function buildText() {
    if (!lastCalc) doCalc();
    const { absUrl } = orderCommonHelpers;
    const v = currentVariant();
    const qty = lastCalc ? lastCalc.qty : state.qty;
    const price = lastCalc ? lastCalc.price : 0;
    const productImg = absUrl(p.image);
    const variantImg = absUrl(v ? v.image : '');
    return `🆕 Заявка Бренд Медиа плюс (Визитки)\nТовар: ${p.name}\nВариант: ${v ? v.name : '—'}\nТираж: ${qty}\nИтого: ${price.toFixed(2)} BYN\n\n— — — Картинки — — —\nТовар: ${productImg || '—'}\nВариант: ${variantImg || '—'}`;
  }

  initOrderCommon({
    getText: () => buildText(),
    getEmailSubject: () => 'Заявка: ' + p.name
  });
});