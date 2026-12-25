document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(location.search);
  const catId = params.get('cat');
  const cats = DB.getCategories();
  const cat = cats.find(c => c.id === catId);

  const titleEl = document.getElementById('catTitle');
  const crumbs  = document.getElementById('breadcrumbs');
  const chips   = document.getElementById('subcatChips');
  const root    = document.getElementById('productsRoot');
  const shapeBlock = document.getElementById('shapeFilterBlock');
  const shapeIconsRoot = document.getElementById('shapeFilterIcons');

  if (!titleEl || !crumbs || !chips || !root) return;

  if (!cat) {
    titleEl.textContent = 'Категория не найдена';
    root.innerHTML = '<p>Вернитесь в <a href="index.html">каталог</a>.</p>';
    if (shapeBlock) shapeBlock.style.display = 'none';
    return;
  }

  crumbs.innerHTML = `<a href="index.html">Главная</a> / <span>${cat.name}</span>`;
  titleEl.textContent = cat.name;

  const SHAPE_ICONS = {
    all: `<svg viewBox="0 0 24 24"><path d="M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z"/></svg>`,
    rect: `<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="1.5"/></svg>`,
    square: `<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="1.5"/></svg>`,
    oval: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="6"/></svg>`,
    tri: `<svg viewBox="0 0 24 24"><path d="M12 4 L21 20 L3 20 Z"/></svg>`,
    round: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>`
  };

  const state = {
    sub: '',
    shape: ''
  };

  chips.innerHTML = `
    <button class="chip active" data-sub="">Все</button>
    ${cat.subcategories.map(s =>
      `<button class="chip" data-sub="${s.id}">${s.name}</button>`
    ).join('')}
  `;
  chips.querySelectorAll('.chip').forEach(ch => {
    ch.onclick = () => {
      chips.querySelectorAll('.chip').forEach(x => x.classList.remove('active'));
      ch.classList.add('active');
      state.sub = ch.dataset.sub;
      state.shape = '';
      if (shapeIconsRoot) {
        shapeIconsRoot.querySelectorAll('.shape-icon-btn').forEach(b => {
          b.classList.toggle('active', b.dataset.shape === '');
        });
      }
      renderProducts();
    };
  });

  function getCatalogShapes() {
    const catalog = DB.getStampCatalog();
    return (catalog && catalog.shapes) ? catalog.shapes : [];
  }

  function productHasShape(p, shapeId) {
    if (!shapeId) return true;
    const bodies = p.bodies || [];
    return bodies.some(b => b.shapeId === shapeId);
  }

  function renderShapeFilter() {
    if (!shapeBlock || !shapeIconsRoot) return;
    const shapes = getCatalogShapes();
    if (!shapes.length) {
      shapeBlock.style.display = 'none';
      return;
    }

    const allProducts = DB.getProducts().filter(p => p.categoryId === cat.id);
    const hasAnyShape = allProducts.some(p => (p.bodies || []).some(b => b.shapeId));
    if (!hasAnyShape) {
      shapeBlock.style.display = 'none';
      return;
    }

    shapeBlock.style.display = '';

    const usedShapeIds = new Set();
    allProducts.forEach(p => {
      (p.bodies || []).forEach(b => { if (b.shapeId) usedShapeIds.add(b.shapeId); });
    });

    const visibleShapes = shapes.filter(s => usedShapeIds.has(s.id));
    if (!visibleShapes.length) {
      shapeBlock.style.display = 'none';
      return;
    }

    shapeIconsRoot.innerHTML = `
      <button type="button" class="shape-icon-btn ${state.shape === '' ? 'active' : ''}" data-shape="" title="Все формы">${SHAPE_ICONS.all}</button>
      ${visibleShapes.map(s => `
        <button type="button" class="shape-icon-btn ${state.shape === s.id ? 'active' : ''}" data-shape="${s.id}" title="${s.name}">${SHAPE_ICONS[s.id] || SHAPE_ICONS.rect}</button>
      `).join('')}
    `;
    shapeIconsRoot.querySelectorAll('.shape-icon-btn').forEach(btn => {
      btn.onclick = () => {
        state.shape = btn.dataset.shape;
        shapeIconsRoot.querySelectorAll('.shape-icon-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderProducts();
      };
    });
  }

  function renderProducts() {
    const prods = DB.getProducts().filter(p => {
      if (p.categoryId !== cat.id) return false;
      if (state.sub && p.subcategoryId !== state.sub) return false;
      if (state.shape && !productHasShape(p, state.shape)) return false;
      return true;
    });

    if (!prods.length) {
      root.innerHTML = '<p>В этой подкатегории пока нет товаров.</p>';
      return;
    }

    root.innerHTML = prods.map(p => {
      const url = typeof getProductUrl === 'function'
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
    }).join('');
  }

  renderShapeFilter();

  // Если #productsRoot уже сгенерирован PHP — не перерисовываем при первой загрузке
  if (root.children.length === 0) {
    renderProducts();
  }
});