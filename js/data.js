/* ============================================================
 * data.js — данные по умолчанию + обёртка DB (localStorage)
 * + загрузка products.json / stamp-catalog.json с сервера (безопасно)
 *
 * P0-4: DEFAULT_PRODUCTS = [] — никаких фантомных товаров.
 * Если сервер недоступен и localStorage пуст — пользователь увидит
 * «Товаров пока нет» (одинаково у всех).
 * ============================================================ */

const DEFAULT_CATEGORIES = [
  { id: 'cat-1', name: 'Печати и Штампы', subcategories: [
    { id: 'sub-1-1', name: 'Печать для ИП' }, { id: 'sub-1-2', name: 'Печать для ЮЛ' },
    { id: 'sub-1-3', name: 'Штампы' }, { id: 'sub-1-4', name: 'Оснастки' },
    { id: 'sub-1-5', name: 'Датеры и Нумераторы' }, { id: 'sub-1-6', name: 'Факсимиле' }
  ]},
  { id: 'cat-2', name: 'Полиграфия', subcategories: [
    { id: 'sub-2-1', name: 'Визитки' }, { id: 'sub-2-2', name: 'Листовки' },
    { id: 'sub-2-3', name: 'Буклеты' }, { id: 'sub-2-4', name: 'Брошюры' }
  ]},
  { id: 'cat-3', name: 'Чипы для домофонов', subcategories: [
    { id: 'sub-3-1', name: 'Южук' }, { id: 'sub-3-2', name: '1990-2007' }, { id: 'sub-3-3', name: 'R-Fid' }
  ]},
  { id: 'cat-4', name: 'Печать фотографий', subcategories: [{ id: 'sub-4-1', name: 'Формат А6 (10×15 см)' }] },
  { id: 'cat-5', name: 'Штемпельная краска', subcategories: [
    { id: 'sub-5-1', name: 'Краска для подушек' }
  ]}
];

const CARD_QTY_TIERS = [24, 48, 96, 192, 288, 384, 480, 576, 672, 768, 864, 960];

/* P0-4: пустой каталог — только структура, без items.
   Если сервер вернёт данные — они перезапишут localStorage. */
const DEFAULT_STAMP_CATALOG = {
  brands: [
    { id: 'colop', name: 'COLOP' },
    { id: 'trodat', name: 'TRODAT' },
    { id: 'grm', name: 'GRM' }
  ],
  shapes: [
    { id: 'rect', name: 'Прямоугольные' },
    { id: 'square', name: 'Квадратные' },
    { id: 'oval', name: 'Овальные' },
    { id: 'tri', name: 'Треугольные' },
    { id: 'round', name: 'Круглые' }
  ],
  colors: [
    { id: 'black', name: 'Чёрный', hex: '#0f172a' },
    { id: 'blue', name: 'Синий', hex: '#2563eb' },
    { id: 'red', name: 'Красный', hex: '#dc2626' },
    { id: 'green', name: 'Зелёный', hex: '#16a34a' },
    { id: 'transparent', name: 'Бесцветный', hex: '#e2e8f0' }
  ],
  items: []
};

/* P0-4: пустой массив товаров.
   Если сервер недоступен — пользователь увидит «Товаров пока нет»,
   а не фантомные товары. */
const DEFAULT_PRODUCTS = [];

function normalizeProduct(p, cats) {
  if (p.productType) {
    return {
      ...p,
      sharedClichesGroups: p.sharedClichesGroups || {},
      bodies: p.bodies || [],
      pads: p.pads || [],
      cardVariants: p.cardVariants || [],
      bookletVariants: p.bookletVariants || [],
      flyerVariants: p.flyerVariants || [],
      photoVariants: p.photoVariants || [],
      photoPapers: p.photoPapers || [],
      photoFinishes: p.photoFinishes || [],
      paperOptions: p.paperOptions || ['130', '170', '250'],
      foldsOptions: p.foldsOptions || [1, 2],
      cutAllowed: p.cutAllowed !== undefined ? p.cutAllowed : true
    };
  }

  const name = (p.name || '').toLowerCase();
  const subId = p.subcategoryId || '';

  if (subId === 'sub-4-1' || name.includes('фотограф')) {
    return { ...p, productType: 'photo', sharedClichesGroups: p.sharedClichesGroups || {}, photoVariants: p.photoVariants || [],
      photoPapers: p.photoPapers || [], photoFinishes: p.photoFinishes || [],
      bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [] };
  }
  if (subId === 'sub-3-1' || subId === 'sub-3-2' || subId === 'sub-3-3' || name.includes('чип') || name.includes('домофон')) {
    return { ...p, productType: 'chip', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [] };
  }
  if (subId === 'sub-5-1' || name.includes('краск')) {
    return { ...p, productType: 'paint', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [] };
  }
  if (subId === 'sub-1-3' || subId === 'sub-1-4' || subId === 'sub-1-5' || subId === 'sub-1-6') {
    return { ...p, productType: 'stamp', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [] };
  }
  if (subId === 'sub-1-1' || subId === 'sub-1-2') {
    return { ...p, productType: 'seal', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [] };
  }
  if (subId === 'sub-2-1' || name.includes('визитк')) {
    return { ...p, productType: 'card', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: p.cardVariants || [], bookletVariants: [], flyerVariants: [] };
  }
  if (subId === 'sub-2-3' || name.includes('буклет')) {
    return { ...p, productType: 'booklet', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: p.bookletVariants || [], flyerVariants: [],
      paperOptions: p.paperOptions || ['130', '170', '250'],
      foldsOptions: p.foldsOptions || [1, 2],
      cutAllowed: p.cutAllowed !== undefined ? p.cutAllowed : true };
  }
  if (subId === 'sub-2-4' || name.includes('брошюр')) {
    return { ...p, productType: 'brochure', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [],
      paperOptions: p.paperOptions || ['130', '170', '250'],
      stapleAllowed: p.stapleAllowed !== undefined ? p.stapleAllowed : true };
  }
  if (subId === 'sub-2-2' || name.includes('листовк')) {
    return { ...p, productType: 'flyer', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [],
      paperOptions: p.paperOptions || ['130', '170', '250'],
      foldsOptions: [],
      cutAllowed: p.cutAllowed !== undefined ? p.cutAllowed : true };
  }

  if (name.includes('штамп')) return { ...p, productType: 'stamp', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [] };
  if (name.includes('печат') && !name.includes('печать 4')) return { ...p, productType: 'seal', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [] };

  const cat = cats.find(c => c.id === p.categoryId);
  if (cat && cat.id === 'cat-1') return { ...p, productType: 'stamp', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: [], bookletVariants: [], flyerVariants: [] };

  return { ...p, productType: 'card', sharedClichesGroups: p.sharedClichesGroups || {}, bodies: p.bodies || [], pads: p.pads || [], cardVariants: p.cardVariants || [], bookletVariants: [], flyerVariants: [] };
}

const DB = {
  getCategories() {
    const raw = localStorage.getItem('bm_categories');
    return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
  },
  setCategories(c) { localStorage.setItem('bm_categories', JSON.stringify(c)); },

  getProducts() {
    const raw = localStorage.getItem('bm_products');
    const cats = this.getCategories();
    const base = raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(DEFAULT_PRODUCTS));
    return base.map(p => normalizeProduct(p, cats));
  },
  setProducts(p) { localStorage.setItem('bm_products', JSON.stringify(p)); },

  getSettings() {
    const DEFAULTS = {
      telegramToken: '',
      telegramChatId: '',
      email: 'gazeta_media@mail.ru',
      viberPhone: '+375292243243'
    };
    const raw = localStorage.getItem('bm_settings');
    if (!raw) return { ...DEFAULTS };
    try {
      const stored = JSON.parse(raw);
      return {
        ...DEFAULTS,
        ...stored,
        email: (stored.email && String(stored.email).trim()) || DEFAULTS.email,
        viberPhone: (stored.viberPhone && String(stored.viberPhone).trim()) || DEFAULTS.viberPhone
      };
    } catch (e) {
      return { ...DEFAULTS };
    }
  },
  setSettings(s) { localStorage.setItem('bm_settings', JSON.stringify(s)); },

  getStampCatalog() {
    const raw = localStorage.getItem('bm_stamp_catalog');
    return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(DEFAULT_STAMP_CATALOG));
  },
  setStampCatalog(c) { localStorage.setItem('bm_stamp_catalog', JSON.stringify(c)); },

  /* ===== Загрузка данных с сервера (безопасно) ===== */
  loadProducts() {
    return fetch('api/get-products.php', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (data && data.ok === true) {
          const products = Array.isArray(data.products) ? data.products : [];
          localStorage.setItem('bm_products', JSON.stringify(products));
        }
      })
      .catch(() => {});
  },

  loadStampCatalog() {
    return fetch('api/get-stamp-catalog.php', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (data && data.ok === true) {
          const catalog = (data.catalog && Array.isArray(data.catalog.items))
            ? data.catalog
            : { brands: [], shapes: [], colors: [], items: [] };
          localStorage.setItem('bm_stamp_catalog', JSON.stringify(catalog));
        }
      })
      .catch(() => {});
  }
};