﻿(function () {
  'use strict';

  function ensureMeta(attr, name, content) {
    if (!content) return;
    let el = document.querySelector(`meta[${attr}="${name}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, name);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  }

  function ensureLink(rel, href) {
    if (!href) return;
    let el = document.querySelector(`link[rel="${rel}"]`);
    if (!el) {
      el = document.createElement('link');
      el.setAttribute('rel', rel);
      document.head.appendChild(el);
    }
    el.setAttribute('href', href);
  }

  function applySEO() {
    const title = document.title || 'Бренд Медиа плюс — Полиграфия в Берёзе';
    const descEl = document.querySelector('meta[name="description"]');
    let description = descEl ? descEl.getAttribute('content') : '';

    if (!description) {
      const prodDesc = document.getElementById('prodDesc');
      const catTitle = document.getElementById('catTitle');
      if (prodDesc && prodDesc.textContent.trim()) {
        description = prodDesc.textContent.trim().slice(0, 160);
      } else if (catTitle) {
        description = `Услуги «${catTitle.textContent.trim()}» в Бренд Медиа плюс. Расчёт стоимости онлайн, заявка через Telegram, Viber или Email.`;
      } else {
        description = 'Бренд Медиа плюс — оперативная полиграфия: печати, штампы, визитки, буклеты, распечатка. Расчёт стоимости онлайн.';
      }
    }

    const url = location.href;
    const imageMeta = document.querySelector('meta[property="og:image"]');
    const image = imageMeta ? imageMeta.getAttribute('content') : '';

    ensureLink('canonical', url.split('?')[0]);

    ensureMeta('property', 'og:title', title);
    ensureMeta('property', 'og:description', description);
    ensureMeta('property', 'og:type', 'website');
    ensureMeta('property', 'og:url', url);
    ensureMeta('property', 'og:site_name', 'Бренд Медиа плюс');
    ensureMeta('property', 'og:locale', 'ru_RU');
    if (image) ensureMeta('property', 'og:image', image);

    ensureMeta('name', 'twitter:card', image ? 'summary_large_image' : 'summary');
    ensureMeta('name', 'twitter:title', title);
    ensureMeta('name', 'twitter:description', description);
    if (image) ensureMeta('name', 'twitter:image', image);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applySEO);
  } else {
    applySEO();
  }
})();