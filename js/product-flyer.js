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

  if (p.image) setMainImage(p.image);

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

  const cutCostLabel = document.getElementById('flyerCutCostLabel');
  if (cutCostLabel) {
    const cc = Number(CALC_CONFIG.cutCost) || 0;
    cutCostLabel.textContent = cc.toFixed(2);
  }

  const paperSel = document.getElementById('flyerPaper');
  const papers = p.paperOptions || ['130', '170', '250'];
  paperSel.innerHTML = papers.map(d => `<option value="${d}">${d} г/м²</option>`).join('');

  const fmtSel = document.getElementById('flyerFormat');
  if (p.format) fmtSel.value = p.format;

  const qtyRange = document.getElementById('flyerQtyRange');
  const qtyInput = document.getElementById('flyerQty');
  const cutCheckbox = document.getElementById('flyerCut');
  const state = { qty: 10 };
  qtyRange.value = state.qty;
  qtyInput.value = state.qty;

  const calcResult = document.getElementById('calcResult');
  const stickyValue = document.getElementById('stickyPriceValue');
  let lastCalc = null;

  function recalc() {
    const qty = Math.max(1, parseInt(qtyInput.value) || 1);
    const r = calculatePrintPrice({
      qty,
      format: fmtSel.value,
      isColor: true,
      paperDensity: paperSel.value,
      doubleSide: document.getElementById('flyerColor').value === 'color',
      cut: cutCheckbox.checked,
      folds: 0
    });

    lastCalc = {
      qty,
      format: fmtSel.value,
      color: document.getElementById('flyerColor').value,
      paper: paperSel.value,
      cut: cutCheckbox.checked,
      sheets: r.sheets,
      total: r.total,
      breakdown: r.breakdown
    };

    updateMainBadge(r.total);

    calcResult.innerHTML = `
      ${r.breakdown.map(b => `<p>${b}</p>`).join('')}
      <p>Цена за 1 изделие: <b>${r.unitPrice.toFixed(2)} BYN</b></p>
      <p class="total">Итого: ${r.total.toFixed(2)} BYN${r.hasDiscount ? ' <span style="color:#16a34a;font-weight:600">(с учетом скидки!)</span>' : ''}</p>
    `;
    if (stickyValue) stickyValue.textContent = r.total.toFixed(2) + ' BYN';
  }

  qtyRange.oninput = () => { qtyInput.value = qtyRange.value; recalc(); };
  qtyInput.oninput = () => {
    const v = Math.max(1, parseInt(qtyInput.value) || 1);
    qtyRange.value = Math.min(1000, v);
    recalc();
  };
  qtyInput.onchange = () => {
    const v = Math.max(1, parseInt(qtyInput.value) || 1);
    qtyInput.value = v;
    qtyRange.value = Math.min(1000, v);
    recalc();
  };
  fmtSel.onchange = recalc;
  paperSel.onchange = recalc;
  document.getElementById('flyerColor').onchange = recalc;
  cutCheckbox.onchange = recalc;

  recalc();

  document.getElementById('orderForm').style.display = 'flex';

  function buildText() {
    if (!lastCalc) recalc();
    const { absUrl } = orderCommonHelpers;
    const qty = lastCalc ? lastCalc.qty : 1;
    const format = lastCalc ? lastCalc.format : '—';
    const color = lastCalc ? lastCalc.color : '—';
    const paper = lastCalc ? lastCalc.paper : '—';
    const cut = lastCalc ? lastCalc.cut : false;
    const sheets = lastCalc ? lastCalc.sheets : 0;
    const total = lastCalc ? lastCalc.total : 0;
    const productImg = absUrl(p.image);
    return `🆕 Заявка Бренд Медиа плюс (Листовки)
Товар: ${p.name}
Формат: ${format}
Цветность: ${color === 'color' ? '4+4 (двухст.)' : '4+0 (одност.)'}
Бумага: ${paper} г/м²
Резка: ${cut ? 'да' : 'нет'}
Тираж: ${qty}
Листов SRA3: ${sheets}
Итого: ${total.toFixed(2)} BYN

— — — Картинки — — —
Товар: ${productImg || '—'}`;
  }

  initOrderCommon({
    getText: () => buildText(),
    getEmailSubject: () => 'Заявка: ' + p.name
  });
});