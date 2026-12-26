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
      mainImg.dataset.src = src;
      mainImg.style.display = 'block';
      mainPh.style.display = 'none';
    } else {
      mainImg.style.display = 'none';
      mainPh.style.display = 'block';
    }
  }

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

  const cutCostLabel = document.getElementById('bookletCutCostLabel');
  if (cutCostLabel) {
    const cc = Number(CALC_CONFIG.cutCost) || 0;
    cutCostLabel.textContent = cc.toFixed(2);
  }

  const paperSel = document.getElementById('bookletPaper');
  const papers = p.paperOptions || ['130', '170', '250'];
  paperSel.innerHTML = papers.map(d => `<option value="${d}">${d} г/м²</option>`).join('');

  const formatSel = document.getElementById('bookletFormat');
  if (p.format && ['A6', 'A5', 'A4'].includes(p.format)) formatSel.value = p.format;

  const foldSel = document.getElementById('bookletFolds');
  const allowedFolds = p.foldsOptions || [1, 2];
  foldSel.innerHTML = allowedFolds.map(f => `<option value="${f}">${f} сгиб${f === 2 ? 'а' : ''} (евробуклет)</option>`).join('');

  function updateBookletImage() {
    const folds = parseInt(foldSel.value) || 1;
    let src = '';
    if (folds === 1 && p.imageFolds1) src = p.imageFolds1;
    else if (folds === 2 && p.imageFolds2) src = p.imageFolds2;
    else src = p.image || '';
    setMainImage(src);
  }

  const schemeRoot = document.getElementById('bookletScheme');
  const FORMATS = {
    A6: { parent: 'A5', label: 'A6 (из A5)' },
    A5: { parent: 'A4', label: 'A5 (из A4)' },
    A4: { parent: 'A3', label: 'A4 (из A3)' }
  };

  function schemeSvg(format, folds) {
    const f = FORMATS[format] || FORMATS.A5;
    const sheetW = 320, sheetH = 180;
    const parts = folds === 2 ? 3 : 2;
    const partW = sheetW / parts;
    let partFills = '';
    for (let i = 0; i < parts; i++) {
      const x = i * partW;
      const fill = (i % 2 === 0) ? '#f1f5f9' : '#e2e8f0';
      partFills += `<rect x="${x}" y="0" width="${partW}" height="${sheetH}" fill="${fill}"/>`;
    }
    let foldLines = '';
    for (let i = 1; i < parts; i++) {
      const x = i * partW;
      foldLines += `<line x1="${x}" y1="0" x2="${x}" y2="${sheetH}" stroke="#2563eb" stroke-width="2" stroke-dasharray="8 6"/>`;
    }
    let partLabels = '';
    for (let i = 0; i < parts; i++) {
      const cx = i * partW + partW / 2;
      const label = parts === 3 ? `Полоса ${i + 1}` : `Стр. ${i + 1}`;
      partLabels += `<text x="${cx}" y="${sheetH / 2 + 4}" text-anchor="middle" font-size="13" fill="#334155" font-family="Segoe UI, Arial, sans-serif" font-weight="600">${label}</text>`;
    }
    const resultLabel = `Готовое изделие: ${format} · ${folds} сгиб${folds === 2 ? 'а' : ''}`;
    return `
      <div class="scheme-wrap">
        <svg viewBox="0 0 ${sheetW} ${sheetH + 48}" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Схема буклета ${format}, ${folds} сгиб">
          ${partFills}
          <rect x="1" y="1" width="${sheetW - 2}" height="${sheetH - 2}" fill="none" stroke="#94a3b8" stroke-width="2"/>
          ${foldLines}
          ${partLabels}
          <text x="${sheetW / 2}" y="22" text-anchor="middle" font-size="12" fill="#1e40af" font-weight="700" font-family="Segoe UI, Arial, sans-serif">${resultLabel}</text>
          <text x="${sheetW / 2}" y="${sheetH + 26}" text-anchor="middle" font-size="12" fill="#475569" font-family="Segoe UI, Arial, sans-serif">Лист ${f.parent} — печать на SRA3</text>
        </svg>
      </div>
    `;
  }

  function renderScheme() {
    const format = formatSel.value || 'A5';
    const folds = parseInt(foldSel.value) || 1;
    schemeRoot.innerHTML = schemeSvg(format, folds);
  }

  formatSel.onchange = () => { renderScheme(); recalc(); };
  foldSel.onchange = () => { renderScheme(); updateBookletImage(); recalc(); };

  const qtyRange = document.getElementById('bookletQtyRange');
  const qtyInput = document.getElementById('bookletQty');
  const cutCheckbox = document.getElementById('bookletCut');
  qtyRange.value = 50;
  qtyInput.value = 50;

  const calcResult = document.getElementById('calcResult');
  const stickyValue = document.getElementById('stickyPriceValue');
  let lastCalc = null;

  function recalc() {
    const qty = Math.max(1, parseInt(qtyInput.value) || 1);
    const format = formatSel.value || 'A5';
    const folds = parseInt(foldSel.value) || 1;
    const parent = FORMATS[format] ? FORMATS[format].parent : 'A4';
    const r = calculatePrintPrice({
      qty,
      format: parent,
      isColor: true,
      paperDensity: paperSel.value,
      doubleSide: true,
      cut: cutCheckbox.checked,
      folds
    });

    lastCalc = {
      qty,
      format,
      parent,
      folds,
      paper: paperSel.value,
      cut: cutCheckbox.checked,
      sheets: r.sheets,
      total: r.total,
      breakdown: r.breakdown
    };

    updateMainBadge(r.total);

    calcResult.innerHTML = `
      ${r.breakdown.map(b => `<p>${b}</p>`).join('')}
      <p>Формат в сложенном виде: <b>${format}</b> (из ${parent}), сгибов: <b>${folds}</b></p>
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
  paperSel.onchange = recalc;
  cutCheckbox.onchange = recalc;

  renderScheme();
  updateBookletImage();
  recalc();

  document.getElementById('orderForm').style.display = 'flex';

  function buildText() {
    if (!lastCalc) recalc();
    const { absUrl } = orderCommonHelpers;
    const qty = lastCalc ? lastCalc.qty : 1;
    const format = lastCalc ? lastCalc.format : '—';
    const parent = lastCalc ? lastCalc.parent : '—';
    const folds = lastCalc ? lastCalc.folds : 0;
    const paper = lastCalc ? lastCalc.paper : '—';
    const cut = lastCalc ? lastCalc.cut : false;
    const sheets = lastCalc ? lastCalc.sheets : 0;
    const total = lastCalc ? lastCalc.total : 0;
    const productImg = absUrl(p.image);
    return `🆕 Заявка Бренд Медиа плюс (Буклеты)
Товар: ${p.name}
Формат в сложенном виде: ${format} (из ${parent})
Сгибов: ${folds}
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