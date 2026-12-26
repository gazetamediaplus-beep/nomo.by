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

  const paperSel = document.getElementById('brochurePaper');
  const papers = p.paperOptions || ['130', '170', '250'];
  paperSel.innerHTML = papers.map(d => `<option value="${d}">${d} г/м²</option>`).join('');

  const stapleCheckbox = document.getElementById('brochureStaple');
  const staplePrice = (p.stapleCost != null) ? Number(p.stapleCost) : (Number(CALC_CONFIG.stapleCost) || 9);
  const stapleLabel = document.getElementById('staplePriceLabel');
  if (stapleLabel) stapleLabel.textContent = staplePrice.toFixed(2);
  if (p.stapleAllowed === false) { stapleCheckbox.checked = false; stapleCheckbox.disabled = true; }

  const qtyRange = document.getElementById('brochureQtyRange');
  const qtyInput = document.getElementById('brochureQty');
  qtyRange.value = 10;
  qtyInput.value = 10;

  const calcResult = document.getElementById('calcResult');
  const stickyValue = document.getElementById('stickyPriceValue');
  let lastCalc = null;

  function recalc() {
    const qty = Math.max(1, parseInt(qtyInput.value) || 1);
    const pages = Math.max(4, parseInt(document.getElementById('brochurePages').value) || 4);
    const sheetsPerCopy = Math.ceil(pages / 4);
    const totalSheets = sheetsPerCopy * qty;

    const r = calculatePrintPrice({ qty: totalSheets, format: 'SRA3', isColor: true, paperDensity: paperSel.value, doubleSide: true, cut: false, folds: 0 });
    const stapleCost = stapleCheckbox.checked ? staplePrice : 0;
    const total = roundCommercial(r.total + stapleCost);

    lastCalc = { qty, pages, sheetsPerCopy, totalSheets, paper: paperSel.value, staple: stapleCheckbox.checked, stapleCost, printTotal: r.total, total };

    updateMainBadge(total);

    calcResult.innerHTML = `
      <p><b>Брошюра A4, ${pages} стр.</b></p>
      <p>Печатных листов SRA3 на 1 экз.: <b>${sheetsPerCopy}</b> (${pages} стр. / 4 полосы на лист)</p>
      <p>Всего листов SRA3: <b>${totalSheets}</b></p>
      <p>Печать SRA3: <b>${r.total.toFixed(2)} BYN</b></p>
      ${stapleCheckbox.checked ? `<p>Скрепка: <b>${stapleCost.toFixed(2)} BYN</b></p>` : ''}
      <p>Цена за 1 экз.: <b>${(total / qty).toFixed(2)} BYN</b></p>
      <p class="total">Итого: ${total.toFixed(2)} BYN</p>
    `;
    if (stickyValue) stickyValue.textContent = total.toFixed(2) + ' BYN';
  }

  qtyRange.oninput = () => { qtyInput.value = qtyRange.value; recalc(); };
  qtyInput.oninput = () => { let v = Math.max(1, parseInt(qtyInput.value) || 1); qtyRange.value = Math.min(500, v); recalc(); };
  qtyInput.onchange = () => { let v = Math.max(1, parseInt(qtyInput.value) || 1); qtyInput.value = v; qtyRange.value = Math.min(500, v); recalc(); };
  paperSel.onchange = recalc;
  document.getElementById('brochurePages').onchange = recalc;
  stapleCheckbox.onchange = recalc;

  recalc();

  document.getElementById('orderForm').style.display = 'flex';

  function buildText() {
    if (!lastCalc) recalc();
    const { absUrl } = orderCommonHelpers;
    const qty = lastCalc ? lastCalc.qty : 1;
    const pages = lastCalc ? lastCalc.pages : 0;
    const sheetsPerCopy = lastCalc ? lastCalc.sheetsPerCopy : 0;
    const paper = lastCalc ? lastCalc.paper : '—';
    const staple = lastCalc ? lastCalc.staple : false;
    const printTotal = lastCalc ? lastCalc.printTotal : 0;
    const total = lastCalc ? lastCalc.total : 0;
    const productImg = absUrl(p.image);
    return `🆕 Заявка Бренд Медиа плюс (Многополосные брошюры)\nТовар: ${p.name}\nФормат: A4 (210×297), портретная\nСтраниц: ${pages} (кратно 4)\nЛистов SRA3 на 1 экз.: ${sheetsPerCopy}\nБумага: ${paper} г/м²\nСкрепка: ${staple ? 'да' : 'нет'}\nТираж: ${qty}\nПечать SRA3: ${printTotal.toFixed(2)} BYN\nИтого: ${total.toFixed(2)} BYN\n\n— — — Картинки — — —\nТовар: ${productImg || '—'}`;
  }

  initOrderCommon({
    getText: () => buildText(),
    getEmailSubject: () => 'Заявка: ' + p.name
  });
});