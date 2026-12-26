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
    // WebP для главной картинки (если есть)
  const mainImg = document.getElementById('mainImg');
  const mainPh = document.getElementById('mainImgPlaceholder');
  if (mainImg && p.image) {
    const webpSrc = p.image.replace(/\.(jpe?g|png)$/i, '.webp');
    if (webpSrc !== p.image) {
      mainImg.onerror = function() {
        this.onerror = null;
        this.src = p.image;
      };
      mainImg.src = webpSrc;
    } else {
      mainImg.src = p.image;
    }
    mainImg.style.display = 'block';
    if (mainPh) mainPh.style.display = 'none';
  }
  document.title = p.name + ' — Бренд Медиа плюс';

  const fmtSel   = document.getElementById('printFormat');
  const colorSel = document.getElementById('printColor');
  const sidesSel = document.getElementById('printSides');
  const paperSel = document.getElementById('printPaper');
  const qtyRange = document.getElementById('printQtyRange');
  const qtyInput = document.getElementById('printQty');
  const stickyValue = document.getElementById('stickyPriceValue');

  qtyRange.oninput = () => { qtyInput.value = qtyRange.value; recalc(); };
  qtyInput.oninput = () => { let v = Math.max(1, parseInt(qtyInput.value) || 1); qtyRange.value = v; recalc(); };
  qtyInput.onchange = () => { let v = Math.max(1, parseInt(qtyInput.value) || 1); qtyInput.value = v; qtyRange.value = v; recalc(); };
  [fmtSel, colorSel, sidesSel, paperSel].forEach(el => el.onchange = recalc);

  function recalc() {
    const qty = Math.max(1, parseInt(qtyInput.value) || 1);
    const format = fmtSel.value;
    const isColor = colorSel.value === 'color';
    const doubleSide = sidesSel.value === '2';
    const paperDensity = paperSel.value;

    let calcFormat = format;
    if (format === 'A3' && isColor) calcFormat = 'SRA3';

    const r = calculatePrice({ format: calcFormat, qty, isColor, paperDensity, doubleSide });

    let total = r.total;
    if (format === 'A3' && isColor) total = total * 0.5;

    const unitPriceRow = document.getElementById('unitPriceRow');
    if (unitPriceRow) unitPriceRow.style.display = qty > 1 ? '' : 'none';

    if (qty > 1) {
      const avgUnit = total / qty;
      const unitEl = document.getElementById('unitPrice');
      if (unitEl) unitEl.textContent = avgUnit.toFixed(2) + ' BYN';
      const totalEl = document.getElementById('totalPrice');
      if (totalEl) totalEl.innerHTML = `${total.toFixed(2)} BYN <span style="color:#16a34a;font-weight:600">(с учетом скидки!)</span>`;
    } else {
      const totalEl = document.getElementById('totalPrice');
      if (totalEl) totalEl.textContent = total.toFixed(2) + ' BYN';
    }

    lastCalc = { qty, format, color: colorSel.value, sides: sidesSel.value, paper: paperDensity, total, unitPrice: qty > 1 ? total / qty : total };
    if (stickyValue) stickyValue.textContent = total.toFixed(2) + ' BYN';
  }

  let lastCalc = null;
  recalc();

  const orderForm = document.getElementById('orderForm');
  document.getElementById('orderBtn').onclick = () => {
    orderForm.style.display = 'flex';
    orderForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  function buildText() {
    if (!lastCalc) recalc();
    const { absUrl } = orderCommonHelpers;
    const qty = lastCalc ? lastCalc.qty : 1;
    const total = lastCalc ? lastCalc.total : 0;
    const format = lastCalc ? lastCalc.format : '—';
    const color = lastCalc ? lastCalc.color : '—';
    const sides = lastCalc ? lastCalc.sides : '—';
    const paper = lastCalc ? lastCalc.paper : '—';
    const productImg = absUrl(p.image);
    return `🆕 Заявка Бренд Медиа плюс (Распечатка/копия)\nТовар: ${p.name}\nФормат: ${format}\nЦветность: ${color === 'color' ? 'Цветная' : 'Ч/Б'}\nСтороны: ${sides}\nБумага: ${paper} г/м²\nКоличество: ${qty}\nИтого: ${total.toFixed(2)} BYN\n\n— — — Картинки — — —\nТовар: ${productImg || '—'}`;
  }

  initOrderCommon({
    getText: () => buildText(),
    getEmailSubject: () => 'Заявка: ' + p.name
  });
});