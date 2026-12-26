/* ============================================================
 * search.js — поиск по подстроке (товары + категории + info.html)
 * ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('siteSearchInput');
  const results = document.getElementById('siteSearchResults');
  if (!input || !results) return;

  let debounceTimer = null;
  let activeIndex = -1;
  let currentResults = [];

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalize(s) {
    return String(s || '').toLowerCase().trim();
  }

  function buildIndex() {
    const products = (typeof DB !== 'undefined' && DB.getProducts) ? DB.getProducts() : [];
    const categories = (typeof DB !== 'undefined' && DB.getCategories) ? DB.getCategories() : [];

    const items = [];

    // Товары
    products.forEach(p => {
      const url = (typeof getProductUrl === 'function')
        ? getProductUrl(p)
        : `product.php?type=${encodeURIComponent(p.productType || 'card')}&prod=${encodeURIComponent(p.id)}`;
      const cat = categories.find(c => c.id === p.categoryId);
      items.push({
        type: 'product',
        title: p.name || 'Товар',
        subtitle: cat ? cat.name : '',
        search: normalize((p.name || '') + ' ' + (p.description || '') + ' ' + (cat ? cat.name : '')),
        url
      });
    });

    // Категории
    categories.forEach(c => {
      items.push({
        type: 'category',
        title: c.name || 'Категория',
        subtitle: 'Категория',
        search: normalize(c.name || ''),
        url: `category.html?cat=${encodeURIComponent(c.id)}`
      });
    });

    // === Статические разделы info.html ===
    const infoSections = [
      {
        title: 'Как заправить штемпельную подушку краской',
        subtitle: 'Полезная информация',
        keywords: 'заправить подушку краска штемпель инструкция восстановить',
        url: 'info.html#refill'
      },
      {
        title: 'Образец заявки на изготовление штемпельной продукции',
        subtitle: 'Полезная информация',
        keywords: 'заявка образец изготовление печать штамп клише бланк',
        url: 'info.html#zayavka'
      },
      {
        title: 'Уничтожение печати: процедура и образец акта',
        subtitle: 'Полезная информация',
        keywords: 'уничтожить печать акт комиссия износ реорганизация утилизация',
        url: 'info.html#unichtozhenie'
      }
    ];
    infoSections.forEach(s => {
      items.push({
        type: 'info',
        title: s.title,
        subtitle: s.subtitle,
        search: normalize(s.keywords + ' ' + s.title + ' ' + s.subtitle),
        url: s.url
      });
    });

    return items;
  }

  let INDEX = buildIndex();

  function search(query) {
    const q = normalize(query);
    if (!q) return [];
    const words = q.split(/\s+/).filter(Boolean);
    return INDEX
      .filter(item => words.every(w => item.search.includes(w)))
      .slice(0, 10);
  }

  function renderResults(items, query) {
    activeIndex = -1;
    currentResults = items;

    if (!query.trim()) {
      results.innerHTML = '';
      results.classList.remove('show');
      return;
    }

    if (!items.length) {
      results.innerHTML = '<div class="search-empty">Ничего не найдено</div>';
      results.classList.add('show');
      return;
    }

    results.innerHTML = items.map((item, i) => {
      const icon = item.type === 'category' ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h6l2 2h10v11H3z"/></svg>'
                 : item.type === 'info'     ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14v16H7a2 2 0 0 1-2-2zM5 17a2 2 0 0 1 2-2h12"/></svg>'
                 : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/></svg>';
      return `
      <a href="${escapeHtml(item.url)}" class="search-result" data-index="${i}">
        <span class="search-result-icon">${icon}</span>
        <span class="search-result-body">
          <span class="search-result-title">${highlight(item.title, query)}</span>
          ${item.subtitle ? `<span class="search-result-subtitle">${escapeHtml(item.subtitle)}</span>` : ''}
        </span>
      </a>
      `;
    }).join('');
    results.classList.add('show');
  }

  function highlight(text, query) {
    const safe = escapeHtml(text);
    const q = query.trim();
    if (!q) return safe;
    const lower = safe.toLowerCase();
    const qLower = escapeHtml(q).toLowerCase();
    const idx = lower.indexOf(qLower);
    if (idx < 0) return safe;
    return safe.slice(0, idx) +
      '<mark>' + safe.slice(idx, idx + q.length) + '</mark>' +
      safe.slice(idx + q.length);
  }

  function updateActive() {
    results.querySelectorAll('.search-result').forEach((el, i) => {
      el.classList.toggle('active', i === activeIndex);
    });
  }

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const items = search(input.value);
      renderResults(items, input.value);
    }, 150);
  });

  input.addEventListener('focus', () => {
    if (input.value.trim()) {
      const items = search(input.value);
      renderResults(items, input.value);
    }
  });

  input.addEventListener('keydown', (e) => {
    if (!results.classList.contains('show')) return;
    const count = currentResults.length;
    if (!count) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % count;
      updateActive();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + count) % count;
      updateActive();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && currentResults[activeIndex]) {
        window.location.href = currentResults[activeIndex].url;
      }
    } else if (e.key === 'Escape') {
      results.classList.remove('show');
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.site-search')) {
      results.classList.remove('show');
    }
  });

  window.__rebuildSearchIndex = () => { INDEX = buildIndex(); };
});