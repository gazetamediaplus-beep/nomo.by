
  (function () {
    'use strict';

    const tags = document.querySelectorAll('.info-tag');
    const items = document.querySelectorAll('.info-item');
    if (!tags.length || !items.length) return;

    const header = document.querySelector('.header');
    const infoTagsBar = document.querySelector('.info-tags');

    // Пересчитываем переменную --header-height (для sticky)
    function updateHeaderHeight() {
      if (!header) return;
      const h = header.offsetHeight;
      document.documentElement.style.setProperty('--header-height', h + 'px');
    }
    updateHeaderHeight();
    window.addEventListener('resize', updateHeaderHeight);
    window.addEventListener('orientationchange', updateHeaderHeight);

    // Флаг: не менять active при скролле, если пользователь только что кликнул
    let ignoreScrollUntil = 0;

    // Функция: точный отступ сверху = header + info-tags + 16px
    function getScrollOffset() {
      const headerH = header ? header.offsetHeight : 70;
      const tagsH = infoTagsBar ? infoTagsBar.offsetHeight : 50;
      return headerH + tagsH + 16;
    }

    // === 1. Клик по заголовку аккордеона: раскрыть/закрыть ===
    document.querySelectorAll('[data-toggle="info"]').forEach(headerEl => {
      headerEl.addEventListener('click', () => {
        const item = headerEl.closest('.info-item');
        if (!item) return;
        item.classList.toggle('open');
        ignoreScrollUntil = Date.now() + 800;
      });
    });

    // === 2. Клик по тегу: активный + раскрыть + плавный скролл ===
    tags.forEach(tag => {
      tag.addEventListener('click', (e) => {
        const targetId = tag.dataset.target;
        const target = document.getElementById(targetId);
        if (!target) return;

        e.preventDefault();

        tags.forEach(t => t.classList.remove('active'));
        tag.classList.add('active');

        if (!target.classList.contains('open')) {
          target.classList.add('open');
        }

        ignoreScrollUntil = Date.now() + 1000;

        // Точный скролл: отступ = header + info-tags + 16px
        const offset = getScrollOffset();
        const rect = target.getBoundingClientRect();
        const top = window.pageYOffset + rect.top - offset;
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });

        if (history.replaceState) {
          history.replaceState(null, '', '#' + targetId);
        }
      });
    });

    // === 3. При скролле: активный тег по видимому разделу ===
    function updateActiveByScroll() {
      if (Date.now() < ignoreScrollUntil) return;

      const offset = getScrollOffset();
      const headerOffset = offset + (window.innerHeight * 0.1);
      let activeId = null;

      items.forEach(item => {
        const rect = item.getBoundingClientRect();
        if (rect.top <= headerOffset && rect.bottom > headerOffset) {
          activeId = item.id;
        }
      });

      if (!activeId) {
        let closest = null;
        let closestDist = Infinity;
        items.forEach(item => {
          const rect = item.getBoundingClientRect();
          const dist = Math.abs(rect.top - headerOffset);
          if (rect.top <= headerOffset && dist < closestDist) {
            closestDist = dist;
            closest = item;
          }
        });
        if (closest) activeId = closest.id;
      }

      if (activeId) {
        tags.forEach(t => {
          t.classList.toggle('active', t.dataset.target === activeId);
        });
      }
    }

    let scrollTimer = null;
    window.addEventListener('scroll', () => {
      if (scrollTimer) return;
      scrollTimer = requestAnimationFrame(() => {
        updateActiveByScroll();
        scrollTimer = null;
      });
    }, { passive: true });

    // === 4. При загрузке: если есть hash — раскрыть нужный ===
    const hash = location.hash.replace('#', '');
    if (hash) {
      const target = document.getElementById(hash);
      const tag = document.querySelector('.info-tag[data-target="' + hash + '"]');
      if (target && target.classList.contains('info-item')) {
        target.classList.add('open');
        if (tag) {
          tags.forEach(t => t.classList.remove('active'));
          tag.classList.add('active');
        }
        setTimeout(() => {
          const offset = getScrollOffset();
          const top = window.pageYOffset + target.getBoundingClientRect().top - offset;
          window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        }, 100);
      }
    } else {
      if (items[0]) items[0].classList.add('open');
      if (tags[0]) tags[0].classList.add('active');
    }

    updateActiveByScroll();
  })();
