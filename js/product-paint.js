document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(location.search);
  const prodId = params.get('prod');
  const all = DB.getProducts();
  const cats = DB.getCategories();

  let current = all.find(x => x.id === prodId);
  if (!current) {
    document.getElementById('prodTitle').textContent = 'Товар не найден';
    document.getElementById('breadcrumbs').innerHTML = '<a href="index.html">Главная</a> / Не найдено';
    return;
  }

  const siblings = all.filter(x => x.productType === 'paint');
  const titleEl = document.getElementById('prodTitle');
  const descEl  = document.getElementById('prodDesc');
  const imgEl   = document.getElementById('mainImg');
  const phEl    = document.getElementById('mainImgPlaceholder');
  const paintRoot = document.getElementById('paintVariants');

  let mainImgBadge = null;
  (function ensureMainImgBadge() {
    const parent = imgEl && imgEl.parentElement;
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
      mainImgBadge.style.background = (current.imageBadge && current.imageBadge.color) || '#dc2626';
      mainImgBadge.classList.add('show');
    } else {
      mainImgBadge.classList.remove('show');
    }
  }

    function setMainImage(src) {
    if (src) {
      const webpSrc = src.replace(/\.(jpe?g|png)$/i, '.webp');
      if (webpSrc !== src) {
        imgEl.onerror = function() {
          this.onerror = null;
          this.src = src;
        };
        imgEl.src = webpSrc;
      } else {
        imgEl.src = src;
      }
      imgEl.style.display = 'block';
      phEl.style.display = 'none';
    } else {
      imgEl.style.display = 'none';
      phEl.style.display = 'block';
    }
  }

  function renderInfo() {
    const c = cats.find(x => x.id === current.categoryId);
    if (c) {
      document.getElementById('breadcrumbs').innerHTML = `<a href="index.html">Главная</a> / <a href="category.html?cat=${esc(c.id)}">${esc(c.name)}</a> / <span>${esc(current.name)}</span>`;
    } else {
      document.getElementById('breadcrumbs').innerHTML = `<a href="index.html">Главная</a> / <span>${esc(current.name)}</span>`;
    }
    titleEl.textContent = current.name;
    descEl.textContent = current.description || '';
    document.title = current.name + ' — Бренд Медиа плюс';
    setMainImage(current.image);
  }

  function renderPaints() {
    paintRoot.innerHTML = siblings.map(x => `
      <div class="variant-card ${x.id === current.id ? 'selected' : ''}" data-id="${esc(x.id)}">
        <div class="variant-thumb">${x.image ? `<img src="${esc(x.image)}" alt="${esc(x.name)}">` : '<div class="variant-placeholder">—</div>'}</div>
        <div class="variant-name">${esc(x.name)}<br><b>${(Number(x.basePrice) || 0).toFixed(2)} BYN</b></div>
      </div>
    `).join('');
    paintRoot.querySelectorAll('.variant-card').forEach(card => {
      card.onclick = () => {
        const id = card.dataset.id;
        const next = siblings.find(x => x.id === id);
        if (!next) return;
        current = next;
        history.replaceState(null, '', `product-paint.html?prod=${encodeURIComponent(current.id)}`);
        renderInfo();
        renderPaints();
        doCalc();
      };
    });
  }

  let lastCalc = null;
  const calcResult = document.getElementById('calcResult');
  const qtyInput   = document.getElementById('calcQty');
  const stickyValue = document.getElementById('stickyPriceValue');

  function doCalc() {
    const qty = Math.max(1, parseInt(qtyInput.value) || 1);
    const unit = Number(current.basePrice) || 0;
    const total = unit * qty;
    lastCalc = { qty, current, unit, total };

    updateMainBadge(total);

    calcResult.innerHTML = `
      <p><b>Краска:</b> ${esc(current.name)}</p>
      <p>Цена за 1 шт: <b>${unit.toFixed(2)} BYN</b></p>
      <p class="total">Итого: ${total.toFixed(2)} BYN</p>
    `;
    if (stickyValue) stickyValue.textContent = total.toFixed(2) + ' BYN';
  }

  qtyInput.addEventListener('input', doCalc);
  qtyInput.addEventListener('change', doCalc);

  renderInfo();
  renderPaints();
  doCalc();

  function buildText() {
    if (!lastCalc) doCalc();
    const { absUrl } = orderCommonHelpers;
    const qty = lastCalc ? lastCalc.qty : 1;
    const unit = lastCalc ? lastCalc.unit : 0;
    const total = lastCalc ? lastCalc.total : 0;
    const productImg = absUrl(current.image);
    return `🆕 Заявка Бренд Медиа плюс (Штемпельная краска)\nТовар: ${current.name}\nКоличество: ${qty}\nЦена за 1 шт: ${unit.toFixed(2)} BYN\nИтого: ${total.toFixed(2)} BYN\n\n— — — Картинки — — —\nТовар: ${productImg || '—'}`;
  }

  initOrderCommon({
    getText: () => buildText(),
    getEmailSubject: () => 'Заявка: ' + current.name
  });
});