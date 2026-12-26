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

  const variants = p.photoVariants || [];
  const papers   = p.photoPapers   || [];
  const finishes = p.photoFinishes || [];

  if (!variants.length) {
    document.getElementById('photoVariants').innerHTML = '<p class="muted">В админке не заданы типы фото.</p>';
    document.getElementById('calcResult').innerHTML = '<p>Нечего рассчитывать.</p>';
    return;
  }

  const state = {
    variantId: variants[0].id,
    paperId: papers[0] ? papers[0].id : null,
    finishId: finishes[0] ? finishes[0].id : null,
    qty: 10
  };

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

  const varRoot = document.getElementById('photoVariants');
  function renderVariants() {
    varRoot.innerHTML = variants.map(v => `
      <div class="variant-card ${v.id === state.variantId ? 'selected' : ''}" data-id="${esc(v.id)}">
        <div class="variant-thumb">${v.image ? `<img src="${esc(v.image)}" alt="${esc(v.name)}">` : '<div class="variant-placeholder">—</div>'}</div>
        <div class="variant-name">${esc(v.name)}<br><b>${(Number(v.priceAdd) || 0).toFixed(2)} BYN</b></div>
      </div>
    `).join('');
    varRoot.querySelectorAll('.variant-card').forEach(card => {
      card.onclick = () => { state.variantId = card.dataset.id; renderVariants(); doCalc(); };
    });
  }

  const paperSel  = document.getElementById('photoPaper');
  const finishSel = document.getElementById('photoFinish');

  paperSel.innerHTML = papers.length
    ? papers.map(v => `<option value="${esc(v.id)}">${esc(v.name)}${Number(v.priceAdd) > 0 ? ' (+' + Number(v.priceAdd).toFixed(2) + ' BYN)' : ''}</option>`).join('')
    : '<option value="">— нет —</option>';
  finishSel.innerHTML = finishes.length
    ? finishes.map(v => `<option value="${esc(v.id)}">${esc(v.name)}${Number(v.priceAdd) > 0 ? ' (+' + Number(v.priceAdd).toFixed(2) + ' BYN)' : ''}</option>`).join('')
    : '<option value="">— нет —</option>';

  paperSel.onchange  = () => { state.paperId  = paperSel.value || null;  doCalc(); };
  finishSel.onchange = () => { state.finishId = finishSel.value || null; doCalc(); };

  const qtyRange = document.getElementById('photoQtyRange');
  const qtyInput = document.getElementById('photoQty');
  qtyRange.value = state.qty;
  qtyInput.value = state.qty;

  qtyRange.oninput = () => {
    qtyInput.value = qtyRange.value;
    state.qty = Math.max(1, parseInt(qtyRange.value) || 1);
    doCalc();
  };
  qtyInput.oninput = () => {
    let v = Math.max(1, parseInt(qtyInput.value) || 1);
    qtyRange.value = Math.min(500, v);
    state.qty = v;
    doCalc();
  };
  qtyInput.onchange = () => {
    let v = Math.max(1, parseInt(qtyInput.value) || 1);
    qtyInput.value = v;
    qtyRange.value = Math.min(500, v);
    state.qty = v;
    doCalc();
  };

  let lastCalc = null;
  const calcResult = document.getElementById('calcResult');
  const stickyValue = document.getElementById('stickyPriceValue');

  function doCalc() {
    const v = currentVariant();
    setMainImage(v.image);
    const paper  = papers.find(x => x.id === state.paperId) || null;
    const finish = finishes.find(x => x.id === state.finishId) || null;

    const r = calculatePhotoPrice({
      qty: state.qty,
      variantPrice: v ? Number(v.priceAdd || 0) : 0,
      paperPrice:   paper   ? Number(paper.priceAdd   || 0) : 0,
      finishPrice:  finish  ? Number(finish.priceAdd  || 0) : 0
    });

    const hasDiscount = r.discountPercent > 0;
    lastCalc = { qty: state.qty, variantName: v ? v.name : '—', paperName: paper ? paper.name : '—', finishName: finish ? finish.name : '—', total: r.total, discountPercent: r.discountPercent };

    updateMainBadge(r.total);

    const discountBadge = hasDiscount ? ` <span style="color:#16a34a;font-weight:600">(с учетом скидки!)</span>` : '';
    calcResult.innerHTML = `
      <p><b>Тип:</b> ${esc(v ? v.name : '—')}</p>
      <p><b>Плотность:</b> ${esc(paper ? paper.name : '—')}</p>
      <p><b>Бумага:</b> ${esc(finish ? finish.name : '—')}</p>
      <p><b>Количество:</b> ${state.qty} шт</p>
      <p class="total">Итого: ${r.total.toFixed(2)} BYN${discountBadge}</p>
    `;
    if (stickyValue) stickyValue.textContent = r.total.toFixed(2) + ' BYN';
  }

  renderVariants();
  doCalc();

  document.getElementById('orderForm').style.display = 'flex';

  function buildText() {
    if (!lastCalc) doCalc();
    const { absUrl } = orderCommonHelpers;
    const v = currentVariant();
    const qty = lastCalc ? lastCalc.qty : state.qty;
    const variantName = lastCalc ? lastCalc.variantName : '—';
    const paperName = lastCalc ? lastCalc.paperName : '—';
    const finishName = lastCalc ? lastCalc.finishName : '—';
    const total = lastCalc ? lastCalc.total : 0;
    const productImg = absUrl(p.image);
    const variantImg = absUrl(v ? v.image : '');
    return `🆕 Заявка Бренд Медиа плюс (Фотографии)\nТовар: ${p.name}\nТип: ${variantName}\nПлотность: ${paperName}\nБумага: ${finishName}\nКоличество: ${qty}\nИтого: ${total.toFixed(2)} BYN\n\n— — — Картинки — — —\nТовар: ${productImg || '—'}\nТип фото: ${variantImg || '—'}`;
  }

  initOrderCommon({
    getText: () => buildText(),
    getEmailSubject: () => 'Заявка: ' + p.name
  });
});