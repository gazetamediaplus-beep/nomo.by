/* ============================================================
 * admin.js — полная версия с шагом 8.1
 * (группы клише: режим «Одинаковые клише, но разная стоимость»)
 * ============================================================ */

document.addEventListener('DOMContentLoaded', () => {
  initAuth();
  initTabs();
  renderCategories();
  renderProducts();
  renderPrices();
  initUpload();
  initUniversalUpload();
  loadSettings();
  initSync();
  initCatalog();
  initDirtyTracking();
});

/* ============ SHA-256 на чистом JS ============ */
function sha256Pure(ascii) {
  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words = [];
  const asciiBitLength = ascii.length * 8;

  let hash = sha256Pure.h = sha256Pure.h || [];
  const k = sha256Pure.k = sha256Pure.k || [];
  let primeCounter = k.length;

  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash;
    hash = hash.slice(0, 8);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const temp1 = hash[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & hash[5]) ^ ((~e) & hash[6]))
        + k[i]
        + (w[i] = (i < 16) ? w[i] : (
            w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0
        );
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
        + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += ((b < 16) ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

async function sha256(text) {
  return sha256Pure(text);
}

/* ============ API-ТОКЕН ============ */
function getAdminToken() {
  try { return localStorage.getItem('bm_admin_token') || ''; } catch (e) { return ''; }
}

function apiFetch(url, options) {
  const opts = options ? { ...options } : {};
  opts.headers = opts.headers ? { ...opts.headers } : {};
  const token = getAdminToken();
  if (token) opts.headers['X-Admin-Token'] = token;
  return fetch(url, opts);
}

async function fetchTokenFromServer() {
  try {
    const current = getAdminToken();
    const res = await fetch('api/get-admin-token.php', {
      headers: current ? { 'X-Admin-Token': current } : {}
    });
    if (!res.ok) {
      console.warn('get-admin-token.php →', res.status);
      return false;
    }
    const data = await res.json();
    if (data.ok && data.token) {
      localStorage.setItem('bm_admin_token', data.token);
      return true;
    }
    return false;
  } catch (e) {
    console.warn('fetchTokenFromServer error:', e.message);
    return false;
  }
}

/* ============ АВТОРИЗАЦИЯ ============ */
function initAuth() {
  const loginScreen = document.getElementById('loginScreen');
  const adminApp = document.getElementById('adminApp');

  if (sessionStorage.getItem('bm_admin_auth') === '1') {
    loginScreen.style.display = 'none';
    adminApp.style.display = 'block';
    // Если токен не сохранён — подтянуть с сервера
    if (!getAdminToken()) {
      fetchTokenFromServer();
    }
  } else {
    loginScreen.style.display = 'flex';
    adminApp.style.display = 'none';
  }

  document.getElementById('loginBtn').onclick = async () => {
    const pass = document.getElementById('loginPass').value;
    const err = document.getElementById('loginError');
    err.textContent = '';

    try {
      const res = await fetch('api/check-password.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pass })
      });
      const data = await res.json();
      if (data.ok) {
        sessionStorage.setItem('bm_admin_auth', '1');
        if (data.token) {
          localStorage.setItem('bm_admin_token', data.token);
        }
        loginScreen.style.display = 'none';
        adminApp.style.display = 'block';
        err.textContent = '';
        location.reload();
      } else {
        err.textContent = data.error || 'Неверный пароль';
      }
    } catch (e) {
      err.textContent = 'Ошибка сети: ' + e.message;
    }
  };

  document.getElementById('loginPass').addEventListener('keypress', e => {
    if (e.key === 'Enter') document.getElementById('loginBtn').click();
  });

  document.getElementById('logoutBtn').onclick = (e) => {
    e.preventDefault();
    sessionStorage.removeItem('bm_admin_auth');
    location.reload();
  };
}

function initTabs() {
  document.querySelectorAll('.tab').forEach(t => {
    t.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      document.getElementById('tab-' + t.dataset.tab).classList.add('active');
      if (t.dataset.tab === 'upload') refreshFilesList();
    });
  });
}

/* ============ DIRTY TRACKING ============ */
let productDirty = false;

function markProductDirty() {
  productDirty = true;
  const hint = document.getElementById('dirtyHint');
  if (hint) hint.style.display = '';
}

function resetProductDirty() {
  productDirty = false;
  const hint = document.getElementById('dirtyHint');
  if (hint) hint.style.display = 'none';
}

function initDirtyTracking() {
  const modal = document.getElementById('productModal');
  if (!modal) return;
  modal.addEventListener('input', (e) => {
    if (e.target.closest('#productModal')) markProductDirty();
  });
  modal.addEventListener('change', (e) => {
    if (e.target.closest('#productModal')) markProductDirty();
  });
  modal.addEventListener('click', (e) => {
    if (e.target.closest('#productModal [data-upload-target]')) markProductDirty();
    if (e.target.closest('#productModal [data-del-body]')) markProductDirty();
    if (e.target.closest('#productModal [data-del-cliche]')) markProductDirty();
    if (e.target.closest('#productModal [data-add-cliche-body]')) markProductDirty();
    if (e.target.closest('#productModal [data-del-card]')) markProductDirty();
  });
}

/* ============ СИНХРОНИЗАЦИЯ ============ */
function setSyncStatus(text, ok) {
  const el = document.getElementById('syncStatus');
  if (!el) return;
  el.textContent = text || '';
  el.style.color = ok === false ? '#dc2626' : (ok === true ? '#16a34a' : '#64748b');
}

async function syncProductsToServer() {
  const products = DB.getProducts();
  setSyncStatus('Сохраняю на сервер…');
  try {
    const res = await apiFetch('api/save-products.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ products })
    });
    const data = await res.json();
    if (data.ok) {
      setSyncStatus('Сохранено товаров: ' + data.saved, true);
      return true;
    } else {
      setSyncStatus('Ошибка: ' + (data.error || 'неизвестно'), false);
      return false;
    }
  } catch (e) {
    setSyncStatus('Ошибка сети: ' + e.message, false);
    return false;
  }
}

/* ===== Синхронизация категорий ===== */
function setSyncCategoriesStatus(text, ok) {
  const el = document.getElementById('syncCategoriesStatus');
  if (!el) return;
  el.textContent = text || '';
  el.style.color = ok === false ? '#dc2626' : (ok === true ? '#16a34a' : '#64748b');
}

async function syncCategoriesToServer() {
  const categories = DB.getCategories();
  setSyncCategoriesStatus('Сохраняю категории на сервер…');
  try {
    const res = await apiFetch('api/save-categories.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categories })
    });
    const data = await res.json();
    if (data.ok) {
      setSyncCategoriesStatus('Сохранено категорий: ' + data.saved, true);
      return true;
    } else {
      setSyncCategoriesStatus('Ошибка: ' + (data.error || 'неизвестно'), false);
      return false;
    }
  } catch (e) {
    setSyncCategoriesStatus('Ошибка сети: ' + e.message, false);
    return false;
  }
}

async function syncCategoriesFromServer() {
  try {
    const res = await fetch('api/get-categories.php');
    const data = await res.json();
    if (data.ok && Array.isArray(data.categories) && data.categories.length > 0) {
      const local = localStorage.getItem('bm_categories');
      if (!local) {
        localStorage.setItem('bm_categories', JSON.stringify(data.categories));
        console.log('Категории подтянуты с сервера:', data.categories.length);
      }
    }
  } catch (e) {
    console.warn('Не удалось подтянуть categories.json:', e.message);
  }
}

async function syncFromServer() {
  try {
    const res = await fetch('api/get-products.php');
    const data = await res.json();
    if (data.ok && Array.isArray(data.products) && data.products.length > 0) {
      const local = localStorage.getItem('bm_products');
      if (!local) {
        localStorage.setItem('bm_products', JSON.stringify(data.products));
        console.log('Товары подтянуты с сервера:', data.products.length);
      }
    }
  } catch (e) {
    console.warn('Не удалось подтянуть products.json:', e.message);
  }
}

function initSync() {
  const btnProducts = document.getElementById('syncProductsBtn');
  if (btnProducts) btnProducts.onclick = syncProductsToServer;

  const btnCategories = document.getElementById('syncCategoriesBtn');
  if (btnCategories) btnCategories.onclick = syncCategoriesToServer;

  syncFromServer();
  syncCategoriesFromServer();
}

/* ============ КАТЕГОРИИ ============ */
function renderCategories() {
  const root = document.getElementById('categoriesRoot');
  const cats = DB.getCategories();
  root.innerHTML = '';
  cats.forEach((cat, ci) => {
    const div = document.createElement('div');
    div.className = 'cat-admin';
    div.innerHTML = `
      <div class="cat-admin-head">
        <h3>${cat.name}</h3>
        <div class="cat-actions">
          <button class="btn btn-small" data-act="move-cat-up" data-ci="${ci}" ${ci === 0 ? 'disabled' : ''} title="Вверх">↑</button>
          <button class="btn btn-small" data-act="move-cat-down" data-ci="${ci}" ${ci === cats.length - 1 ? 'disabled' : ''} title="Вниз">↓</button>
          <button class="btn btn-small" data-act="rename-cat" data-ci="${ci}">Переименовать</button>
          <button class="btn btn-danger btn-small" data-act="del-cat" data-ci="${ci}">Удалить</button>
          <button class="btn btn-small" data-act="add-sub" data-ci="${ci}">+ Подкатегория</button>
        </div>
      </div>
      <ul class="sub-list">
                ${cat.subcategories.map((s, si) => `
          <li>
            <span>${s.name}</span>
            <span>
              <button class="btn btn-small" data-act="move-sub-prev-cat" data-ci="${ci}" data-si="${si}" ${ci === 0 ? 'disabled' : ''} title="В предыдущую категорию">←</button>
              <button class="btn btn-small" data-act="move-sub-up" data-ci="${ci}" data-si="${si}" ${si === 0 ? 'disabled' : ''} title="Вверх">↑</button>
              <button class="btn btn-small" data-act="move-sub-down" data-ci="${ci}" data-si="${si}" ${si === cat.subcategories.length - 1 ? 'disabled' : ''} title="Вниз">↓</button>
              <button class="btn btn-small" data-act="move-sub-next-cat" data-ci="${ci}" data-si="${si}" ${ci === cats.length - 1 ? 'disabled' : ''} title="В следующую категорию">→</button>
              <button class="btn btn-small" data-act="rename-sub" data-ci="${ci}" data-si="${si}">✎</button>
              <button class="btn btn-danger btn-small" data-act="del-sub" data-ci="${ci}" data-si="${si}">✕</button>
            </span>
          </li>
        `).join('')}
      </ul>
    `;
    root.appendChild(div);
  });
  const addBtn = document.createElement('button');
  addBtn.className = 'btn';
  addBtn.textContent = '+ Добавить категорию';
  addBtn.onclick = () => {
    const name = prompt('Название категории');
    if (!name) return;
    const cats = DB.getCategories();
    cats.push({ id: 'cat-' + Date.now(), name, subcategories: [] });
    DB.setCategories(cats);
    renderCategories();
  };
  root.appendChild(addBtn);
  root.querySelectorAll('button[data-act]').forEach(b => { b.onclick = () => handleCatAction(b); });
}

function handleCatAction(b) {
  const act = b.dataset.act;
  const ci = parseInt(b.dataset.ci);
  const si = b.dataset.si !== undefined ? parseInt(b.dataset.si) : null;
  const cats = DB.getCategories();

  if (act === 'move-cat-up' && ci > 0) {
    [cats[ci - 1], cats[ci]] = [cats[ci], cats[ci - 1]];
  } else if (act === 'move-cat-down' && ci < cats.length - 1) {
    [cats[ci + 1], cats[ci]] = [cats[ci], cats[ci + 1]];
  } else if (act === 'rename-cat') {
    const n = prompt('Новое название категории', cats[ci].name);
    if (n) cats[ci].name = n;
  } else if (act === 'del-cat') {
    const catId = cats[ci].id;
    const prods = DB.getProducts();
    const count = prods.filter(p => p.categoryId === catId).length;

    if (count > 0) {
      if (!confirm(`В этой категории ${count} товаров.\n\nЕсли удалить категорию — товары останутся без категории (и не будут видны в фильтре).\n\nПродолжить?`)) return;
    } else {
      if (!confirm('Удалить категорию?')) return;
    }
    cats.splice(ci, 1);
  } else if (act === 'add-sub') {
    const n = prompt('Название подкатегории');
    if (n) cats[ci].subcategories.push({ id: 'sub-' + Date.now(), name: n });
  } else if (act === 'move-sub-up' && si > 0) {
    const subs = cats[ci].subcategories;
    [subs[si - 1], subs[si]] = [subs[si], subs[si - 1]];
  } else if (act === 'move-sub-down' && si < cats[ci].subcategories.length - 1) {
    const subs = cats[ci].subcategories;
    [subs[si + 1], subs[si]] = [subs[si], subs[si + 1]];
  } else if (act === 'move-sub-prev-cat' && ci > 0) {
    const subs = cats[ci].subcategories;
    const [sub] = subs.splice(si, 1);
    cats[ci - 1].subcategories.push(sub);
    // Синхронизировать categoryId у товаров этой подкатегории
    const prods = DB.getProducts();
    prods.forEach(p => { if (p.subcategoryId === sub.id) p.categoryId = cats[ci - 1].id; });
    DB.setProducts(prods);
  } else if (act === 'move-sub-next-cat' && ci < cats.length - 1) {
    const subs = cats[ci].subcategories;
    const [sub] = subs.splice(si, 1);
    cats[ci + 1].subcategories.push(sub);
    // Синхронизировать categoryId у товаров этой подкатегории
    const prods = DB.getProducts();
    prods.forEach(p => { if (p.subcategoryId === sub.id) p.categoryId = cats[ci + 1].id; });
    DB.setProducts(prods);
  } else if (act === 'rename-sub') {
    const n = prompt('Новое название', cats[ci].subcategories[si].name);
    if (n) cats[ci].subcategories[si].name = n;
  } else if (act === 'del-sub') {
    const subId = cats[ci].subcategories[si].id;
    const prods = DB.getProducts();
    const count = prods.filter(p => p.subcategoryId === subId).length;
    if (count > 0) {
      if (!confirm(`В этой подкатегории ${count} товаров.\n\nЕсли удалить — они останутся без подкатегории (и не будут видны в фильтре).\n\nПродолжить?`)) return;
    } else {
      if (!confirm('Удалить подкатегорию?')) return;
    }
    cats[ci].subcategories.splice(si, 1);
  }

  DB.setCategories(cats);
  renderCategories();
  renderProducts();
    // Автосинхронизация с сервером (опционально)
  if (['move-sub-prev-cat', 'move-sub-next-cat'].includes(act)) {
    syncCategoriesToServer();
    syncProductsToServer();
  }
}

/* ============ ТОВАРЫ ============ */
const PRODUCT_TYPE_LABELS = {
  stamp: 'Штамп', seal: 'Печать', card: 'Визитки', print: 'Распечатка',
  booklet: 'Буклет', brochure: 'Брошюра', flyer: 'Листовки', chip: 'Чип', paint: 'Краска', photo: 'Фотографии'
};

let productsSortCat = '';
let productsSortDir = 'name-asc';

function renderProducts() {
  const root = document.getElementById('productsRoot');
  const prods = DB.getProducts();
  const cats = DB.getCategories();

  let filtered = productsSortCat
    ? prods.filter(p => p.categoryId === productsSortCat)
    : prods.slice();

  if (productsSortDir === 'name-asc') {
    filtered.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));
  } else if (productsSortDir === 'name-desc') {
    filtered.sort((a, b) => (b.name || '').localeCompare(a.name || '', 'ru'));
  } else if (productsSortDir === 'type') {
    filtered.sort((a, b) => (a.productType || '').localeCompare(b.productType || ''));
  }

  if (!prods.length) {
    root.innerHTML = '<p>Товаров пока нет.</p>';
    return;
  }

  const sortBar = `
    <div class="products-sort-bar">
      <label>Категория:
        <select id="productsSortCat">
          <option value="">Все категории</option>
          ${cats.map(c => `<option value="${c.id}" ${productsSortCat === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
        </select>
      </label>
      <label>Сортировка:
        <select id="productsSortDir">
          <option value="name-asc"  ${productsSortDir === 'name-asc'  ? 'selected' : ''}>Название А→Я</option>
          <option value="name-desc" ${productsSortDir === 'name-desc' ? 'selected' : ''}>Название Я→А</option>
          <option value="type"      ${productsSortDir === 'type'      ? 'selected' : ''}>По типу</option>
        </select>
      </label>
      <span class="muted" style="font-size:13px;color:#64748b">Найдено: ${filtered.length} из ${prods.length}</span>
    </div>
  `;

  if (!filtered.length) {
    root.innerHTML = sortBar + '<p>В этой категории пока нет товаров.</p>';
    bindSortControls();
    return;
  }

  root.innerHTML = sortBar + `
    <table class="products-table">
      <thead><tr>
        <th>Название</th><th>Категория</th><th>Подкатегория</th><th>Шаблон</th>
        <th>Цена</th><th>Оснастки</th><th>Клише</th><th>Подушки</th><th></th>
      </tr></thead>
      <tbody>
      ${filtered.map((p) => {
        const idx = prods.indexOf(p);
        const cat = cats.find(c => c.id === p.categoryId);
        const sub = cat ? cat.subcategories.find(s => s.id === p.subcategoryId) : null;
        const bodiesCount  = (p.bodies  || []).length;
        const clichesTotal = (p.bodies || []).reduce((acc, b) => acc + ((b.cliches || []).length), 0) + ((p.cliches || []).length);
        const padsCount    = (p.pads    || []).length;
        const typeLabel = PRODUCT_TYPE_LABELS[p.productType] || p.productType || '—';
        const showPrice = p.productType === 'stamp' || p.productType === 'seal' || p.productType === 'chip' || p.productType === 'paint';
        const priceCell = showPrice && p.basePrice ? `${Number(p.basePrice).toFixed(2)} BYN` : '—';
        return `<tr>
          <td>${p.name}</td>
          <td>${cat ? cat.name : '—'}</td>
          <td>${sub ? sub.name : '—'}</td>
          <td><b>${typeLabel}</b></td>
          <td>${priceCell}</td>
          <td>${bodiesCount}</td>
          <td>${clichesTotal}</td>
          <td>${padsCount}</td>
          <td>
            <button class="btn btn-small" data-edit="${idx}">✎</button>
            <button class="btn btn-danger btn-small" data-del="${idx}">✕</button>
          </td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>`;

  bindSortControls();
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openProductModal(parseInt(b.dataset.edit)));
  root.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('Удалить товар?')) return;
    const p = DB.getProducts(); p.splice(parseInt(b.dataset.del), 1); DB.setProducts(p);
    renderProducts();
    await syncProductsToServer();
  });
}

function bindSortControls() {
  const selCat = document.getElementById('productsSortCat');
  const selDir = document.getElementById('productsSortDir');
  if (selCat) selCat.onchange = () => {
    productsSortCat = selCat.value;
    renderProducts();
  };
  if (selDir) selDir.onchange = () => {
    productsSortDir = selDir.value;
    renderProducts();
  };
}

document.getElementById('addProductBtn').onclick = () => openProductModal(null);

let modalBodies  = [];
let modalCliches = [];
let modalPads    = [];
let modalPhotoVariants = [];
let modalPhotoPapers   = [];
let modalPhotoFinishes = [];
let modalCardVariants  = [];
let modalSharedGroups  = {};
let modalSharedEditingKey = null;
let modalSharedEditingCliches = [];

const CARD_QTY_LABELS = [24, 48, 96, 192, 288, 384, 480, 576, 672, 768, 864, 960];

/* ===== Превью картинки для главной ===== */
function updateProdImagePreview() {
  const input = document.getElementById('prodImage');
  const wrap = document.getElementById('prodImagePreview');
  if (!input || !wrap) return;
  const url = (input.value || '').trim();
  const img = wrap.querySelector('img');
  if (url) {
    img.src = url;
    wrap.style.display = 'flex';
  } else {
    img.removeAttribute('src');
    wrap.style.display = 'none';
  }
}

function initProdImagePreview() {
  const input = document.getElementById('prodImage');
  if (!input) return;
  if (input.dataset.previewBound) return;
  input.dataset.previewBound = '1';
  input.addEventListener('input', updateProdImagePreview);
  input.addEventListener('change', updateProdImagePreview);
  const clearBtn = document.getElementById('clearProdImageBtn');
  if (clearBtn) clearBtn.onclick = () => {
    input.value = '';
    updateProdImagePreview();
    markProductDirty();
  };
}

/* ===== Универсальная загрузка ===== */
let uploadTargetId = null;
let uploadTargetFolder = 'products';

function initUniversalUpload() {
  const input = document.getElementById('universalFileInput');
  if (!input) return;
  input.addEventListener('change', async () => {
    if (!input.files.length || !uploadTargetId) return;
    const file = input.files[0];
    const folder = uploadTargetFolder;
    const targetId = uploadTargetId;

    const fd = new FormData();
    fd.append('folder', folder);
    fd.append('file', file);

    try {
      const res = await apiFetch('api/upload.php', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.ok) {
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
          targetEl.value = data.url;
          targetEl.dispatchEvent(new Event('input', { bubbles: true }));
          targetEl.dispatchEvent(new Event('change', { bubbles: true }));
        }
        markProductDirty();
      } else {
        alert('Ошибка загрузки: ' + (data.error || 'неизвестно'));
      }
    } catch (e) {
      alert('Ошибка сети: ' + e.message);
    } finally {
      input.value = '';
      uploadTargetId = null;
    }
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-upload-target]');
    if (!btn) return;
    uploadTargetId = btn.dataset.uploadTarget;
    uploadTargetFolder = btn.dataset.uploadFolder || 'products';
    input.click();
  });
}

function updateClichePreview(clicheInputId, url) {
  const wrap = document.getElementById('clichePreview_' + clicheInputId);
  if (!wrap) return;
  const img = wrap.querySelector('img');
  if (url) {
    img.src = url;
    wrap.style.display = 'flex';
  } else {
    img.removeAttribute('src');
    wrap.style.display = 'none';
  }
}

/* ===== Редакторы ===== */
function makeRowsEditor(rootId, arr, opts) {
  const root = document.getElementById(rootId);
  if (!root) return;
  if (!arr.length) {
    root.innerHTML = `<p class="muted" style="font-size:13px;color:#94a3b8">${opts.emptyText}</p>`;
    return;
  }
  const folder = opts.uploadFolder || 'products';
  root.innerHTML = arr.map((item, i) => `
    <div class="variant-row">
      <input placeholder="Название" value="${item.name || ''}" data-f="name" data-i="${i}">
      <div style="display:flex;gap:4px">
        <input placeholder="URL картинки" value="${item.image || ''}" data-f="image" data-i="${i}" id="${opts.idPrefix}Img_${i}" style="flex:1">
        <button type="button" class="btn btn-small btn-outline" title="Загрузить" data-upload-target="${opts.idPrefix}Img_${i}" data-upload-folder="${folder}">↑</button>
      </div>
      <input type="number" step="0.01" placeholder="Цена BYN" value="${item.priceAdd || 0}" data-f="priceAdd" data-i="${i}">
      <button type="button" class="btn btn-danger btn-small" data-del="${i}">✕</button>
    </div>
  `).join('');
  root.querySelectorAll('input').forEach(inp => {
    inp.oninput = () => {
      const i = +inp.dataset.i;
      const f = inp.dataset.f;
      if (f === 'priceAdd') arr[i][f] = parseFloat(inp.value) || 0;
      else arr[i][f] = inp.value;
    };
  });
  root.querySelectorAll('[data-del]').forEach(btn => {
    btn.onclick = () => { arr.splice(+btn.dataset.del, 1); makeRowsEditor(rootId, arr, opts); };
  });
}

function makeSimpleRowsEditor(rootId, arr, opts) {
  const root = document.getElementById(rootId);
  if (!root) return;
  if (!arr.length) {
    root.innerHTML = `<p class="muted" style="font-size:13px;color:#94a3b8">${opts.emptyText}</p>`;
    return;
  }
  root.innerHTML = arr.map((item, i) => `
    <div class="variant-row" style="grid-template-columns: 1fr 120px 32px;">
      <input placeholder="Название" value="${item.name || ''}" data-f="name" data-i="${i}">
      <input type="number" step="0.01" placeholder="Надбавка BYN" value="${item.priceAdd || 0}" data-f="priceAdd" data-i="${i}">
      <button type="button" class="btn btn-danger btn-small" data-del="${i}">✕</button>
    </div>
  `).join('');
  root.querySelectorAll('input').forEach(inp => {
    inp.oninput = () => {
      const i = +inp.dataset.i;
      const f = inp.dataset.f;
      if (f === 'priceAdd') arr[i][f] = parseFloat(inp.value) || 0;
      else arr[i][f] = inp.value;
    };
  });
  root.querySelectorAll('[data-del]').forEach(btn => {
    btn.onclick = () => { arr.splice(+btn.dataset.del, 1); makeSimpleRowsEditor(rootId, arr, opts); };
  });
}

/* ===== Оснастки в товаре + клише под каждой ===== */
function clicheDefaultName(body) {
  const sizeCliche = (body && body.sizeCliche) ? body.sizeCliche : '';
  const sizeBody = (body && body.size) ? body.size : '';
  const name = (body && body.name) ? body.name : 'оснастки';
  const useSize = sizeCliche || sizeBody;
  const suffix = useSize ? (useSize.includes('мм') ? '' : 'мм') : '';
  return useSize
    ? `Клише ${useSize}${suffix} для ${name}`
    : `Клише для ${name}`;
}

function renderBodiesEditor() {
  const root = document.getElementById('bodiesRoot');
  if (!root) return;
  if (!modalBodies.length) {
    root.innerHTML = '<p class="muted" style="font-size:13px;color:#94a3b8">Оснастки не выбраны. Нажмите «+ Выбрать оснастки из каталога».</p>';
    return;
  }
  root.innerHTML = modalBodies.map((b, i) => {
    if (!b.cliches) b.cliches = [];

    let clichesHtml = '';
    let groupInfoHtml = '';

    if (b.shareClichesGroup && modalSharedGroups[b.shareClichesGroup]) {
      const group = modalSharedGroups[b.shareClichesGroup];
      const groupClichesCount = (group.cliches || []).length;
      const sameDesign = !!group.sameDesignDifferentPrice;
      groupInfoHtml = `
        <div style="background:#dbeafe;border:1px solid #93c5fd;border-radius:8px;padding:10px;margin-bottom:8px">
          <div style="font-size:13px;color:#1e40af;font-weight:600">🔗 Клише объединены в группу «${group.name || b.shareClichesGroup}»</div>
          <div style="font-size:12px;color:#1e40af;margin-top:4px">
            Общих клише: ${groupClichesCount}.
            ${sameDesign ? 'Размер и цена клише берутся из каталога выбранной оснастки.' : 'Размер и цена — общие для всех оснасток группы.'}
          </div>
          <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-small" data-edit-shared-group="${b.shareClichesGroup}">✎ Редактировать группу</button>
          </div>
        </div>
      `;
      clichesHtml = '';
    } else {
      clichesHtml = b.cliches.length
        ? b.cliches.map((c, ci) => {
            const inputId = `clicheImg_${i}_${ci}`;
            return `
            <div class="cliche-edit-wrap">
              <div class="variant-row" style="grid-template-columns: minmax(0,1.6fr) minmax(0,1.6fr) 90px 80px 40px;">
                <input placeholder="Название клише" value="${c.name || ''}" data-cliche-field="name" data-bi="${i}" data-ci="${ci}">
                <div style="display:flex;gap:4px">
                  <input placeholder="URL картинки" value="${c.image || ''}" data-cliche-field="image" data-bi="${i}" data-ci="${ci}" id="${inputId}" data-preview-for="${inputId}" style="flex:1">
                  <button type="button" class="btn btn-small btn-outline" title="Загрузить" data-upload-target="${inputId}" data-upload-folder="cliches">↑</button>
                </div>
                <input type="number" step="0.01" placeholder="Цена BYN" value="${c.price != null ? c.price : (c.priceAdd || 0)}" data-cliche-field="price" data-bi="${i}" data-ci="${ci}">
                <input placeholder="Размер" value="${c.size || ''}" data-cliche-field="size" data-bi="${i}" data-ci="${ci}">
                <button type="button" class="btn btn-danger btn-small" data-del-cliche="${ci}" data-bi="${i}">✕</button>
              </div>
              <div class="img-preview cliche-preview" id="clichePreview_${inputId}" style="${c.image ? '' : 'display:none'}">
                <img alt="Превью" src="${c.image || ''}">
              </div>
            </div>`;
          }).join('')
        : '<p class="muted" style="font-size:12px;color:#94a3b8;margin:4px 0">Клише для этой оснастки пока нет.</p>';
    }

    return `
      <div class="body-with-cliches" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px">
        <div class="catalog-body-row" style="background:#fff">
          <div>
            <div class="cb-name">${b.name || 'Оснастка'}</div>
            <div class="cb-meta">${b.brandName || ''} · ${b.shapeName || ''} · ${b.size || ''}${b.sizeCliche ? ' · клише ' + b.sizeCliche : ''}</div>
            <div class="cb-meta">Клише: ${b.shareClichesGroup ? '(группа)' : b.cliches.length} · Подушка: ${(b.pad && (b.pad.price || b.pad.image)) ? ((b.pad.price || 0).toFixed(2) + ' BYN') : '—'}</div>
          </div>
          <div class="cb-price">Готовый: <b>${(b.priceKit || 0).toFixed(2)}</b></div>
          <div class="cb-price">Оснастка: <b>${(b.priceBody || 0).toFixed(2)}</b></div>
          <div class="cb-price">Подушка: <b>${(b.pricePad || (b.pad && b.pad.price) || 0).toFixed(2)}</b></div>
          <div class="cb-price">Клише: <b>${(b.priceCliche || 0).toFixed(2)}</b></div>
          <button type="button" class="btn btn-danger btn-small" data-del-body="${i}">✕</button>
        </div>

        <div style="margin-top:8px;padding-left:8px;border-left:3px solid #2563eb33">
          ${groupInfoHtml}
          ${clichesHtml ? `<div style="font-size:12px;font-weight:600;color:#475569;margin-bottom:6px">Клише для этой оснастки</div>${clichesHtml}<button type="button" class="btn btn-small btn-outline" data-add-cliche-body="${i}" style="margin-top:6px">+ Клише к этой оснастке</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  root.querySelectorAll('[data-del-body]').forEach(btn => {
    btn.onclick = () => {
      modalBodies.splice(+btn.dataset.delBody, 1);
      renderBodiesEditor();
      markProductDirty();
    };
  });

  root.querySelectorAll('[data-add-cliche-body]').forEach(btn => {
    btn.onclick = () => {
      const i = +btn.dataset.addClicheBody;
      const body = modalBodies[i];
      if (!body) return;
      if (!body.cliches) body.cliches = [];
      body.cliches.push({
        id: 'cl-' + Date.now(),
        name: clicheDefaultName(body),
        image: '',
        price: (body.priceCliche || 0),
        size: body.sizeCliche || ''
      });
      renderBodiesEditor();
      markProductDirty();
    };
  });

  root.querySelectorAll('input[data-cliche-field]').forEach(inp => {
    inp.oninput = () => {
      const bi = +inp.dataset.bi;
      const ci = +inp.dataset.ci;
      const body = modalBodies[bi];
      if (!body || !body.cliches || !body.cliches[ci]) return;
      const f = inp.dataset.clicheField;
      if (f === 'price') body.cliches[ci].price = parseFloat(inp.value) || 0;
      else body.cliches[ci][f] = inp.value;
      if (f === 'image') {
        const inputId = `clicheImg_${bi}_${ci}`;
        updateClichePreview(inputId, inp.value.trim());
      }
    };
  });

  root.querySelectorAll('[data-del-cliche]').forEach(btn => {
    btn.onclick = () => {
      const bi = +btn.dataset.bi;
      const ci = +btn.dataset.delCliche;
      const body = modalBodies[bi];
      if (!body || !body.cliches) return;
      body.cliches.splice(ci, 1);
      renderBodiesEditor();
      markProductDirty();
    };
  });

  root.querySelectorAll('[data-edit-shared-group]').forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.editSharedGroup;
      if (key) openSharedClichesModal(key);
    };
  });
}

function renderPadsEditor()    { makeRowsEditor('padsEditor',    modalPads,    { emptyText: 'Подушек пока нет.', idPrefix: 'pad', uploadFolder: 'pads' }); }
function renderPhotoVariantsEditor() { makeRowsEditor('photoVariantsEditor', modalPhotoVariants, { emptyText: 'Типов фото пока нет.', idPrefix: 'pv', uploadFolder: 'photos' }); }
function renderPhotoPapersEditor()   { makeSimpleRowsEditor('photoPapersEditor',   modalPhotoPapers,   { emptyText: 'Плотностей пока нет.' }); }
function renderPhotoFinishesEditor() { makeSimpleRowsEditor('photoFinishesEditor', modalPhotoFinishes, { emptyText: 'Типов бумаги пока нет.' }); }

function renderCardVariantsEditor() {
  const root = document.getElementById('cardVariantsEditor');
  if (!root) return;
  if (!modalCardVariants.length) {
    root.innerHTML = '<p class="muted" style="font-size:13px;color:#94a3b8">Вариантов визиток пока нет.</p>';
    return;
  }
  root.innerHTML = modalCardVariants.map((v, i) => `
    <details style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-bottom:8px">
      <summary style="cursor:pointer;font-weight:600;color:#0f172a">
        ${v.name || 'Без названия'} · ${v.paper || '—'} ${v.density || ''} · ${v.sides === 2 ? '2 стороны' : '1 сторона'}
      </summary>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <label style="font-size:12px;color:#475569">Название
          <input value="${v.name || ''}" data-ci="${i}" data-f="name">
        </label>
        <div style="display:grid;grid-template-columns: 1fr 1fr 1fr;gap:8px">
          <label style="font-size:12px;color:#475569">Бумага
            <select data-ci="${i}" data-f="paper">
              <option ${v.paper === 'Мелованная' ? 'selected' : ''}>Мелованная</option>
              <option ${v.paper === 'Дизайнерская' ? 'selected' : ''}>Дизайнерская</option>
              <option ${v.paper === 'Эконом' ? 'selected' : ''}>Эконом</option>
            </select>
          </label>
          <label style="font-size:12px;color:#475569">Плотность, г/м²
            <input type="number" step="1" value="${v.density || ''}" data-ci="${i}" data-f="density">
          </label>
          <label style="font-size:12px;color:#475569">Стороны
            <select data-ci="${i}" data-f="sides">
              <option value="1" ${v.sides === 1 ? 'selected' : ''}>1</option>
              <option value="2" ${v.sides === 2 ? 'selected' : ''}>2</option>
            </select>
          </label>
        </div>
        <label style="font-size:12px;color:#475569">URL картинки
          <div style="display:flex;gap:4px">
            <input value="${v.image || ''}" data-ci="${i}" data-f="image" id="cardImg_${i}" style="flex:1">
            <button type="button" class="btn btn-small btn-outline" title="Загрузить" data-upload-target="cardImg_${i}" data-upload-folder="cards">↑</button>
          </div>
        </label>
        <div style="font-size:12px;color:#475569;font-weight:600;margin-top:4px">Цены по тиражам (BYN)</div>
        <div style="display:grid;grid-template-columns: repeat(6, 1fr);gap:6px">
          ${CARD_QTY_LABELS.map((q, qi) => `
            <label style="font-size:11px;color:#64748b">${q}
              <input type="number" step="0.01" value="${(v.prices && v.prices[qi] !== undefined) ? v.prices[qi] : 0}"
                     data-ci="${i}" data-f="price" data-qi="${qi}">
            </label>
          `).join('')}
        </div>
        <button type="button" class="btn btn-danger btn-small" data-del-card="${i}">Удалить вариант</button>
      </div>
    </details>
  `).join('');

  root.querySelectorAll('input,select').forEach(inp => {
    inp.oninput = inp.onchange = () => {
      const i = +inp.dataset.ci;
      const f = inp.dataset.f;
      if (f === 'price') {
        const qi = +inp.dataset.qi;
        if (!modalCardVariants[i].prices) modalCardVariants[i].prices = CARD_QTY_LABELS.map(() => 0);
        modalCardVariants[i].prices[qi] = parseFloat(inp.value) || 0;
      } else if (f === 'density') {
        modalCardVariants[i].density = parseFloat(inp.value) || 0;
      } else if (f === 'sides') {
        modalCardVariants[i].sides = parseInt(inp.value) || 1;
      } else {
        modalCardVariants[i][f] = inp.value;
      }
    };
  });
  root.querySelectorAll('[data-del-card]').forEach(btn => {
    btn.onclick = () => {
      modalCardVariants.splice(+btn.dataset.delCard, 1);
      renderCardVariantsEditor();
      markProductDirty();
    };
  });
}
document.getElementById('addPadBtn').onclick = () => {
  modalPads.push({ id: 'pad-' + Date.now(), name: '', image: '', priceAdd: 0 });
  renderPadsEditor();
  markProductDirty();
};
document.getElementById('addPhotoVariantBtn').onclick = () => {
  modalPhotoVariants.push({ id: 'pv-' + Date.now(), name: '', image: '', priceAdd: 0 });
  renderPhotoVariantsEditor();
  markProductDirty();
};
document.getElementById('addPhotoPaperBtn').onclick = () => {
  modalPhotoPapers.push({ id: 'pp-' + Date.now(), name: '', priceAdd: 0 });
  renderPhotoPapersEditor();
  markProductDirty();
};
document.getElementById('addPhotoFinishBtn').onclick = () => {
  modalPhotoFinishes.push({ id: 'pf-' + Date.now(), name: '', priceAdd: 0 });
  renderPhotoFinishesEditor();
  markProductDirty();
};
document.getElementById('addCardVariantBtn').onclick = () => {
  modalCardVariants.push({
    id: 'cv-' + Date.now(),
    name: '',
    paper: 'Мелованная',
    density: 300,
    sides: 1,
    image: '',
    prices: CARD_QTY_LABELS.map(() => 0)
  });
  renderCardVariantsEditor();
  markProductDirty();
};

/* ============ ОБЪЕДИНЕНИЕ КЛИШЕ (с поддержкой sameDesignDifferentPrice) ============ */
document.getElementById('openSharedClichesBtn').onclick = () => openSharedClichesModal();

function openSharedClichesModal(key) {
  const isExisting = key && modalSharedGroups[key];
  modalSharedEditingKey = isExisting ? key : ('grp-' + Date.now());

  if (isExisting) {
    modalSharedEditingCliches = JSON.parse(JSON.stringify(modalSharedGroups[key].cliches || []));
  } else {
    modalSharedEditingCliches = [];
  }

  const nameInput = document.getElementById('sharedClichesName');
  const keyInput  = document.getElementById('sharedClichesKey');
  nameInput.value = isExisting ? (modalSharedGroups[key].name || '') : '';
  keyInput.value  = isExisting ? key : '';
  keyInput.disabled = !!isExisting;

  const sameDesignCb = document.getElementById('sharedClichesSameDesign');
  if (sameDesignCb) {
    sameDesignCb.checked = isExisting ? !!modalSharedGroups[key].sameDesignDifferentPrice : false;
  }

  const title = document.getElementById('sharedClichesTitle');
  title.textContent = isExisting ? 'Редактирование группы клише' : 'Новая группа клише';

  renderSharedBodiesList();
  renderSharedClichesEditor();

  document.getElementById('sharedClichesModal').style.display = 'flex';
}

function renderSharedBodiesList() {
  const root = document.getElementById('sharedClichesBodiesList');
  const currentKey = modalSharedEditingKey;
  root.innerHTML = modalBodies.map((b, i) => {
    const checked = b.shareClichesGroup === currentKey;
    return `
      <label style="display:flex;align-items:center;gap:8px;padding:6px 8px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;cursor:pointer">
        <input type="checkbox" data-share-body-i="${i}" ${checked ? 'checked' : ''} style="width:auto">
        <span style="font-size:13px"><b>${b.name || 'Оснастка'}</b> · ${b.size || ''}${b.sizeCliche ? ' · клише ' + b.sizeCliche : ''}${b.brandName ? ' · ' + b.brandName : ''}${b.shapeName ? ' · ' + b.shapeName : ''}</span>
      </label>
    `;
  }).join('') || '<p class="muted" style="font-size:13px">В товаре нет оснасток.</p>';
}

function renderSharedClichesEditor() {
  const root = document.getElementById('sharedClichesEditor');
  const arr = modalSharedEditingCliches;
  const sameDesignCb = document.getElementById('sharedClichesSameDesign');
  const sameDesign = !!(sameDesignCb && sameDesignCb.checked);

  if (!arr.length) {
    root.innerHTML = '<p class="muted" style="font-size:13px;color:#94a3b8">Клише пока нет. Нажмите «+ Клише».</p>';
    return;
  }

  const hintHtml = sameDesign
    ? `<div style="font-size:12px;color:#1e40af;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:8px 10px;margin-bottom:8px">
         Цена и размер берутся из каталога выбранной оснастки. Поля «Цена» и «Размер» скрыты — они будут подставлены автоматически.
       </div>`
    : '';

  root.innerHTML = hintHtml + arr.map((c, ci) => {
    const inputId = `sharedClicheImg_${ci}`;
    const priceSizeFields = sameDesign ? '' : `
          <input type="number" step="0.01" placeholder="Цена BYN" value="${c.price != null ? c.price : 0}" data-shared-cliche-field="price" data-ci="${ci}">
          <input placeholder="Размер" value="${c.size || ''}" data-shared-cliche-field="size" data-ci="${ci}">`;
    const cols = sameDesign
      ? 'grid-template-columns: minmax(0,1.6fr) minmax(0,1.6fr) 40px;'
      : 'grid-template-columns: minmax(0,1.6fr) minmax(0,1.6fr) 90px 80px 40px;';
    return `
      <div class="cliche-edit-wrap">
        <div class="variant-row" style="${cols}">
          <input placeholder="Название клише" value="${c.name || ''}" data-shared-cliche-field="name" data-ci="${ci}">
          <div style="display:flex;gap:4px">
            <input placeholder="URL картинки" value="${c.image || ''}" data-shared-cliche-field="image" data-ci="${ci}" id="${inputId}" style="flex:1">
            <button type="button" class="btn btn-small btn-outline" title="Загрузить" data-upload-target="${inputId}" data-upload-folder="cliches">↑</button>
          </div>
          ${priceSizeFields}
          <button type="button" class="btn btn-danger btn-small" data-del-shared-cliche="${ci}">✕</button>
        </div>
        <div class="img-preview cliche-preview" id="clichePreview_${inputId}" style="${c.image ? '' : 'display:none'}">
          <img alt="Превью" src="${c.image || ''}">
        </div>
      </div>
    `;
  }).join('');

  root.querySelectorAll('input[data-shared-cliche-field]').forEach(inp => {
    inp.oninput = () => {
      const ci = +inp.dataset.ci;
      const f = inp.dataset.sharedClicheField;
      if (!modalSharedEditingCliches[ci]) return;
      if (f === 'price') modalSharedEditingCliches[ci].price = parseFloat(inp.value) || 0;
      else if (f === 'size') modalSharedEditingCliches[ci].size = inp.value;
      else modalSharedEditingCliches[ci][f] = inp.value;
      if (f === 'image') {
        const inputId = `sharedClicheImg_${ci}`;
        updateClichePreview(inputId, inp.value.trim());
      }
    };
  });
  root.querySelectorAll('[data-del-shared-cliche]').forEach(btn => {
    btn.onclick = () => {
      modalSharedEditingCliches.splice(+btn.dataset.delSharedCliche, 1);
      renderSharedClichesEditor();
    };
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const sameDesignCb = document.getElementById('sharedClichesSameDesign');
const genBtn = document.getElementById('generateStaticBtn');
if (genBtn) genBtn.onclick = generateStaticIndex;
  if (sameDesignCb) {
    sameDesignCb.addEventListener('change', () => {
      renderSharedClichesEditor();
    });
  }
});

document.getElementById('addSharedClicheBtn').onclick = () => {
  let size = '';
  let price = 0;
  const checked = document.querySelector('#sharedClichesBodiesList input[data-share-body-i]:checked');
  if (checked) {
    const i = +checked.dataset.shareBodyI;
    if (modalBodies[i]) {
      size = modalBodies[i].sizeCliche || modalBodies[i].size || '';
      price = Number(modalBodies[i].priceCliche) || 0;
    }
  }
  const sameDesignCb = document.getElementById('sharedClichesSameDesign');
  const sameDesign = !!(sameDesignCb && sameDesignCb.checked);

  modalSharedEditingCliches.push({
    id: 'cl-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    name: size ? `Клише ${size}${size.includes('мм') ? '' : 'мм'}` : 'Новое клише',
    image: '',
    price: sameDesign ? 0 : price,
    size: sameDesign ? '' : size,
    available: true
  });
  renderSharedClichesEditor();
};

document.getElementById('sharedClichesSaveBtn').onclick = () => {
  const nameInput = document.getElementById('sharedClichesName');
  const keyInput  = document.getElementById('sharedClichesKey');
  const name = nameInput.value.trim() || 'Без названия';
  let key = keyInput.value.trim();
  if (!key) key = modalSharedEditingKey;
  if (!/^[a-z0-9\-]+$/.test(key)) {
    alert('Ключ группы должен содержать только строчные латинские буквы, цифры и дефис.');
    return;
  }
  if (!modalSharedEditingCliches.length) {
    alert('Добавьте хотя бы одно клише в группу.');
    return;
  }
  if (modalSharedGroups[key] && modalSharedEditingKey !== key) {
    alert('Группа с таким ключом уже существует. Выберите другой ключ.');
    return;
  }

  const sameDesignCb = document.getElementById('sharedClichesSameDesign');
  const sameDesign = !!(sameDesignCb && sameDesignCb.checked);

  modalSharedGroups[key] = {
    name: name,
    sameDesignDifferentPrice: sameDesign,
    cliches: modalSharedEditingCliches.map(c => ({ ...c }))
  };

  const checkedIndexes = [];
  document.querySelectorAll('#sharedClichesBodiesList input[data-share-body-i]:checked').forEach(cb => {
    checkedIndexes.push(+cb.dataset.shareBodyI);
  });

  modalBodies.forEach((b, i) => {
    if (checkedIndexes.includes(i)) {
      b.shareClichesGroup = key;
    } else if (b.shareClichesGroup === key && modalSharedEditingKey === key) {
      b.shareClichesGroup = null;
    }
  });

  if (modalSharedEditingKey && modalSharedEditingKey !== key) {
    if (modalSharedEditingKey.startsWith('grp-') && !modalSharedGroups[modalSharedEditingKey]) {
      delete modalSharedGroups[modalSharedEditingKey];
    }
  }

  modalSharedEditingKey = null;
  modalSharedEditingCliches = [];
  document.getElementById('sharedClichesModal').style.display = 'none';
  renderBodiesEditor();
  markProductDirty();
};

document.getElementById('sharedClichesUnshareBtn').onclick = () => {
  if (!modalSharedEditingKey) {
    document.getElementById('sharedClichesModal').style.display = 'none';
    return;
  }
  if (!confirm('Разъединить клише?\n\nВсе оснастки этой группы потеряют связь с общими клише. Сами клише будут УДАЛЕНЫ — у оснасток останутся только их локальные клише (если были).\n\nПродолжить?')) return;

  modalBodies.forEach(b => {
    if (b.shareClichesGroup === modalSharedEditingKey) {
      b.shareClichesGroup = null;
    }
  });
  delete modalSharedGroups[modalSharedEditingKey];
  modalSharedEditingKey = null;
  modalSharedEditingCliches = [];
  document.getElementById('sharedClichesModal').style.display = 'none';
  renderBodiesEditor();
  markProductDirty();
};

document.getElementById('sharedClichesCancelBtn').onclick = () => {
  modalSharedEditingKey = null;
  modalSharedEditingCliches = [];
  document.getElementById('sharedClichesModal').style.display = 'none';
};

document.getElementById('sharedClichesModal').addEventListener('click', (e) => {
  if (e.target.id === 'sharedClichesModal') {
    modalSharedEditingKey = null;
    modalSharedEditingCliches = [];
    document.getElementById('sharedClichesModal').style.display = 'none';
  }
});

/* ============ МОДАЛКА ТОВАРА ============ */
function applyProductTypeVisibility() {
  const type = document.getElementById('prodProductType').value;
  document.querySelectorAll('#productModal .form-section').forEach(sec => {
    const list = (sec.dataset.showFor || '').split(',').map(s => s.trim());
    sec.style.display = list.includes(type) ? '' : 'none';
  });
}

function openProductModal(index) {
  const prods = DB.getProducts();
  const cats = DB.getCategories();
  const modal = document.getElementById('productModal');
  modal.style.display = 'flex';
  resetProductDirty();
  initProdImagePreview();

  const catSelect = document.getElementById('prodCategory');
  catSelect.innerHTML = cats.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  catSelect.onchange = () => fillSubcategories();

  function fillSubcategories(selected) {
    const cid = catSelect.value;
    const cat = cats.find(c => c.id === cid);
    const subSel = document.getElementById('prodSubcategory');
    subSel.innerHTML = (cat ? cat.subcategories : []).map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    if (selected) subSel.value = selected;
  }

  if (index === null) {
    document.getElementById('modalTitle').textContent = 'Новый товар';
    document.getElementById('prodId').value = '';
    document.getElementById('prodName').value = '';
    document.getElementById('prodDesc').value = '';
    document.getElementById('prodImage').value = '';
    document.getElementById('prodProductType').value = 'stamp';
    document.getElementById('prodBasePrice').value = '0';
    modalBodies = []; modalCliches = []; modalPads = [];
    modalPhotoVariants = []; modalPhotoPapers = []; modalPhotoFinishes = [];
    modalCardVariants = [];
    modalSharedGroups = {};
    fillSubcategories();

    if (document.getElementById('prodBadgeColor')) document.getElementById('prodBadgeColor').value = '#dc2626';
    if (document.getElementById('flyerFormat')) document.getElementById('flyerFormat').value = 'A5';
    if (document.getElementById('flyerPapers')) document.getElementById('flyerPapers').value = '130,170,250';
    if (document.getElementById('flyerCut')) document.getElementById('flyerCut').checked = true;
    if (document.getElementById('bookletPapers')) document.getElementById('bookletPapers').value = '130,170,250';
    if (document.getElementById('bookletFolds')) document.getElementById('bookletFolds').value = '1,2';
    if (document.getElementById('bookletCut')) document.getElementById('bookletCut').checked = true;
    if (document.getElementById('bookletImgFolds1')) document.getElementById('bookletImgFolds1').value = '';
    if (document.getElementById('bookletImgFolds2')) document.getElementById('bookletImgFolds2').value = '';
    if (document.getElementById('brochurePapers')) document.getElementById('brochurePapers').value = '130,170,250';
    if (document.getElementById('brochureStapleCost')) document.getElementById('brochureStapleCost').value = '9';
    if (document.getElementById('brochureStapleAllowed')) document.getElementById('brochureStapleAllowed').checked = true;
  } else {
    const p = prods[index];
    document.getElementById('modalTitle').textContent = 'Редактировать товар';
    document.getElementById('prodId').value = index;
    document.getElementById('prodName').value = p.name || '';
    document.getElementById('prodDesc').value = p.description || '';
    document.getElementById('prodImage').value = p.image || '';
    document.getElementById('prodProductType').value = p.productType || 'stamp';
    document.getElementById('prodBasePrice').value = p.basePrice || 0;
    catSelect.value = p.categoryId;
    fillSubcategories(p.subcategoryId);

    if (document.getElementById('prodBadgeColor')) {
      document.getElementById('prodBadgeColor').value = (p.imageBadge && p.imageBadge.color) || '#dc2626';
    }

    modalBodies = JSON.parse(JSON.stringify(p.bodies || [])).map(b => {
      b.cliches = Array.isArray(b.cliches) ? b.cliches : [];
      if (!b.pad) {
        b.pad = {
          image: b.padImage || '',
          price: (b.pricePad != null ? b.pricePad : (b.padPrice != null ? b.padPrice : 0))
        };
      }
      return b;
    });
    modalCliches = JSON.parse(JSON.stringify(p.cliches || []));
    modalPads    = JSON.parse(JSON.stringify(p.pads    || []));
    modalPhotoVariants = JSON.parse(JSON.stringify(p.photoVariants || []));
    modalPhotoPapers   = JSON.parse(JSON.stringify(p.photoPapers   || []));
    modalPhotoFinishes = JSON.parse(JSON.stringify(p.photoFinishes || []));
    modalCardVariants  = JSON.parse(JSON.stringify(p.cardVariants  || []));
    modalSharedGroups  = JSON.parse(JSON.stringify(p.sharedClichesGroups || {}));

    if (document.getElementById('flyerFormat')) document.getElementById('flyerFormat').value = p.format || 'A5';
    if (document.getElementById('flyerPapers')) document.getElementById('flyerPapers').value = (p.paperOptions || ['130','170','250']).join(',');
    if (document.getElementById('flyerCut')) document.getElementById('flyerCut').checked = p.cutAllowed !== false;
    if (document.getElementById('bookletPapers')) document.getElementById('bookletPapers').value = (p.paperOptions || ['130','170','250']).join(',');
    if (document.getElementById('bookletFolds')) document.getElementById('bookletFolds').value = (p.foldsOptions || [1,2]).join(',');
    if (document.getElementById('bookletCut')) document.getElementById('bookletCut').checked = p.cutAllowed !== false;
    if (document.getElementById('bookletImgFolds1')) document.getElementById('bookletImgFolds1').value = p.imageFolds1 || '';
    if (document.getElementById('bookletImgFolds2')) document.getElementById('bookletImgFolds2').value = p.imageFolds2 || '';
    if (document.getElementById('brochurePapers')) document.getElementById('brochurePapers').value = (p.paperOptions || ['130','170','250']).join(',');
    if (document.getElementById('brochureStapleCost')) document.getElementById('brochureStapleCost').value = (p.stapleCost != null ? p.stapleCost : 9);
    if (document.getElementById('brochureStapleAllowed')) document.getElementById('brochureStapleAllowed').checked = p.stapleAllowed !== false;
  }

  renderBodiesEditor();
  renderPadsEditor();
  renderPhotoVariantsEditor();
  renderPhotoPapersEditor();
  renderPhotoFinishesEditor();
  renderCardVariantsEditor();
  updateProdImagePreview();

  applyProductTypeVisibility();
}

document.getElementById('prodProductType').addEventListener('change', applyProductTypeVisibility);

document.getElementById('saveProductBtn').onclick = async () => {
  const prods = DB.getProducts();
  const idx = document.getElementById('prodId').value;
  const type = document.getElementById('prodProductType').value;

  const obj = {
    id: idx === '' ? 'prod-' + Date.now() : prods[parseInt(idx)].id,
    name: document.getElementById('prodName').value.trim(),
    categoryId: document.getElementById('prodCategory').value,
    subcategoryId: document.getElementById('prodSubcategory').value,
    description: document.getElementById('prodDesc').value.trim(),
    image: document.getElementById('prodImage').value.trim(),
    productType: type,
    basePrice: parseFloat(document.getElementById('prodBasePrice').value) || 0,
    imageBadge: {
      show: true,
      color: (document.getElementById('prodBadgeColor') ? document.getElementById('prodBadgeColor').value : '#dc2626') || '#dc2626'
    },
    sharedClichesGroups: JSON.parse(JSON.stringify(modalSharedGroups || {})),
    bodies: modalBodies.filter(b => b.name && b.name.trim()).map(b => {
      const cliches = (b.cliches || []).filter(c => c.name && c.name.trim());
      const pad = b.pad && (b.pad.image || Number(b.pad.price) > 0)
        ? { image: b.pad.image || '', price: Number(b.pad.price) || 0 }
        : null;
      return { ...b, cliches, pad };
    }),
    cliches: modalCliches.filter(c => c.name.trim()),
    pads: modalPads.filter(x => x.name.trim()),
    photoVariants: modalPhotoVariants.filter(x => x.name.trim()),
    photoPapers:   modalPhotoPapers.filter(x => x.name.trim()),
    photoFinishes: modalPhotoFinishes.filter(x => x.name.trim()),
    cardVariants:  modalCardVariants.filter(v => v.name.trim())
  };

  if (type === 'flyer') {
    obj.format = document.getElementById('flyerFormat').value || 'A5';
    obj.paperOptions = document.getElementById('flyerPapers').value.split(',').map(s => s.trim()).filter(Boolean);
    obj.foldsOptions = [];
    obj.cutAllowed = document.getElementById('flyerCut').checked;
  }
  if (type === 'booklet') {
    obj.format = 'A4';
    obj.paperOptions = document.getElementById('bookletPapers').value.split(',').map(s => s.trim()).filter(Boolean);
    obj.foldsOptions = document.getElementById('bookletFolds').value.split(',').map(s => parseInt(s.trim())).filter(n => n > 0);
    obj.cutAllowed = document.getElementById('bookletCut').checked;
    obj.imageFolds1 = (document.getElementById('bookletImgFolds1').value || '').trim();
    obj.imageFolds2 = (document.getElementById('bookletImgFolds2').value || '').trim();
  }
  if (type === 'brochure') {
    obj.format = 'A4';
    obj.orientation = 'portrait';
    obj.paperOptions = document.getElementById('brochurePapers').value.split(',').map(s => s.trim()).filter(Boolean);
    obj.stapleCost = parseFloat(document.getElementById('brochureStapleCost').value) || 0;
    obj.stapleAllowed = document.getElementById('brochureStapleAllowed').checked;
  }

  if (!obj.name) { alert('Введите название'); return; }
  if (idx === '') prods.push(obj);
  else prods[parseInt(idx)] = obj;
  DB.setProducts(prods);
  resetProductDirty();
  document.getElementById('productModal').style.display = 'none';
  renderProducts();
  await syncProductsToServer();
};

document.getElementById('cancelProductBtn').onclick = () => {
  if (productDirty) {
    if (!confirm('Есть несохранённые изменения. Закрыть без сохранения?')) return;
  }
  resetProductDirty();
  document.getElementById('productModal').style.display = 'none';
};

/* ============ ПИКЕР КАТАЛОГА В ТОВАРЕ ============ */
let pickerBrandsSelected = [];
let pickerShapesSelected = [];
let pickerItemsSelected = [];

document.getElementById('openCatalogPickerBtn').onclick = () => openCatalogPicker();

function openCatalogPicker() {
  const catalog = DB.getStampCatalog();

  pickerBrandsSelected = [];
  pickerShapesSelected = [];
  pickerItemsSelected = modalBodies.map(b => b.catalogItemId).filter(Boolean);

  const brandsRoot = document.getElementById('pickerBrands');
  brandsRoot.innerHTML = catalog.brands.map(b => `
    <label style="display:flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;cursor:pointer;font-size:14px">
      <input type="checkbox" data-picker-brand="${b.id}" style="width:auto">
      ${b.name}
    </label>
  `).join('');
  brandsRoot.querySelectorAll('[data-picker-brand]').forEach(cb => {
    cb.onchange = () => {
      if (cb.checked) {
        if (!pickerBrandsSelected.includes(cb.dataset.pickerBrand)) pickerBrandsSelected.push(cb.dataset.pickerBrand);
      } else {
        pickerBrandsSelected = pickerBrandsSelected.filter(x => x !== cb.dataset.pickerBrand);
      }
      renderPickerItems();
    };
  });

  const shapesRoot = document.getElementById('pickerShapes');
  shapesRoot.innerHTML = `
    <button type="button" class="shape-icon-btn" data-picker-shape="" title="Все формы">${SHAPE_ICONS.all}</button>
    ${catalog.shapes.map(s => `
      <button type="button" class="shape-icon-btn" data-picker-shape="${s.id}" title="${s.name}">${SHAPE_ICONS[s.id] || SHAPE_ICONS.rect}</button>
    `).join('')}
  `;
  shapesRoot.querySelectorAll('[data-picker-shape]').forEach(btn => {
    btn.onclick = () => {
      const val = btn.dataset.pickerShape;
      if (!val) {
        pickerShapesSelected = [];
      } else {
        const idx = pickerShapesSelected.indexOf(val);
        if (idx >= 0) pickerShapesSelected.splice(idx, 1);
        else pickerShapesSelected.push(val);
      }
      shapesRoot.querySelectorAll('[data-picker-shape]').forEach(b => {
        b.classList.toggle('active', pickerShapesSelected.includes(b.dataset.pickerShape));
      });
      renderPickerItems();
    };
  });

  renderPickerItems();
  document.getElementById('catalogPickerModal').style.display = 'flex';
}

function renderPickerItems() {
  const root = document.getElementById('pickerItemsRoot');
  const catalog = DB.getStampCatalog();
  let items = catalog.items.slice();

  if (pickerBrandsSelected.length) {
    items = items.filter(i => pickerBrandsSelected.includes(i.brandId));
  }
  if (pickerShapesSelected.length) {
    items = items.filter(i => pickerShapesSelected.includes(i.shapeId));
  }

  if (!items.length) {
    root.innerHTML = '<p class="muted" style="padding:8px">Нет оснасток по выбранным фильтрам.</p>';
    return;
  }

  root.innerHTML = items.map(item => {
    const brand = catalog.brands.find(b => b.id === item.brandId);
    const shape = catalog.shapes.find(s => s.id === item.shapeId);
    const checked = pickerItemsSelected.includes(item.id);
    return `
      <div class="catalog-picker-item">
        <input type="checkbox" data-picker-item="${item.id}" ${checked ? 'checked' : ''} style="width:auto">
        <div>
          <div class="cp-name">${item.name}</div>
          <div class="cp-meta">${brand ? brand.name : ''} · ${shape ? shape.name : ''} · ${item.size || ''} · клише ${item.sizeCliche || '—'}</div>
        </div>
        <div style="text-align:right;font-size:12px;color:#334155">Готовый: <b>${(item.priceKit || 0).toFixed(2)}</b></div>
        <div style="text-align:right;font-size:12px;color:#334155">Клише: <b>${(item.priceCliche || 0).toFixed(2)}</b></div>
      </div>
    `;
  }).join('');

  root.querySelectorAll('[data-picker-item]').forEach(cb => {
    cb.onchange = () => {
      const id = cb.dataset.pickerItem;
      if (cb.checked) {
        if (!pickerItemsSelected.includes(id)) pickerItemsSelected.push(id);
      } else {
        pickerItemsSelected = pickerItemsSelected.filter(x => x !== id);
      }
    };
  });
}

document.getElementById('catalogPickerApplyBtn').onclick = () => {
  const catalog = DB.getStampCatalog();
  const newBodies = [];

  pickerItemsSelected.forEach(id => {
    const item = catalog.items.find(i => i.id === id);
    if (!item) return;
    const brand = catalog.brands.find(b => b.id === item.brandId);
    const shape = catalog.shapes.find(s => s.id === item.shapeId);

    const old = modalBodies.find(b => b.catalogItemId === item.id);
    const cliches = old && Array.isArray(old.cliches) ? old.cliches : [];
    const shareClichesGroup = old ? old.shareClichesGroup : null;
    const pad = old && old.pad
      ? old.pad
      : {
          image: item.imagePad || '',
          price: item.pricePad || 0
        };

    newBodies.push({
      catalogItemId: item.id,
      name: item.name,
      brandId: item.brandId,
      brandName: brand ? brand.name : '',
      shapeId: item.shapeId,
      shapeName: shape ? shape.name : '',
      size: item.size || '',
      sizeCliche: item.sizeCliche || '',
      purpose: item.purpose || '',
      image: item.imageStamp || '',
      images: (item.images && typeof item.images === 'object') ? { ...item.images } : {},
      padImage: item.imagePad || '',
      priceKit: item.priceKit || 0,
      priceBody: item.priceBody || 0,
      pricePad: item.pricePad || 0,
      priceCliche: item.priceCliche || 0,
      hasCliche: item.hasCliche !== false,
      priceAdd: item.priceBody || 0,
      cliches: cliches,
      shareClichesGroup: shareClichesGroup,
      pad: pad
    });
  });

  modalBodies = newBodies;
  renderBodiesEditor();
  markProductDirty();
  document.getElementById('catalogPickerModal').style.display = 'none';
};

document.getElementById('catalogPickerCancelBtn').onclick = () => {
  document.getElementById('catalogPickerModal').style.display = 'none';
};

/* ============ ЦЕНЫ ============ */
function renderPrices() {
  const root = document.getElementById('pricesRoot');
  const c = CALC_CONFIG;
  const tiersRows = c.colorTiers.map((t, i) => `
    <div class="variant-row" style="grid-template-columns: 80px 1fr 1fr;">
      <div style="display:flex;align-items:center;font-size:13px;color:#475569">${t.qty} шт</div>
      <input type="number" step="0.01" id="ctPrice1_${i}" value="${t.price1}">
      <input type="number" step="0.01" id="ctPrice2_${i}" value="${t.price2}">
    </div>
  `).join('');
  const paperRows = Object.keys(c.paperPrices).map(d => `
    <label>Бумага ${d} г/м² (BYN/лист A4)
      <input type="number" step="0.01" id="pPaper${d}" value="${c.paperPrices[d]}">
    </label>
  `).join('');
  const photoTierRows = (c.photoDiscountTiers || []).map((t, i) => `
    <label>От ${t.minQty} шт — скидка %
      <input type="number" step="1" id="pPhotoTier${i}" value="${t.discount}">
    </label>
  `).join('');

  root.innerHTML = `
    <h3>Ч/Б печать</h3>
    <div class="settings-form">
      <label>Цена печати A4, 1 сторона (BYN)
        <input type="number" step="0.01" id="pBlackA4" value="${c.priceBlackA4Single}">
      </label>
            <label>Множители формата (× к A4)
        <div class="variant-row" style="grid-template-columns: 1fr 1fr 1fr 1fr;gap:8px;margin-top:6px">
          <label style="font-size:12px;color:#475569">A3<input type="number" step="0.01" id="pBlackMultA3" value="${c.blackFormatMultipliers['A3']}"></label>
          <label style="font-size:12px;color:#475569">SRA3<input type="number" step="0.01" id="pBlackMultSRA3" value="${c.blackFormatMultipliers['SRA3'] != null ? c.blackFormatMultipliers['SRA3'] : (c.blackFormatMultipliers['A3'] || 2.0)}"></label>
          <label style="font-size:12px;color:#475569">A5<input type="number" step="0.01" id="pBlackMultA5" value="${c.blackFormatMultipliers['A5']}"></label>
          <label style="font-size:12px;color:#475569">A6<input type="number" step="0.01" id="pBlackMultA6" value="${c.blackFormatMultipliers['A6']}"></label>
        </div>
      </label>
    </div>

    <h3 style="margin-top:24px">Бумага по плотности (для ч/б)</h3>
    <div class="settings-form">${paperRows}</div>

    <h3 style="margin-top:24px">Скидки для Ч/Б по тиражу</h3>
    ${c.discountTiers.map((t, i) => `
      <label>От ${t.minQty} шт — скидка %
        <input type="number" step="1" id="pTier${i}" value="${t.discount}">
      </label>`).join('')}

    <h3 style="margin-top:24px">Скидки для фотографий по тиражу</h3>
    ${photoTierRows}

    <h3 style="margin-top:32px">Тарифная сетка цветной печати (SRA3, 300 г/м²)</h3>
    <div style="max-width:600px;margin-bottom:16px">
      <div class="variant-row" style="grid-template-columns: 80px 1fr 1fr;font-size:13px;color:#475569;font-weight:600">
        <div>Тираж</div><div>1-сторонняя</div><div>2-сторонняя</div>
      </div>
      ${tiersRows}
    </div>

    <h3 style="margin-top:32px">Постобработка (за весь тираж)</h3>
    <div class="settings-form">
      <label>Резка на формат (BYN)
        <input type="number" step="0.01" id="pCutCost" value="${c.cutCost !== undefined ? c.cutCost : 9}">
      </label>
      <label>Биговка, 1 сгиб (BYN)
        <input type="number" step="0.01" id="pFoldCost" value="${c.foldCost !== undefined ? c.foldCost : 9}">
      </label>
      <label>Скрепка (BYN)
        <input type="number" step="0.01" id="pStapleCost" value="${c.stapleCost !== undefined ? c.stapleCost : 9}">
      </label>
    </div>
  `;
}

document.getElementById('savePricesBtn').onclick = () => {
  CALC_CONFIG.priceBlackA4Single = parseFloat(document.getElementById('pBlackA4').value);
    CALC_CONFIG.blackFormatMultipliers = {
    'A4': 1.0,
    'A3': parseFloat(document.getElementById('pBlackMultA3').value) || 2.0,
    'SRA3': parseFloat(document.getElementById('pBlackMultSRA3').value) || 2.0,
    'A5': parseFloat(document.getElementById('pBlackMultA5').value) || 0.5,
    'A6': parseFloat(document.getElementById('pBlackMultA6').value) || 0.3
  };
  Object.keys(CALC_CONFIG.paperPrices).forEach(d => {
    CALC_CONFIG.paperPrices[d] = parseFloat(document.getElementById('pPaper' + d).value);
  });
  CALC_CONFIG.discountTiers.forEach((t, i) => {
    t.discount = parseInt(document.getElementById('pTier' + i).value);
  });
  if (CALC_CONFIG.photoDiscountTiers) {
    CALC_CONFIG.photoDiscountTiers.forEach((t, i) => {
      t.discount = parseInt(document.getElementById('pPhotoTier' + i).value);
    });
  }
  CALC_CONFIG.colorTiers.forEach((t, i) => {
    t.price1 = parseFloat(document.getElementById('ctPrice1_' + i).value) || 0;
    t.price2 = parseFloat(document.getElementById('ctPrice2_' + i).value) || 0;
  });
  CALC_CONFIG.cutCost = parseFloat(document.getElementById('pCutCost').value) || 0;
  CALC_CONFIG.foldCost = parseFloat(document.getElementById('pFoldCost').value) || 0;
  CALC_CONFIG.stapleCost = parseFloat(document.getElementById('pStapleCost').value) || 0;
  saveCalcConfig();
  alert('Цены сохранены ✅');
};

/* ============ UPLOAD ============ */
const UPLOAD_FOLDERS = ['products', 'bodies', 'cliches', 'pads', 'cards', 'photos', 'chips', 'brand'];
const UPLOAD_FOLDER_LABELS = {
  products: 'Картинки товаров', bodies: 'Оснастки', cliches: 'Клише', pads: 'Подушки',
  cards: 'Варианты визиток', photos: 'Фотографии', chips: 'Чипы', brand: 'Бренд / логотип'
};

function setUploadStatus(text, ok) {
  const el = document.getElementById('uploadStatus');
  if (!el) return;
  el.textContent = text || '';
  el.style.color = ok === false ? '#dc2626' : (ok === true ? '#16a34a' : '#64748b');
}

function initUpload() {
  const folderSel = document.getElementById('uploadFolder');
  const listSel   = document.getElementById('listFolder');
  const pickerSel = document.getElementById('folderPickerFolder');
  if (!folderSel || !listSel) return;

  const opts = UPLOAD_FOLDERS.map(k => `<option value="${k}">${UPLOAD_FOLDER_LABELS[k]}</option>`).join('');
  folderSel.innerHTML = opts;
  listSel.innerHTML   = opts;
  if (pickerSel) pickerSel.innerHTML = opts;

  listSel.onchange = refreshFilesList;
  if (pickerSel) pickerSel.onchange = fillPickerFiles;

  const mkdirsBtn = document.getElementById('mkdirsBtn');
if (mkdirsBtn) mkdirsBtn.onclick = async () => {
  setUploadStatus('Создаю папки…');
  try {
    // 1) Базовые папки images/{products,bodies,cliches,...}
    const res1 = await apiFetch('api/mkdirs.php');
    const data1 = await res1.json();

    // 2) Вложенные папки images/catalog/{brand}/{shape}/{id}/
    const catalog = DB.getStampCatalog();
    const items = catalog.items.map(i => ({ brandId: i.brandId, shapeId: i.shapeId, id: i.id }));
    let catalogOk = true;
    let catalogErr = '';
    if (items.length) {
      try {
        const res2 = await apiFetch('api/catalog-sync.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'full', items })
        });
        const data2 = await res2.json();
        catalogOk = data2.ok;
        if (!data2.ok) catalogErr = (data2.errors || []).join('; ');
      } catch (e) {
        catalogOk = false;
        catalogErr = e.message;
      }
    }

    const created = (data1.created || []).join(', ');
    const parts = [];
    if (created) parts.push('Базовые: ' + created);
    if (items.length) parts.push('Каталог: ' + (catalogOk ? 'синхронизирован' : 'ошибка — ' + catalogErr));
    setUploadStatus(parts.length ? parts.join(' | ') : 'Все папки уже существуют', catalogOk);
    refreshFilesList();
  } catch (e) {
    setUploadStatus('Ошибка сети: ' + e.message, false);
  }
};

  const uploadBtn = document.getElementById('uploadBtn');
  if (uploadBtn) uploadBtn.onclick = async () => {
    const folder = folderSel.value;
    const fileInput = document.getElementById('uploadFileInput');
    if (!fileInput.files.length) { setUploadStatus('Выберите файл', false); return; }
    const fd = new FormData();
    fd.append('folder', folder);
    fd.append('file', fileInput.files[0]);
    setUploadStatus('Загружаю…');
    try {
      const res = await apiFetch('api/upload.php', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.ok) {
        setUploadStatus('Загружено: ' + data.url, true);
        fileInput.value = '';
        listSel.value = folder;
        refreshFilesList();
      } else {
        setUploadStatus('Ошибка: ' + (data.error || 'неизвестно'), false);
      }
    } catch (e) {
      setUploadStatus('Ошибка сети: ' + e.message, false);
    }
  };

  const refreshBtn = document.getElementById('refreshListBtn');
  if (refreshBtn) refreshBtn.onclick = refreshFilesList;
  refreshFilesList();
}

async function refreshFilesList() {
  const listSel = document.getElementById('listFolder');
  const root = document.getElementById('filesList');
  if (!listSel || !root) return;
  const folder = listSel.value;
  root.innerHTML = '<p class="muted">Загрузка списка…</p>';
  try {
    const res = await apiFetch('api/list-files.php?folder=' + encodeURIComponent(folder));
    const data = await res.json();
    if (!data.ok) {
      root.innerHTML = '<p class="muted">Ошибка: ' + (data.error || '') + '</p>';
      return;
    }
    const files = data.files || [];
    if (!files.length) {
      root.innerHTML = '<p class="muted">Файлов в этой папке пока нет. Загрузите выше.</p>';
      return;
    }
    root.innerHTML = files.map(f => `
      <div class="upload-file-row">
        <img src="${f.url}" alt="${f.name}" class="upload-thumb" onerror="this.style.display='none'">
        <span>${f.name}</span>
        <code>${f.url}</code>
        <button class="btn btn-small btn-outline" data-copy="${f.url}">Копировать URL</button>
        <button class="btn btn-danger btn-small" data-del-file="${folder}" data-name="${f.name}">✕</button>
      </div>
    `).join('');
    root.querySelectorAll('[data-copy]').forEach(btn => {
      btn.onclick = () => { copyToClipboard(btn.dataset.copy); btn.textContent = 'Скопировано'; setTimeout(() => btn.textContent = 'Копировать URL', 1200); };
    });
    root.querySelectorAll('[data-del-file]').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('Удалить файл с сервера?')) return;
        const fd = new FormData();
        fd.append('folder', btn.dataset.delFile);
        fd.append('name', btn.dataset.name);
        try {
          const r = await apiFetch('api/delete-file.php', { method: 'POST', body: fd });
          const d = await r.json();
          if (d.ok) refreshFilesList();
          else alert('Ошибка удаления: ' + (d.error || ''));
        } catch (e) { alert('Ошибка сети: ' + e.message); }
      };
    });
  } catch (e) {
    root.innerHTML = '<p class="muted">Ошибка сети: ' + e.message + '</p>';
  }
}

function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text);
  } else {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

const pickFromFolderBtn = document.getElementById('pickFromFolderBtn');
if (pickFromFolderBtn) pickFromFolderBtn.onclick = () => {
  document.getElementById('folderPickerModal').style.display = 'flex';
  fillPickerFiles();
};

async function fillPickerFiles() {
  const folderSel = document.getElementById('folderPickerFolder');
  const fileSel = document.getElementById('folderPickerFile');
  if (!folderSel || !fileSel) return;
  const folder = folderSel.value;
  fileSel.innerHTML = '<option value="">— загрузка… —</option>';
  try {
    const res = await apiFetch('api/list-files.php?folder=' + encodeURIComponent(folder));
    const data = await res.json();
    if (!data.ok) {
      fileSel.innerHTML = '<option value="">Ошибка: ' + (data.error || '') + '</option>';
      return;
    }
    const files = data.files || [];
    fileSel.innerHTML = files.length
      ? files.map(f => `<option value="${f.url}">${f.name}</option>`).join('')
      : '<option value="">— файлов нет —</option>';
  } catch (e) {
    fileSel.innerHTML = '<option value="">Ошибка сети</option>';
  }
}

const folderPickerConfirmBtn = document.getElementById('folderPickerConfirmBtn');
if (folderPickerConfirmBtn) folderPickerConfirmBtn.onclick = () => {
  const url = document.getElementById('folderPickerFile').value;
  if (!url) { alert('Файл не выбран'); return; }
  const prodImageInput = document.getElementById('prodImage');
  prodImageInput.value = url;
  prodImageInput.dispatchEvent(new Event('input', { bubbles: true }));
  prodImageInput.dispatchEvent(new Event('change', { bubbles: true }));
  markProductDirty();
  document.getElementById('folderPickerModal').style.display = 'none';
};
const folderPickerCancelBtn = document.getElementById('folderPickerCancelBtn');
if (folderPickerCancelBtn) folderPickerCancelBtn.onclick = () => {
  document.getElementById('folderPickerModal').style.display = 'none';
};

/* ============ НАСТРОЙКИ ============ */
function loadSettings() {
  const s = DB.getSettings();
  if (document.getElementById('setEmail')) document.getElementById('setEmail').value = s.email;
  if (document.getElementById('setViber')) document.getElementById('setViber').value = s.viberPhone;
}
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
if (saveSettingsBtn) saveSettingsBtn.onclick = () => {
  DB.setSettings({
    email: document.getElementById('setEmail').value.trim(),
    viberPhone: document.getElementById('setViber').value.trim()
  });
  alert('Настройки сохранены ✅');
};

const changePassBtn = document.getElementById('changePassBtn');
if (changePassBtn) changePassBtn.onclick = async () => {
  const p1 = document.getElementById('newPass').value;
  const p2 = document.getElementById('newPass2').value;
  if (p1.length < 4) { alert('Пароль слишком короткий (мин. 4 символа)'); return; }
  if (p1 !== p2) { alert('Пароли не совпадают'); return; }

  try {
    const res = await apiFetch('api/save-password.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: p1 })
    });
    const data = await res.json();
    if (data.ok) {
      alert('Пароль изменён ✅ Работает на всех устройствах.');
      document.getElementById('newPass').value = '';
      document.getElementById('newPass2').value = '';
    } else {
      alert('Ошибка: ' + (data.error || 'не удалось сохранить'));
    }
  } catch (e) {
    alert('Ошибка сети: ' + e.message);
  }
};

/* ============ SITEMAP ============ */
const generateSitemapBtn = document.getElementById('generateSitemapBtn');
if (generateSitemapBtn) generateSitemapBtn.onclick = async () => {
  const status = document.getElementById('sitemapStatus');
  if (status) { status.textContent = 'Генерирую…'; status.style.color = '#64748b'; }
  try {
    const res = await apiFetch('api/generate-sitemap.php');
    const data = await res.json();
    if (data.ok) {
      if (status) {
        status.textContent = `Готово. URL: ${data.urls}. Файл: ${data.path}`;
        status.style.color = '#16a34a';
      }
    } else {
      if (status) {
        status.textContent = 'Ошибка: ' + (data.error || 'неизвестно');
        status.style.color = '#dc2626';
      }
    }
  } catch (e) {
    if (status) { status.textContent = 'Ошибка сети: ' + e.message; status.style.color = '#dc2626'; }
  }
};
/* ============ СПИСОК СЕРВЕРНЫХ БЭКАПОВ ============ */
async function refreshServerBackups() {
  const root = document.getElementById('serverBackupsList');
  const status = document.getElementById('serverBackupStatus');
  if (!root) return;

  root.innerHTML = '<p class="muted" style="font-size:13px">Загрузка списка…</p>';
  if (status) { status.textContent = ''; status.style.color = '#64748b'; }

  try {
    const res = await apiFetch('api/list-backups.php');
    const data = await res.json();
    if (!data.ok) {
      root.innerHTML = '<p class="muted" style="color:#dc2626">Ошибка: ' + (data.error || 'неизвестно') + '</p>';
      return;
    }
    const list = data.backups || [];
    if (!list.length) {
      root.innerHTML = '<p class="muted" style="font-size:13px">Бэкапов пока нет. Создайте первый.</p>';
      return;
    }
    root.innerHTML = `
      <table class="products-table" style="font-size:13px">
        <thead><tr>
          <th>Дата</th><th>Причина</th><th>Файлы</th><th>Размер</th><th></th>
        </tr></thead>
        <tbody>
        ${list.map(b => {
          const meta = b.meta || {};
          const date = meta.created_at ? new Date(meta.created_at).toLocaleString('ru-RU') : b.folder;
          const reason = meta.reason || '—';
          const files = (b.files || []).join(', ');
          const size = b.size ? (b.size / 1024).toFixed(1) + ' КБ' : '—';
          return `<tr>
            <td>${date}</td>
            <td>${reason}</td>
            <td><code style="font-size:11px">${files || '—'}</code></td>
            <td>${size}</td>
            <td style="white-space:nowrap">
              <a class="btn btn-small btn-outline" href="api/list-backups.php?download=${encodeURIComponent(b.folder)}&token=${encodeURIComponent(getAdminToken())}" download>Скачать</a>
              <button class="btn btn-small btn-danger" data-restore-backup="${encodeURIComponent(b.folder)}">Восстановить</button>
            </td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    `;

    root.querySelectorAll('[data-restore-backup]').forEach(btn => {
      btn.onclick = async () => {
        const folder = decodeURIComponent(btn.dataset.restoreBackup);
        if (!confirm('Восстановить из бэкапа «' + folder + '»?\n\nТекущие файлы data/*.json будут перезаписаны. Перед восстановлением создайте свежий бэкап.')) return;
        if (!confirm('Точно восстановить? Это перезапишет products.json, categories.json, stamp-catalog.json.')) return;

        btn.disabled = true;
        btn.textContent = 'Восстановление…';
        try {
          const res2 = await apiFetch('api/restore-backup.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ folder: folder })
          });
          const data2 = await res2.json();
          if (data2.ok) {
            alert('Восстановлено ✅ Страница будет перезагружена.');
            location.reload();
          } else {
            alert('Ошибка: ' + (data2.error || 'неизвестно'));
            btn.disabled = false;
            btn.textContent = 'Восстановить';
          }
        } catch (e) {
          alert('Ошибка сети: ' + e.message);
          btn.disabled = false;
          btn.textContent = 'Восстановить';
        }
      };
    });
  } catch (e) {
    root.innerHTML = '<p class="muted" style="color:#dc2626">Ошибка сети: ' + e.message + '</p>';
  }
}

const refreshServerBackupsBtn = document.getElementById('refreshServerBackupsBtn');
if (refreshServerBackupsBtn) refreshServerBackupsBtn.onclick = refreshServerBackups;

const createServerBackupBtn = document.getElementById('createServerBackupBtn');
if (createServerBackupBtn) createServerBackupBtn.onclick = async () => {
  const status = document.getElementById('serverBackupStatus');
  if (status) { status.textContent = 'Создаю бэкап…'; status.style.color = '#64748b'; }
  createServerBackupBtn.disabled = true;
  try {
    const res = await apiFetch('api/backup.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'manual' })
    });
    const data = await res.json();
    if (data.ok) {
      if (status) { status.textContent = 'Бэкап создан: ' + data.path; status.style.color = '#16a34a'; }
      refreshServerBackups();
    } else {
      if (status) { status.textContent = 'Ошибка: ' + (data.error || 'неизвестно'); status.style.color = '#dc2626'; }
    }
  } catch (e) {
    if (status) { status.textContent = 'Ошибка сети: ' + e.message; status.style.color = '#dc2626'; }
  } finally {
    createServerBackupBtn.disabled = false;
  }
};

// При загрузке — подтянуть список бэкапов
document.addEventListener('DOMContentLoaded', () => {
  refreshServerBackups();
});
/* ============ КАТАЛОГ ОСНАСТОК ============ */
const SHAPE_ICONS = {
  all: `<svg viewBox="0 0 24 24"><path d="M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z"/></svg>`,
  rect: `<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="1.5"/></svg>`,
  square: `<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="1.5"/></svg>`,
  oval: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="6"/></svg>`,
  tri: `<svg viewBox="0 0 24 24"><path d="M12 4 L21 20 L3 20 Z"/></svg>`,
  round: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>`
};

let catalogBrandFilter = '';
let catalogShapeFilter = '';
let editingCatalogPadsId = null;

function initCatalog() {
  const brandSel = document.getElementById('catalogBrandFilter');
  const shapeIconsRoot = document.getElementById('catalogShapeFilterIcons');
  if (!brandSel) return;

  const catalog = DB.getStampCatalog();

  brandSel.innerHTML = '<option value="">Все бренды</option>' +
    catalog.brands.map(b => `<option value="${b.id}">${b.name}</option>`).join('');

  brandSel.onchange = () => { catalogBrandFilter = brandSel.value; renderStampCatalog(); };

  if (shapeIconsRoot) {
    shapeIconsRoot.innerHTML = `
      <button type="button" class="shape-icon-btn ${catalogShapeFilter === '' ? 'active' : ''}" data-shape="" title="Все формы">${SHAPE_ICONS.all}</button>
      ${catalog.shapes.map(s => `
        <button type="button" class="shape-icon-btn ${catalogShapeFilter === s.id ? 'active' : ''}" data-shape="${s.id}" title="${s.name}">${SHAPE_ICONS[s.id] || SHAPE_ICONS.rect}</button>
      `).join('')}
    `;
    shapeIconsRoot.querySelectorAll('.shape-icon-btn').forEach(btn => {
      btn.onclick = () => {
        catalogShapeFilter = btn.dataset.shape;
        shapeIconsRoot.querySelectorAll('.shape-icon-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderStampCatalog();
      };
    });
  }

  const addBtn = document.getElementById('addCatalogItemBtn');
  if (addBtn) addBtn.onclick = () => addCatalogItem();

  const saveCatalogBtn = document.getElementById('saveCatalogBtn');
  if (saveCatalogBtn) saveCatalogBtn.onclick = saveStampCatalogToServer;

  const syncBtn = document.getElementById('syncCatalogDirsBtn');
  if (syncBtn) syncBtn.onclick = syncCatalogDirs;

  const padsSave = document.getElementById('catPadsSaveBtn');
  const padsCancel = document.getElementById('catPadsCancelBtn');
  if (padsSave) padsSave.onclick = saveCatalogPads;
  if (padsCancel) padsCancel.onclick = closeCatalogPadsModal;

  renderStampCatalog();
  loadStampCatalogFromServer();
}

function addCatalogItem() {
  const catalog = DB.getStampCatalog();
  const brandId = catalogBrandFilter || (catalog.brands[0] ? catalog.brands[0].id : 'colop');
  const shapeId = catalogShapeFilter || (catalog.shapes[0] ? catalog.shapes[0].id : 'rect');

  const colors = Array.isArray(catalog.colors) && catalog.colors.length ? catalog.colors : STAMP_COLORS_FALLBACK();
  const pads = colors.map(c => ({
    id: 'pad-cat-' + Date.now() + '-' + c.id,
    colorId: c.id,
    colorName: colorNameFem(c.id),
    price: 0,
    image: '',
    available: true
  }));
  const images = {};
  colors.forEach(c => { images[c.id] = ''; });

  const newItem = {
    id: 'cat-' + Date.now(),
    brandId, shapeId,
    name: 'Новая оснастка', size: '', sizeCliche: '', purpose: '',
    priceKit: 0, priceBody: 0, pricePad: 0, priceCliche: 0,
    hasCliche: true, imageStamp: '', imagePad: '',
    images: images,
    pads: pads
  };
  catalog.items.push(newItem);
  DB.setStampCatalog(catalog);
  syncCatalogItem(newItem);
  renderStampCatalog();
}

function STAMP_COLORS_FALLBACK() {
  return [
    { id: 'black',       name: 'Чёрный',     hex: '#0f172a' },
    { id: 'blue',        name: 'Синий',      hex: '#2563eb' },
    { id: 'red',         name: 'Красный',    hex: '#dc2626' },
    { id: 'green',       name: 'Зелёный',    hex: '#16a34a' },
    { id: 'transparent', name: 'Бесцветный', hex: '#e2e8f0' }
  ];
}

function colorNameFem(colorId) {
  switch (colorId) {
    case 'black': return 'Чёрная';
    case 'blue': return 'Синяя';
    case 'red': return 'Красная';
    case 'green': return 'Зелёная';
    case 'transparent': return 'Бесцветная';
    default: return '';
  }
}

function sizeClicheFromSize(size) {
  if (!size || typeof size !== 'string') return '';
  const s = size.trim();
  if (!s) return '';

  const roundMatch = s.match(/^Ø\s*(\d+(?:[.,]\d+)?)$/);
  if (roundMatch) {
    const d = parseFloat(roundMatch[1].replace(',', '.'));
    const nd = Math.max(0, d - 2);
    const ndStr = Number.isInteger(nd) ? String(nd) : nd.toFixed(1).replace('.', ',');
    return 'Ø ' + ndStr;
  }

  const parts = s.split(/\s*[×xX*]\s*/).filter(p => p !== '');
  if (parts.length >= 2) {
    const nums = parts.map(p => {
      const m = p.match(/(\d+(?:[.,]\d+)?)/);
      return m ? parseFloat(m[1].replace(',', '.')) : null;
    });
    if (nums.every(n => n !== null)) {
      const out = nums.map(n => {
        const nn = Math.max(0, n - 2);
        return Number.isInteger(nn) ? String(nn) : nn.toFixed(1).replace('.', ',');
      });
      return out.join(' × ');
    }
  }

  return '';
}

function nextShape(currentShape) {
  const catalog = DB.getStampCatalog();
  const order = catalog.shapes.map(s => s.id);
  const idx = order.indexOf(currentShape);
  return order[(idx + 1) % order.length] || order[0];
}

function renderStampCatalog() {
  const root = document.getElementById('catalogItemsRoot');
  if (!root) return;
  const catalog = DB.getStampCatalog();
  const colors = Array.isArray(catalog.colors) && catalog.colors.length
    ? catalog.colors
    : STAMP_COLORS_FALLBACK();

  let items = catalog.items.slice();

  if (catalogBrandFilter) items = items.filter(i => i.brandId === catalogBrandFilter);
  if (catalogShapeFilter) items = items.filter(i => i.shapeId === catalogShapeFilter);

  if (!items.length) {
    root.innerHTML = '<p class="muted">Нет оснасток по выбранным фильтрам.</p>';
    return;
  }

  const grouped = {};
  items.forEach(item => {
    const brand = catalog.brands.find(b => b.id === item.brandId);
    const shape = catalog.shapes.find(s => s.id === item.shapeId);
    const key = `${brand ? brand.name : '—'} / ${shape ? shape.name : '—'}`;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(item);
  });

  root.innerHTML = Object.keys(grouped).map(groupName => `
    <div style="margin-bottom:16px">
      <h3 style="margin:0 0 8px 0;font-size:16px">${groupName}</h3>
      <table class="products-table">
        <thead><tr>
          <th>Бренд</th><th>Форма</th><th>Цвета</th><th>Название</th><th>Размер</th><th>Размер клише</th>
          <th>Готовый</th><th>Оснастка</th><th>Клише</th><th>Подушки</th>
          <th>Клише?</th><th></th>
        </tr></thead>
        <tbody>
        ${grouped[groupName].map(item => {
          const shapeObj = catalog.shapes.find(s => s.id === item.shapeId);
          const icon = SHAPE_ICONS[item.shapeId] || SHAPE_ICONS.rect;
          const title = shapeObj ? shapeObj.name : 'Форма';
          const colorPills = colors.map(c =>
            `<span class="color-swatch" style="background:${c.hex};border:1px solid #cbd5e1;display:inline-block;width:14px;height:14px;border-radius:3px;margin-right:3px" title="${c.name}"></span>`
          ).join('');
          const pads = Array.isArray(item.pads) ? item.pads : [];
          const padsTotal = pads.length || colors.length;
          const padsAvailable = pads.filter(p => p.available !== false).length;
          return `
          <tr data-cat-row="${item.id}">
            <td>
              <select data-field="brandId" data-cat-id="${item.id}" class="cat-inline">
                ${catalog.brands.map(b => `<option value="${b.id}" ${item.brandId === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}
              </select>
            </td>
            <td style="text-align:center">
              <button type="button" class="shape-icon-cell" data-shape-toggle="${item.id}" title="${title} (клик — сменить форму)">${icon}</button>
            </td>
            <td style="white-space:nowrap">${colorPills}</td>
            <td><input data-field="name" data-cat-id="${item.id}" class="cat-inline" value="${item.name || ''}"></td>
            <td><input data-field="size" data-cat-id="${item.id}" class="cat-inline" value="${item.size || ''}" style="width:80px"></td>
            <td><input data-field="sizeCliche" data-cat-id="${item.id}" class="cat-inline" value="${item.sizeCliche || ''}" style="width:90px" placeholder="57 × 21"></td>
            <td><input type="number" step="0.01" data-field="priceKit" data-cat-id="${item.id}" class="cat-inline" value="${item.priceKit || 0}" style="width:70px"></td>
            <td><input type="number" step="0.01" data-field="priceBody" data-cat-id="${item.id}" class="cat-inline" value="${item.priceBody || 0}" style="width:70px"></td>
            <td><input type="number" step="0.01" data-field="priceCliche" data-cat-id="${item.id}" class="cat-inline" value="${item.priceCliche || 0}" style="width:70px"></td>
            <td>
              <button class="btn btn-small" title="Картинки и подушки по цветам" data-cat-pads="${item.id}">🛏 ${padsAvailable}/${padsTotal}</button>
            </td>
            <td style="text-align:center"><input type="checkbox" data-field="hasCliche" data-cat-id="${item.id}" ${item.hasCliche ? 'checked' : ''}></td>
            <td>
              <button class="btn btn-danger btn-small" data-cat-del="${item.id}">✕</button>
            </td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>
  `).join('');

  root.querySelectorAll('[data-field][data-cat-id]').forEach(el => {
    const handler = () => {
      const catalog = DB.getStampCatalog();
      const item = catalog.items.find(i => i.id === el.dataset.catId);
      if (!item) return;
      const field = el.dataset.field;
      if (field === 'hasCliche') item[field] = el.checked;
      else if (['priceKit','priceBody','pricePad','priceCliche'].includes(field)) item[field] = parseFloat(el.value) || 0;
      else item[field] = el.value;
      if (field === 'size') {
        const autoCliche = sizeClicheFromSize(item.size || '');
        item.sizeCliche = autoCliche;
        const clicheInput = root.querySelector(`input[data-field="sizeCliche"][data-cat-id="${item.id}"]`);
        if (clicheInput) clicheInput.value = autoCliche;
      }
      DB.setStampCatalog(catalog);
      if (field === 'brandId') {
        renderStampCatalog();
        syncCatalogItem(item);
      }
    };
    el.addEventListener('change', handler);
    if (el.tagName === 'INPUT' && el.type === 'text') el.addEventListener('blur', handler);
  });

  root.querySelectorAll('[data-shape-toggle]').forEach(btn => {
    btn.onclick = () => {
      const catalog = DB.getStampCatalog();
      const item = catalog.items.find(i => i.id === btn.dataset.shapeToggle);
      if (!item) return;
      item.shapeId = nextShape(item.shapeId);
      DB.setStampCatalog(catalog);
      syncCatalogItem(item);
      renderStampCatalog();
    };
  });

  root.querySelectorAll('[data-cat-pads]').forEach(btn => {
    btn.onclick = () => openCatalogPadsModal(btn.dataset.catPads);
  });

  root.querySelectorAll('[data-cat-del]').forEach(btn => {
    btn.onclick = () => {
      if (!confirm('Удалить оснастку из каталога?')) return;
      const catalog = DB.getStampCatalog();
      catalog.items = catalog.items.filter(i => i.id !== btn.dataset.catDel);
      DB.setStampCatalog(catalog);
      renderStampCatalog();
    };
  });
}

function openCatalogPadsModal(id) {
  const catalog = DB.getStampCatalog();
  const item = catalog.items.find(i => i.id === id);
  if (!item) return;

  editingCatalogPadsId = id;
  document.getElementById('catalogPadsTitle').textContent = 'Картинки оснастки и подушки: ' + item.name;

  const colors = Array.isArray(catalog.colors) && catalog.colors.length ? catalog.colors : STAMP_COLORS_FALLBACK();
  const folderPath = `catalog/${item.brandId}/${item.shapeId}/${item.id}`;

  if (!item.images || typeof item.images !== 'object') item.images = {};
  const imagesRoot = document.getElementById('catalogImagesRoot');
  imagesRoot.innerHTML = colors.map(c => {
    const inputId = `catImg_${c.id}`;
    const url = item.images[c.id] || '';
    return `
      <div style="display:grid;grid-template-columns:160px 1fr 42px;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed #e2e8f0">
        <div style="display:flex;align-items:center;gap:8px">
          <span class="color-swatch" style="background:${c.hex};border:1px solid #cbd5e1;display:inline-block;width:18px;height:18px;border-radius:4px"></span>
          <span style="font-size:13px;color:#475569">${c.name}</span>
        </div>
        <input placeholder="URL картинки оснастки" value="${url}" id="${inputId}" data-cat-img-field="${c.id}" style="width:100%">
        <button type="button" class="btn btn-small btn-outline" title="Загрузить" data-upload-target="${inputId}" data-upload-folder="${folderPath}/images">↑</button>
      </div>
    `;
  }).join('');

  if (!Array.isArray(item.pads)) item.pads = [];
  const padsRoot = document.getElementById('catalogPadsRoot');
  padsRoot.innerHTML = colors.map(c => {
    const existing = item.pads.find(p => p.colorId === c.id);
    const padId = existing ? existing.id : ('pad-' + item.id + '-' + c.id);
    const colorName = existing ? existing.colorName : colorNameFem(c.id);
    const price = existing ? existing.price : 0;
    const image = existing ? existing.image : '';
    const available = existing ? existing.available !== false : true;
    const inputId = `catPadImg_${c.id}`;
    return `
      <div class="pad-row" data-pad-id="${padId}" data-color-id="${c.id}"
           style="display:grid;grid-template-columns:160px 90px 1fr 42px 130px;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed #e2e8f0">
        <div style="display:flex;align-items:center;gap:8px">
          <span class="color-swatch" style="background:${c.hex};border:1px solid #cbd5e1;display:inline-block;width:18px;height:18px;border-radius:4px"></span>
          <span style="font-size:13px;color:#475569">${colorName}</span>
        </div>
        <input type="number" step="0.01" placeholder="Цена" value="${price}" data-pad-field="price" style="width:100%">
        <input placeholder="URL картинки" value="${image}" id="${inputId}" data-pad-field="image" style="width:100%">
        <button type="button" class="btn btn-small btn-outline" title="Загрузить" data-upload-target="${inputId}" data-upload-folder="${folderPath}/pads">↑</button>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#475569;white-space:nowrap">
          <input type="checkbox" data-pad-field="available" ${available ? 'checked' : ''} style="width:auto"> в наличии
        </label>
      </div>
    `;
  }).join('');

  document.getElementById('catalogPadsModal').style.display = 'flex';
}

function saveCatalogPads() {
  if (!editingCatalogPadsId) return;
  const catalog = DB.getStampCatalog();
  const item = catalog.items.find(i => i.id === editingCatalogPadsId);
  if (!item) return;

  const colors = Array.isArray(catalog.colors) && catalog.colors.length ? catalog.colors : STAMP_COLORS_FALLBACK();

  if (!item.images || typeof item.images !== 'object') item.images = {};
  let firstNonEmptyImage = '';
  document.querySelectorAll('#catalogImagesRoot input[data-cat-img-field]').forEach(inp => {
    const cid = inp.dataset.catImgField;
    const url = inp.value.trim();
    item.images[cid] = url;
    if (!firstNonEmptyImage && url) firstNonEmptyImage = url;
  });
  if (!item.imageStamp) item.imageStamp = firstNonEmptyImage;

  if (!Array.isArray(item.pads)) item.pads = [];
  const newPads = [];
  document.querySelectorAll('#catalogPadsRoot .pad-row').forEach(row => {
    const padId = row.dataset.padId;
    const colorId = row.dataset.colorId;
    const priceInp = row.querySelector('[data-pad-field="price"]');
    const imageInp = row.querySelector('[data-pad-field="image"]');
    const availInp = row.querySelector('[data-pad-field="available"]');
    newPads.push({
      id: padId,
      colorId: colorId,
      colorName: colorNameFem(colorId),
      price: parseFloat(priceInp.value) || 0,
      image: imageInp.value.trim(),
      available: availInp.checked
    });
  });
  item.pads = newPads;

  DB.setStampCatalog(catalog);
  closeCatalogPadsModal();
  renderStampCatalog();
}

function closeCatalogPadsModal() {
  document.getElementById('catalogPadsModal').style.display = 'none';
  editingCatalogPadsId = null;
}

async function syncCatalogDirs() {
  const status = document.getElementById('syncCatalogStatus');
  if (status) { status.textContent = 'Синхронизирую…'; status.style.color = '#64748b'; }
  const catalog = DB.getStampCatalog();
  const items = catalog.items.map(i => ({ brandId: i.brandId, shapeId: i.shapeId, id: i.id }));
  try {
    const res = await apiFetch('api/catalog-sync.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'full', items })
    });
    const data = await res.json();
    if (data.ok) {
      const created = (data.created || []).length;
      const deleted = (data.deleted || []).length;
      if (status) {
        status.textContent = `Готово. Создано: ${created}, удалено: ${deleted}`;
        status.style.color = '#16a34a';
      }
    } else {
      if (status) { status.textContent = 'Ошибка: ' + (data.error || (data.errors || []).join('; ')); status.style.color = '#dc2626'; }
    }
  } catch (e) {
    if (status) { status.textContent = 'Ошибка сети: ' + e.message; status.style.color = '#dc2626'; }
  }
}
async function saveStampCatalogToServer() {
  const status = document.getElementById('syncCatalogStatus');
  if (status) { status.textContent = 'Сохраняю каталог на сервер…'; status.style.color = '#64748b'; }

  const catalog = DB.getStampCatalog();

  const colors = Array.isArray(catalog.colors) && catalog.colors.length
    ? catalog.colors
    : STAMP_COLORS_FALLBACK();

  const payload = {
    catalog: {
      brands: catalog.brands || [],
      shapes: catalog.shapes || [],
      colors: colors,
      items: catalog.items || []
    }
  };

  try {
    const res = await apiFetch('api/save-stamp-catalog.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.ok) {
      if (status) {
        status.textContent = `Каталог сохранён. Оснасток: ${data.saved}. Файл: ${data.path}`;
        status.style.color = '#16a34a';
      }
    } else {
      if (status) {
        status.textContent = 'Ошибка: ' + (data.error || 'неизвестно');
        status.style.color = '#dc2626';
      }
    }
  } catch (e) {
    if (status) {
      status.textContent = 'Ошибка сети: ' + e.message;
      status.style.color = '#dc2626';
    }
  }
}

async function loadStampCatalogFromServer() {
  try {
    const res = await fetch('api/get-stamp-catalog.php');
    const data = await res.json();
    if (data.ok && data.catalog && Array.isArray(data.catalog.items)) {
      const local = localStorage.getItem('bm_stamp_catalog');
      if (!local) {
        DB.setStampCatalog(data.catalog);
        console.log('Каталог оснасток подтянут с сервера:', data.catalog.items.length);
        renderStampCatalog();
      }
    }
  } catch (e) {
    console.warn('Не удалось подтянуть stamp-catalog.json:', e.message);
  }
}

async function syncCatalogItem(item) {
  if (!item) return;
  try {
    await apiFetch('api/catalog-sync.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'single', item: { brandId: item.brandId, shapeId: item.shapeId, id: item.id } })
    });
  } catch (e) {
    console.warn('syncCatalogItem error:', e.message);
  }
}

document.addEventListener('focusin', (e) => {
  if (e.target.matches('#catalogItemsRoot td:nth-child(4) input.cat-inline')) {
    e.target.style.width = Math.min(500, Math.max(300, e.target.scrollWidth + 20)) + 'px';
  }
});

document.addEventListener('focusout', (e) => {
  if (e.target.matches('#catalogItemsRoot input.cat-inline')) {
    e.target.style.width = '';
  }
});
async function generateStaticIndex() {
  const status = document.getElementById('generateStaticStatus');
  if (status) { status.textContent = 'Генерирую…'; status.style.color = '#64748b'; }
  try {
    const res = await apiFetch('api/generate-static.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: 'index' })
    });
    const data = await res.json();
    if (data.ok) {
      if (status) {
        status.textContent = `Готово. Категорий: ${data.catalog_count}, товаров: ${data.products_count}, размер: ${(data.size/1024).toFixed(1)} КБ`;
        status.style.color = '#16a34a';
      }
    } else {
      if (status) { status.textContent = 'Ошибка: ' + (data.error || 'неизвестно'); status.style.color = '#dc2626'; }
    }
  } catch (e) {
    if (status) { status.textContent = 'Ошибка сети: ' + e.message; status.style.color = '#dc2626'; }
  }
}
/* ============ Выгрузка для Яндекс.Бизнеса (CSV) ============ */
const exportYandexBtn = document.getElementById('exportYandexBtn');
if (exportYandexBtn) {
  exportYandexBtn.onclick = async () => {
    const status = document.getElementById('exportYandexStatus');
    if (status) { status.textContent = 'Готовлю файл…'; status.style.color = '#64748b'; }

    try {
      // Используем apiFetch, чтобы передать X-Admin-Token
      const res = await apiFetch('api/export-yandex-csv.php');
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || 'Ошибка сервера');
      }
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'yandex-price-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (status) { status.textContent = 'Файл скачан ✅'; status.style.color = '#16a34a'; }
    } catch (e) {
      if (status) { status.textContent = 'Ошибка: ' + e.message; status.style.color = '#dc2626'; }
    }
  };
}