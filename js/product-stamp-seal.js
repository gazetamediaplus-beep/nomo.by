/* ============================================================
 * product-stamp-seal.js
 * Объединённая логика для штампов (product-stamp.html) и печатей (product-seal.html).
 *
 * Различия (3 строки):
 *   1. Заголовок первой комплектации ('Штамп в сборе' vs 'Печать в сборе')
 *   2. kitLabel в doCalc() при kit === 'full'
 *   3. Заголовок в buildText()
 *
 * Всё остальное — идентично.
 *
 * Тип берётся из window.__PRODUCT_TYPE__ ('stamp' или 'seal').
 * Устанавливается в HTML перед подключением этого скрипта:
 *   <script>window.__PRODUCT_TYPE__ = 'stamp';</script>
 *   <script src="js/product-stamp-seal.js"></script>
 * ============================================================ */

document.addEventListener('DOMContentLoaded', () => {
  const PRODUCT_TYPE = window.__PRODUCT_TYPE__ === 'seal' ? 'seal' : 'stamp';
  const LABEL_FULL = PRODUCT_TYPE === 'seal' ? 'Печать в сборе' : 'Штамп в сборе';
  const LABEL_TITLE = PRODUCT_TYPE === 'seal' ? 'Печать' : 'Штамп';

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
    `<a href="index.html">Главная</a> /
     ${cat ? `<a href="category.html?cat=${esc(cat.id)}">${esc(cat.name)}</a> /` : ''}
     <span>${esc(p.name)}</span>`;
  document.getElementById('prodTitle').textContent = p.name;
  document.getElementById('prodDesc').textContent = p.description || '';
  document.title = p.name + ' — Бренд Медиа плюс';

  const badgeColor = (p.imageBadge && p.imageBadge.color) || '#dc2626';

  const catalog = DB.getStampCatalog();
  const catalogColors = Array.isArray(catalog.colors) && catalog.colors.length
    ? catalog.colors
    : [
        { id: 'black', name: 'Чёрный', hex: '#0f172a' },
        { id: 'blue', name: 'Синий', hex: '#2563eb' },
        { id: 'red', name: 'Красный', hex: '#dc2626' },
        { id: 'green', name: 'Зелёный', hex: '#16a34a' },
        { id: 'transparent', name: 'Бесцветный', hex: '#e2e8f0' }
      ];

  function enrichBody(b) {
    let merged = { ...b, cliches: Array.isArray(b.cliches) ? b.cliches : [] };
    if (b.catalogItemId) {
      const catItem = catalog.items.find(i => i.id === b.catalogItemId);
      if (catItem) {
        const brand = catalog.brands.find(x => x.id === catItem.brandId);
        const shape = catalog.shapes.find(x => x.id === catItem.shapeId);
        merged = {
          ...merged,
          name: catItem.name,
          brandId: catItem.brandId,
          brandName: brand ? brand.name : '',
          shapeId: catItem.shapeId,
          shapeName: shape ? shape.name : '',
          size: catItem.size || merged.size || '',
          sizeCliche: catItem.sizeCliche || '',
          purpose: catItem.purpose || merged.purpose || '',
          image: catItem.imageStamp || merged.image || '',
          images: (catItem.images && typeof catItem.images === 'object') ? { ...catItem.images } : {},
          priceKit: catItem.priceKit || 0,
          priceBody: catItem.priceBody || 0,
          priceCliche: catItem.priceCliche || 0,
          hasCliche: catItem.hasCliche !== false,
          pads: Array.isArray(catItem.pads) ? catItem.pads.map(pd => ({ ...pd })) : []
        };
      }
    }
    if (!Array.isArray(merged.pads)) merged.pads = [];
    if (!merged.images || typeof merged.images !== 'object') merged.images = {};

    const groupKey = b.shareClichesGroup;
    if (groupKey && p.sharedClichesGroups && p.sharedClichesGroups[groupKey]) {
      const group = p.sharedClichesGroups[groupKey];
      const groupCliches = Array.isArray(group.cliches) ? group.cliches : [];
      const sameDesign = !!group.sameDesignDifferentPrice;

      merged.cliches = groupCliches.map(c => {
        const copy = { ...c };
        if (sameDesign) {
          const bodyPrice = Number(merged.priceCliche) || 0;
          const bodySize  = merged.sizeCliche || '';
          copy.price = bodyPrice > 0 ? bodyPrice : (Number(copy.price) || 0);
          copy.size  = bodySize || copy.size || '';
        } else {
          if ((copy.price == null || Number(copy.price) === 0) && merged.priceCliche) {
            copy.price = Number(merged.priceCliche) || 0;
          }
        }
        return copy;
      });
      merged.shareClichesGroup = groupKey;
      merged.shareClichesGroupName = group.name || groupKey;
      merged.shareClichesSameDesign = sameDesign;
    }

    return merged;
  }

  const bodies = (p.bodies || []).map(enrichBody);

  function availableColorsForBody(body) {
    if (!body || !body.images) return [];
    return catalogColors.filter(c => body.images[c.id] && String(body.images[c.id]).trim() !== '');
  }

  function getBodyImageForColor(body, colorId) {
    if (!body) return '';
    if (colorId && body.images && body.images[colorId]) return body.images[colorId];
    // Fallback: первая доступная картинка по цветам
    if (body.images) {
      const firstColor = catalogColors.find(c => body.images[c.id] && String(body.images[c.id]).trim() !== '');
      if (firstColor) return body.images[firstColor.id];
    }
    return body.image || '';
  }

  const state = {
    kit: 'full',
    bodyId: bodies[0] ? (bodies[0].catalogItemId || bodies[0].id) : null,
    bodyColor: null,
    bodyColors: {},
    clicheId: null,
    padId: null
  };

  function pickDefaultColor(body) {
    const colors = availableColorsForBody(body);
    return colors[0] ? colors[0].id : null;
  }
  function pickDefaultPad(body) {
    if (!body || !Array.isArray(body.pads)) return null;
    const available = body.pads.filter(pd => pd.available !== false);
    return available[0] ? available[0].id : null;
  }

  if (bodies[0]) {
    if (Array.isArray(bodies[0].cliches) && bodies[0].cliches.length) {
      state.clicheId = bodies[0].cliches[0].id;
    }
    state.bodyColor = pickDefaultColor(bodies[0]);
    const firstBodyId = bodies[0].catalogItemId || bodies[0].id;
    if (state.bodyColor) {
      state.bodyColors[firstBodyId] = state.bodyColor;
    }
    state.padId = pickDefaultPad(bodies[0]);
  }

  const mainImg = document.getElementById('mainImg');
  const mainPh  = document.getElementById('mainImgPlaceholder');
  const subRoot = document.getElementById('subImages');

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

  function updateMainBadge(unitPrice) {
    if (!mainImgBadge) return;
    const v = Number(unitPrice) || 0;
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
      mainImg.dataset.src = src;
      mainImg.style.display = 'block';
      mainPh.style.display = 'none';
    } else {
      mainImg.style.display = 'none';
      mainPh.style.display = 'block';
    }
    const isClicheKit = state.kit === 'cliche' || state.kit === 'cliche_pad';
    mainImg.classList.toggle('zoomable', isClicheKit);
  }

  function setSubImages(list) {
    if (!list.length) { subRoot.innerHTML = ''; return; }
    subRoot.innerHTML = list.map(item => `
      <div class="sub-img-wrap"><img src="${item.src}" alt="${item.alt || ''}" class="zoomable" data-src="${item.src}"></div>
    `).join('');
    subRoot.querySelectorAll('img').forEach(imgEl => {
      imgEl.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openClicheGallery();
      });
    });
  }

  function currentBody() {
    return bodies.find(b => (b.catalogItemId || b.id) === state.bodyId) || null;
  }
  function currentColorName() {
    if (!state.bodyColor) return '';
    const c = catalogColors.find(x => x.id === state.bodyColor);
    return c ? c.name : '';
  }
  function findClicheAnywhere(clicheId) {
    if (!clicheId) return null;

    const body = currentBody();
    if (body) {
      const found = (body.cliches || []).find(c => c.id === clicheId);
      if (found) return { cliche: found, body };
    }

    for (const b of bodies) {
      const found = (b.cliches || []).find(c => c.id === clicheId);
      if (found) return { cliche: found, body: b };
    }

    return null;
  }
  function currentCliche() {
    const found = findClicheAnywhere(state.clicheId);
    return found ? found.cliche : null;
  }
  function currentPad() {
    const body = currentBody();
    if (!body || !Array.isArray(body.pads)) return null;
    return body.pads.find(pd => pd.id === state.padId) || null;
  }
  function clichePriceOf(c) {
    if (!c) return 0;
    if (c.price != null && Number(c.price) > 0) return Number(c.price) || 0;
    if (c.priceAdd != null && Number(c.priceAdd) > 0) return Number(c.priceAdd) || 0;
    const found = findClicheAnywhere(c.id);
    if (found && found.body && found.body.priceCliche) return Number(found.body.priceCliche) || 0;
    return 0;
  }
  function clichePriceForBody(c, body) {
    if (!c) return 0;
    if (c.price != null && Number(c.price) > 0) return Number(c.price) || 0;
    if (c.priceAdd != null && Number(c.priceAdd) > 0) return Number(c.priceAdd) || 0;
    if (body && body.priceCliche) return Number(body.priceCliche) || 0;
    return clichePriceOf(c);
  }
  function padPriceOf(pad) {
    if (!pad) return 0;
    return Number(pad.price) || 0;
  }
  function padImageOf(pad) {
    if (!pad) return '';
    return pad.image || '';
  }

  function openClicheGallery() {
    const body = currentBody();
    if (!body) return;
    const cliches = (body.cliches || []).filter(c => c.image);
    if (!cliches.length) return;

    const items = cliches.map(c => ({
      src: c.image,
      alt: c.name,
      clicheId: c.id
    }));

    const startIdx = Math.max(0, cliches.findIndex(c => c.id === state.clicheId));

    if (typeof window.openLightboxGallery === 'function') {
      window.openLightboxGallery(items, {
        startIndex: startIdx,
        onSelect: (item) => {
          state.clicheId = item.clicheId;
          renderClichesForBody();
          updateImages();
          doCalc();
        }
      });
    }
  }

  function updateImages() {
    const body = currentBody();
    const found = findClicheAnywhere(state.clicheId);
    const cliche = found ? found.cliche : null;
    const pad = currentPad();

    const bodySrc   = getBodyImageForColor(body, state.bodyColor);
    const clicheSrc = cliche && cliche.image ? cliche.image : '';
    const padSrc    = padImageOf(pad);

    let mainSrc = '';
    const subs = [];
    switch (state.kit) {
      case 'full':
        mainSrc = bodySrc || p.image || '';
        if (clicheSrc) subs.push({ src: clicheSrc, alt: cliche ? cliche.name : 'Клише' });
        break;
      case 'body':
        mainSrc = bodySrc || p.image || '';
        break;
      case 'pad':
        mainSrc = padSrc || p.image || '';
        break;
      case 'cliche':
        mainSrc = clicheSrc || p.image || '';
        break;
      case 'cliche_pad':
        mainSrc = clicheSrc || p.image || '';
        if (padSrc) subs.push({ src: padSrc, alt: 'Подушка' });
        break;
    }
    setMainImage(mainSrc);
    setSubImages(subs);
  }

  const kits = [
    { id: 'full', name: LABEL_FULL + ' (оснастка + клише)' },
    { id: 'body', name: 'Только оснастка (с подушкой)' },
    { id: 'pad',  name: 'Только сменная подушка' },
    { id: 'cliche', name: 'Только клише' },
    { id: 'cliche_pad', name: 'Клише + подушка' }
  ];
  const kitRoot = document.getElementById('kitVariants');
  kitRoot.innerHTML = kits.map(k => `
    <div class="variant-card ${k.id === state.kit ? 'selected' : ''}" data-id="${esc(k.id)}">
      <div class="variant-name" style="padding:8px 4px;font-size:12px">${esc(k.name)}</div>
    </div>
  `).join('');

  kitRoot.querySelectorAll('.variant-card').forEach(card => {
    card.onclick = () => {
      kitRoot.querySelectorAll('.variant-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      state.kit = card.dataset.id;
      applyKitVisibility();
      renderClichesForBody();
      renderPadsForBody();
      renderBodies();
      updateImages();
      doCalc();

      let targetBlock = null;
      if (state.kit === 'cliche' || state.kit === 'cliche_pad') {
        targetBlock = document.getElementById('clicheBlock');
      } else if (state.kit === 'pad') {
        targetBlock = document.getElementById('padBlock');
      } else if (state.kit === 'body') {
        targetBlock = document.getElementById('bodyBlock');
      }
      if (targetBlock) {
        setTimeout(() => {
          targetBlock.scrollIntoView({ behavior: 'smooth', block: 'start' });
          targetBlock.classList.add('highlight');
          setTimeout(() => targetBlock.classList.remove('highlight'), 1300);
        }, 50);
      }
    };
  });

  function applyKitVisibility() {
    const showBody   = bodies.length > 1;
    const showCliche = state.kit === 'full' || state.kit === 'cliche' || state.kit === 'cliche_pad';
    const showPad    = state.kit === 'pad'  || state.kit === 'cliche_pad';

    document.getElementById('bodyBlock').style.display   = showBody   ? '' : 'none';
    document.getElementById('kitBlock').style.display    = '';
    document.getElementById('clicheBlock').style.display = showCliche ? '' : 'none';
    document.getElementById('padBlock').style.display    = showPad    ? '' : 'none';
  }

  function renderBodyColors() {
    const block = document.getElementById('bodyColorBlock');
    const root  = document.getElementById('bodyColorVariants');
    if (!block || !root) return;
    const body = currentBody();
    if (!body || !body.images) {
      block.style.display = 'none';
      root.innerHTML = '';
      return;
    }

    block.style.display = '';
    root.innerHTML = `
      <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;width:100%;">
        Цвета для выбранной оснастки (серые — недоступны):
      </div>
      ${catalogColors.map(c => {
        const hasImage = body.images[c.id] && String(body.images[c.id]).trim() !== '';
        const isSelected = c.id === state.bodyColor && hasImage;
        const cls = hasImage
          ? `color-pick-btn ${isSelected ? 'selected' : ''}`
          : 'color-pick-btn color-pick-btn--disabled';
        const title = hasImage ? '' : ` title="Цвет «${esc(c.name)}» недоступен для этой оснастки"`;
        return `
          <button type="button" class="${cls}" data-color-id="${esc(c.id)}" ${hasImage ? '' : 'disabled'}${esc(title)}>
            <span class="color-pick-dot" style="background:${esc(c.hex)}"></span>
            ${esc(c.name)}
          </button>
        `;
      }).join('')}
    `;

    root.querySelectorAll('.color-pick-btn:not([disabled])').forEach(btn => {
      btn.onclick = () => {
        state.bodyColor = btn.dataset.colorId;
        const body = currentBody();
        if (body) {
          const bodyId = body.catalogItemId || body.id;
          state.bodyColors[bodyId] = state.bodyColor;
        }
        renderBodyColors();
        renderBodies();
        updateImages();
        doCalc();
      };
    });
  }

  function shouldShowBodyBadge() {
    return state.kit === 'full' || state.kit === 'body';
  }

  const bodiesRoot = document.getElementById('bodyVariants');
  function renderBodies() {
    if (!bodiesRoot) return;
    if (!bodies.length) {
      bodiesRoot.innerHTML = '<p class="muted">Оснастки не указаны.</p>';
      return;
    }
    const showBadge = shouldShowBodyBadge();
    bodiesRoot.innerHTML = bodies.map(b => {
      const priceBody = Number(b.priceBody || 0);
      const badgeHtml = (showBadge && priceBody > 0)
        ? `<span class="variant-price-badge" style="background:${badgeColor}">${priceBody.toFixed(2)} BYN</span>`
        : '';

      const bodyId = b.catalogItemId || b.id;
      const bodyColors = availableColorsForBody(b);
      const isCurrentBody = bodyId === state.bodyId;
      const colorForBody = isCurrentBody
        ? state.bodyColor
        : (state.bodyColors[bodyId] || (bodyColors[0] ? bodyColors[0].id : null));
      const src = getBodyImageForColor(b, colorForBody);

      const groupTag = b.shareClichesGroup
        ? `<br><span style="font-size:10px;color:#1e40af">🔗 клише общие</span>`
        : '';
      const sizeSuffix = b.size ? ' (' + b.size + (b.size.includes('мм') ? '' : ' мм') + ')' : '';
      const brandLine = (b.brandName || b.shapeName)
        ? `<br><span style="font-size:10px;color:#64748b">${esc(b.brandName || '')}${esc(b.shapeName ? ' · ' + b.shapeName : '')}</span>`
        : '';
      return `
        <div class="variant-card ${isCurrentBody ? 'selected' : ''}" data-id="${bodyId}">
          <div class="variant-thumb">
            ${badgeHtml}
            ${src ? `<img src="${src}" alt="${esc(b.name)}">` : '<div class="variant-placeholder">—</div>'}
          </div>
          <div class="variant-name">${esc(b.name)}${sizeSuffix}${brandLine}${groupTag}</div>
        </div>
      `;
    }).join('');
    bodiesRoot.querySelectorAll('.variant-card').forEach(card => {
      card.onclick = () => {
        const prevBody = currentBody();

        if (prevBody && state.bodyColor) {
          const prevBodyId = prevBody.catalogItemId || prevBody.id;
          state.bodyColors[prevBodyId] = state.bodyColor;
        }

        state.bodyId = card.dataset.id;
        const nextBody = currentBody();
        const nextBodyId = nextBody ? (nextBody.catalogItemId || nextBody.id) : null;

        const nextColors = availableColorsForBody(nextBody);
        const rememberedColor = nextBodyId ? state.bodyColors[nextBodyId] : null;
        const rememberedStillExists = rememberedColor && nextColors.some(c => c.id === rememberedColor);

        state.bodyColor = rememberedStillExists
          ? rememberedColor
          : (nextColors[0] ? nextColors[0].id : null);

        if (nextBodyId && state.bodyColor) {
          state.bodyColors[nextBodyId] = state.bodyColor;
        }

        state.padId = pickDefaultPad(nextBody);

        const clicheExistsInNext = nextBody && (nextBody.cliches || []).some(c => c.id === state.clicheId);
        if (!clicheExistsInNext) {
          state.clicheId = (nextBody && nextBody.cliches && nextBody.cliches[0]) ? nextBody.cliches[0].id : null;
        }
        renderBodyColors();
        renderBodies();
        renderClichesForBody();
        renderPadsForBody();
        updateImages();
        doCalc();
      };
    });
  }

  function shouldShowPadBadge() {
    return state.kit === 'pad' || state.kit === 'cliche_pad';
  }

  function renderPadsForBody() {
    const root = document.getElementById('padVariants');
    const body = currentBody();
    if (!body) { root.innerHTML = '<p class="muted">Выберите оснастку.</p>'; return; }

    const pads = (body.pads || []).filter(pd => pd.available !== false);
    if (!pads.length) {
      root.innerHTML = '<p class="muted">Для этой оснастки подушки не указаны.</p>';
      return;
    }

    const showBadge = shouldShowPadBadge();
    root.innerHTML = pads.map(pd => {
      const price = Number(pd.price || 0);
      const badgeHtml = (showBadge && price > 0)
        ? `<span class="variant-price-badge" style="background:${badgeColor}">${price.toFixed(2)} BYN</span>`
        : '';
      return `
        <div class="variant-card ${pd.id === state.padId ? 'selected' : ''}" data-id="${esc(pd.id)}">
          <div class="variant-thumb">
            ${badgeHtml}
            ${pd.image
              ? `<img src="${esc(pd.image)}" alt="${pd.colorName}">`
              : '<div class="variant-placeholder">—</div>'}
          </div>
          <div class="variant-name">
            Подушка ${pd.colorName || ''}
          </div>
        </div>
      `;
    }).join('');

    root.querySelectorAll('.variant-card').forEach(card => {
      card.onclick = () => {
        state.padId = card.dataset.id;
        renderPadsForBody();
        updateImages();
        doCalc();
      };
    });
  }

  const CLICHE_PREVIEW_COUNT = 3;

  function shouldShowClicheBadge() {
    return state.kit === 'cliche' || state.kit === 'cliche_pad';
  }

  function clicheCardHtml(c, selected, showBadge, body) {
    const price = clichePriceForBody(c, body);
    const badgeHtml = (showBadge && price > 0)
      ? `<span class="variant-price-badge" style="background:${badgeColor}">${price.toFixed(2)} BYN</span>`
      : '';
    const sizeText = (body && body.sizeCliche) ? body.sizeCliche : (c.size || '');
    const sizeLabel = sizeText ? `Размер клише ${sizeText}${sizeText.includes('мм') ? '' : ' мм'}` : '';
    const sizeHtml = sizeLabel ? `<br><span style="font-size:10px;color:#64748b">${sizeLabel}</span>` : '';
    return `
      <div class="variant-card ${selected ? 'selected' : ''}" data-id="${esc(c.id)}">
        <div class="variant-thumb">
          ${badgeHtml}
          ${c.image ? `<img src="${esc(c.image)}" alt="${esc(c.name)}">` : '<div class="variant-placeholder">—</div>'}
        </div>
        <div class="variant-name">
          ${sizeHtml}
        </div>
      </div>
    `;
  }

  function renderClichesForBody() {
    const root = document.getElementById('clichePreviewRoot');
    const hint = document.getElementById('clicheCountHint');
    if (!root) return;
    const showBadge = shouldShowClicheBadge();

    const body = currentBody();
    if (!body) { root.innerHTML = ''; if (hint) hint.textContent = ''; return; }
    if (body.hasCliche === false) {
      root.innerHTML = '<p class="muted">Для этой оснастки клише недоступно (датер/нумератор).</p>';
      if (hint) hint.textContent = '';
      return;
    }

    const items = (body.cliches || []).map(c => ({ cliche: c, body }));
    if (!items.length) {
      root.innerHTML = '<p class="muted">К этой оснастке в админке ещё не прикреплены клише.</p>';
      if (hint) hint.textContent = '';
      return;
    }
    const preview = items.slice(0, CLICHE_PREVIEW_COUNT);
    root.innerHTML = preview.map(({ cliche: c, body: b }) => clicheCardHtml(c, c.id === state.clicheId, showBadge, b)).join('');
    root.querySelectorAll('.variant-card').forEach(card => {
      card.onclick = () => {
        state.clicheId = card.dataset.id;
        renderClichesForBody();
        updateImages();
        doCalc();
      };
      const imgEl = card.querySelector('img');
      if (imgEl) {
        imgEl.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openClicheGallery();
        });
      }
    });
    if (hint) hint.textContent = items.length > CLICHE_PREVIEW_COUNT ? `Всего: ${items.length} клише` : '';
  }

  const pickerModal = document.getElementById('clichePickerModal');
  const pickerGrid = document.getElementById('clichePickerGrid');
  const openPickerBtn = document.getElementById('openClichePickerBtn');
  const cancelPickerBtn = document.getElementById('clichePickerCancelBtn');

  function getPickerItems() {
    const body = currentBody();
    if (!body || body.hasCliche === false) return [];
    return (body.cliches || []).map(c => ({ cliche: c, body }));
  }

  function openClichePicker() {
    const items = getPickerItems();
    if (!items.length) return;
    const showBadge = shouldShowClicheBadge();
    pickerGrid.innerHTML = items.map(({ cliche: c, body: b }) => {
      const price = clichePriceForBody(c, b);
      const badgeHtml = (showBadge && price > 0)
        ? `<span class="variant-price-badge" style="background:${badgeColor}">${price.toFixed(2)} BYN</span>`
        : '';
      const sizeText = (b && b.sizeCliche) ? b.sizeCliche : (c.size || '');
      const sizeLabel = sizeText ? `Размер клише ${sizeText}${sizeText.includes('мм') ? '' : ' мм'}` : '';
      const sizeHtml = sizeLabel ? `<span style="font-size:10px;color:#64748b">${sizeLabel}</span>` : '';
      return `
        <div class="variant-card ${c.id === state.clicheId ? 'selected' : ''}" data-id="${esc(c.id)}">
          <div class="variant-thumb">
            ${badgeHtml}
            ${c.image ? `<img src="${esc(c.image)}" alt="${esc(c.name)}">` : '<div class="variant-placeholder">—</div>'}
          </div>
          <div class="variant-name">
            ${sizeHtml}
            ${b ? `<br><span style="font-size:10px;color:#94a3b8">Оснастка: ${esc(b.name)}</span>` : ''}
          </div>
        </div>
      `;
    }).join('');
    pickerGrid.querySelectorAll('.variant-card').forEach(card => {
      card.onclick = () => {
        state.clicheId = card.dataset.id;
        pickerModal.style.display = 'none';
        renderClichesForBody();
        updateImages();
        doCalc();
      };
    });
    pickerModal.style.display = 'flex';
  }

  if (openPickerBtn) openPickerBtn.onclick = openClichePicker;
  if (cancelPickerBtn) cancelPickerBtn.onclick = () => { pickerModal.style.display = 'none'; };
  if (pickerModal) pickerModal.addEventListener('click', (e) => { if (e.target === pickerModal) pickerModal.style.display = 'none'; });

  mainImg.addEventListener('click', (e) => {
    const isClicheKit = state.kit === 'cliche' || state.kit === 'cliche_pad';
    if (!isClicheKit) return;
    if (!mainImg.classList.contains('zoomable')) return;
    e.preventDefault();
    e.stopPropagation();
    openClicheGallery();
  });

  let lastCalc = null;
  const calcResult = document.getElementById('calcResult');
  const qtyInput   = document.getElementById('calcQty');
  const stickyValue = document.getElementById('stickyPriceValue');

  function doCalc() {
    const qty = Math.max(1, parseInt(qtyInput.value) || 1);
    const body = currentBody();
    const found = findClicheAnywhere(state.clicheId);
    const cliche = found ? found.cliche : null;
    const pad = currentPad();

    const cPrice = cliche ? clichePriceForBody(cliche, body) : 0;
    const bPrice = body ? (Number(body.priceBody) || 0) : 0;
    const bKit   = body ? (Number(body.priceKit) || Number(p.basePrice) || 0) : (Number(p.basePrice) || 0);
    const pPrice = pad ? padPriceOf(pad) : 0;
    const colorName = currentColorName();

    const clicheSizeRaw = (body && body.sizeCliche) ? body.sizeCliche : (cliche && cliche.size ? cliche.size : '');
    const clicheSize = clicheSizeRaw ? `${clicheSizeRaw}${clicheSizeRaw.includes('мм') ? '' : ' мм'}` : '';
    const clicheLabel = clicheSizeRaw ? `Размер клише ${clicheSize}` : (cliche ? cliche.name : '—');

    let unit = 0;
    let kitLabel = '';
    const rows = [];

    switch (state.kit) {
      case 'full':
        unit = bKit;
        kitLabel = LABEL_FULL + ' (оснастка + клише)';
        if (body) {
          rows.push(`Оснастка: <b>${esc(body.name)}</b>${esc(body.size ? ' · ' + body.size : '')}${esc(colorName ? ' · ' + colorName : '')}`);
        }
        if (cliche) {
          rows.push(`Клише: <b>${clicheLabel}</b>${cPrice > 0 ? ' · ' + cPrice.toFixed(2) + ' BYN' : ''}`);
        }
        rows.push(`Цена в сборе: <b>${bKit.toFixed(2)} BYN</b>`);
        break;
      case 'body':
        unit = bPrice;
        kitLabel = 'Только оснастка (с подушкой)';
        if (body) {
          rows.push(`Оснастка: <b>${esc(body.name)}</b>${esc(body.size ? ' · ' + body.size : '')}${esc(colorName ? ' · ' + colorName : '')}`);
        }
        rows.push(`Цена оснастки (с подушкой): <b>${bPrice.toFixed(2)} BYN</b>`);
        break;
      case 'pad':
        unit = pPrice;
        kitLabel = 'Сменная подушка';
        if (pad) {
          rows.push(`Подушка: <b>${pad.colorName || ''}</b>${esc(body && body.size ? ' · ' + body.size : '')} · ${pPrice.toFixed(2)} BYN`);
        } else {
          rows.push('Подушка не выбрана или недоступна.');
        }
        break;
      case 'cliche':
        unit = cPrice;
        kitLabel = 'Клише';
        if (cliche) {
          rows.push(`Клише: <b>${clicheLabel}</b>${cPrice > 0 ? ' · ' + cPrice.toFixed(2) + ' BYN' : ''}`);
        } else {
          rows.push('Клише не выбрано.');
        }
        break;
      case 'cliche_pad':
        unit = cPrice + pPrice;
        kitLabel = 'Клише + подушка';
        if (cliche) {
          rows.push(`Клише: <b>${clicheLabel}</b>${cPrice > 0 ? ' · ' + cPrice.toFixed(2) + ' BYN' : ''}`);
        } else {
          rows.push('Клише не выбрано.');
        }
        if (pad) {
          rows.push(`Подушка: <b>${pad.colorName || ''}</b>${esc(body && body.size ? ' · ' + body.size : '')} · ${pPrice.toFixed(2)} BYN`);
        } else {
          rows.push('Подушка не выбрана или недоступна.');
        }
        break;
    }

    const total = unit * qty;
    lastCalc = { qty, kit: state.kit, kitLabel, body, cliche, pad, unit, total, colorName, clicheLabel, clicheSize };

    updateMainBadge(unit);

    calcResult.innerHTML = `
      <p><b>Комплектация:</b> ${kitLabel}</p>
      ${rows.map(r => `<p>${r}</p>`).join('')}
      <p class="total">Итого: ${total.toFixed(2)} BYN</p>
    `;

    if (stickyValue) stickyValue.textContent = total.toFixed(2) + ' BYN';
  }

  qtyInput.addEventListener('input', doCalc);
  qtyInput.addEventListener('change', doCalc);

  applyKitVisibility();
  renderBodyColors();
  renderBodies();
  renderClichesForBody();
  renderPadsForBody();
  updateImages();
  doCalc();

  function buildText() {
    if (!lastCalc) doCalc();
    const { absUrl } = orderCommonHelpers;
    const body = currentBody();
    const found = findClicheAnywhere(state.clicheId);
    const cliche = found ? found.cliche : null;
    const pad = currentPad();

    const qty = lastCalc ? lastCalc.qty : 1;
    const unit = lastCalc ? lastCalc.unit : 0;
    const total = lastCalc ? lastCalc.total : 0;
    const kitLabel = lastCalc ? lastCalc.kitLabel : '—';
    const clicheLabel = (lastCalc && lastCalc.clicheLabel) ? lastCalc.clicheLabel : (cliche ? cliche.name : '—');
    const clicheSize = (lastCalc && lastCalc.clicheSize) ? lastCalc.clicheSize : (cliche && cliche.size ? cliche.size : '—');
    const padLabel = pad ? (pad.colorName || '') : '—';
    const colorName = currentColorName();

    const productImg = absUrl(p.image);
    const bodyImg    = absUrl(getBodyImageForColor(body, state.bodyColor));
    const clicheImg  = cliche ? absUrl(cliche.image) : '';
    const padImg     = absUrl(pad ? pad.image : '');

    const groupLine = body && body.shareClichesGroup && body.shareClichesGroupName
      ? `Группа клише: ${body.shareClichesGroupName}${body.shareClichesSameDesign ? ' (один дизайн, разная цена)' : ''}\n`
      : '';

    return `🆕 Заявка Бренд Медиа плюс (${LABEL_TITLE})
Товар: ${p.name}
Комплектация: ${kitLabel}
Оснастка: ${body ? body.name : '—'}${body && body.size ? ' · ' + body.size : ''}${colorName ? ' · цвет: ' + colorName : ''}
${groupLine}Подушка: ${padLabel}${pad && pad.price ? ' · ' + Number(pad.price).toFixed(2) + ' BYN' : ''}
Клише: ${clicheLabel}${clicheSize !== '—' ? ' · размер ' + clicheSize : ''}
Количество: ${qty}
Цена за 1 шт: ${unit.toFixed(2)} BYN
Итого: ${total.toFixed(2)} BYN

— — — Картинки — — —
Товар: ${productImg || '—'}
Оснастка: ${bodyImg || '—'}
Клише: ${clicheImg || '—'}
Подушка: ${padImg || '—'}`;
  }

  initOrderCommon({
    getText: () => buildText(),
    getEmailSubject: () => 'Заявка: ' + p.name
  });
});