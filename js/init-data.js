/* ============================================================
 * init-data.js — тянет products.json / categories.json /
 * stamp-catalog.json с сервера и перезаписывает localStorage.
 *
 * Логика (P0-2 + оптимизация):
 *  1. При каждой загрузке страницы — fetch с сервера.
 *  2. Если сервер вернул ok:true — перезаписываем localStorage ВСЕГДА
 *     (даже если массив пустой — значит, данных больше нет).
 *  3. Если сервер вернул ok:false (ошибка) — НЕ трогаем localStorage
 *     (чтобы не потерять данные при временной недоступности).
 *  4. Если данные изменились — перезагружаем страницу ОДИН раз
 *     за сессию, чтобы скрипты страниц (product-*.js и т.д.)
 *     увидели свежие данные.
 *
 *  Оптимизация (для главной):
 *   - get-stamp-catalog.php НЕ тянется на главной (index.html) —
 *     каталог оснасток там не используется. Экономия ~50 КБ + 239 мс.
 *   - get-stamp-catalog.php тянется только на страницах товаров
 *     (product.php, product-*.html) и в админке (admin.html).
 * ============================================================ */
(function () {
  'use strict';

  /* ===== Определяем, на какой странице мы находимся ===== */
  const path = location.pathname;
  const isHomePage = /\/$|\/index\.html$/.test(path);
  const isAdminPage = /\/admin\.html$/.test(path);

  /* ===== Массив промисов ===== */
  const tasks = [];

  /* ===== products (тянем всегда — нужен для поиска, каталога) ===== */
  tasks.push(
    fetch('api/get-products.php', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (!data || data.ok !== true) return; // ошибка — не трогаем

        const products = Array.isArray(data.products) ? data.products : [];
        const raw = JSON.stringify(products);
        const old = localStorage.getItem('bm_products');

        // Всегда перезаписываем (даже если пусто)
        localStorage.setItem('bm_products', raw);

        if (old !== raw) {
          sessionStorage.setItem('bm_products_changed', '1');
        }
      })
      .catch(() => {})
  );

  /* ===== stamp-catalog (НЕ тянем на главной — там не нужен) ===== */
  if (!isHomePage || isAdminPage) {
    tasks.push(
      fetch('api/get-stamp-catalog.php', { cache: 'no-store' })
        .then(r => r.json())
        .then(data => {
          if (!data || data.ok !== true) return;

          // catalog может быть null (файла нет) → сохраняем пустой объект
          const catalog = (data.catalog && Array.isArray(data.catalog.items))
            ? data.catalog
            : { brands: [], shapes: [], colors: [], items: [] };

          const raw = JSON.stringify(catalog);
          const old = localStorage.getItem('bm_stamp_catalog');

          localStorage.setItem('bm_stamp_catalog', raw);

          if (old !== raw) {
            sessionStorage.setItem('bm_catalog_changed', '1');
          }
        })
        .catch(() => {})
    );
  }

  /* ===== categories (тянем всегда — нужен для чипсов) ===== */
  tasks.push(
    fetch('api/get-categories.php', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (!data || data.ok !== true) return;

        const categories = Array.isArray(data.categories) ? data.categories : [];
        const raw = JSON.stringify(categories);
        const old = localStorage.getItem('bm_categories');

        localStorage.setItem('bm_categories', raw);

        if (old !== raw) {
          sessionStorage.setItem('bm_categories_changed', '1');
        }
      })
      .catch(() => {})
  );

  /* ===== После всех загрузок ===== */
  Promise.all(tasks).then(() => {
    const changed =
      sessionStorage.getItem('bm_products_changed') === '1' ||
      sessionStorage.getItem('bm_catalog_changed') === '1' ||
      sessionStorage.getItem('bm_categories_changed') === '1';

    if (changed) {
      sessionStorage.removeItem('bm_products_changed');
      sessionStorage.removeItem('bm_catalog_changed');
      sessionStorage.removeItem('bm_categories_changed');

      // Перезагружаем ОДИН раз за сессию
      if (!sessionStorage.getItem('bm_data_loaded')) {
        sessionStorage.setItem('bm_data_loaded', '1');
        location.reload();
      }
    }
  });
})();