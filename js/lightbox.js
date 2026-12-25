/* Лайтбокс на <dialog> с поддержкой галереи (листание ←/→, свайпы, выбор). */
document.addEventListener('DOMContentLoaded', () => {
  const dialog = document.getElementById('lightboxDialog');
  if (!dialog) return;

  const img = dialog.querySelector('.lightbox-img');
  const btnClose = dialog.querySelector('.lightbox-close');
  const btnPrev = dialog.querySelector('.lightbox-prev');
  const btnNext = dialog.querySelector('.lightbox-next');
  const counter = dialog.querySelector('.lightbox-counter');
  const btnSelect = dialog.querySelector('.lightbox-select');

  let items = [];
  let index = 0;
  let onSelect = null;

  let touchStartX = 0;
  let touchStartY = 0;
  let touchMoved = false;

  function renderCurrent() {
    if (!items.length) return;
    const item = items[index];
    img.src = item.src;
    img.alt = item.alt || '';
    if (counter) counter.textContent = (index + 1) + ' / ' + items.length;
    if (btnPrev) btnPrev.style.display = items.length > 1 ? '' : 'none';
    if (btnNext) btnNext.style.display = items.length > 1 ? '' : 'none';
    if (btnSelect) btnSelect.style.display = (items.length > 0 && onSelect) ? '' : 'none';
  }

  function openLightbox(list, options) {
    if (!list || !list.length) return;
    items = list.slice();
    index = Math.min(Math.max(0, options && options.startIndex || 0), items.length - 1);
    onSelect = (options && options.onSelect) || null;
    document.body.classList.add('lightbox-open');
    renderCurrent();
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function closeLightbox() {
    if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
    img.src = '';
    items = [];
    index = 0;
    onSelect = null;
    document.body.classList.remove('lightbox-open');
  }

  function nextImage() {
    if (items.length < 2) return;
    index = (index + 1) % items.length;
    renderCurrent();
  }

  function prevImage() {
    if (items.length < 2) return;
    index = (index - 1 + items.length) % items.length;
    renderCurrent();
  }

  function selectCurrent() {
    if (onSelect && items[index]) {
      onSelect(items[index]);
    }
    closeLightbox();
  }

  /* Открытие: клик по .zoomable */
  document.addEventListener('click', (e) => {
    const target = e.target.closest('.zoomable');
    if (!target) return;
    e.preventDefault();
    const src = target.dataset.src || (target.tagName === 'IMG' ? target.src : '');
    const alt = target.dataset.alt || (target.tagName === 'IMG' ? target.alt : '');
    openLightbox([{ src, alt }], { startIndex: 0 });
  });

  /* Кнопка ✕ */
  if (btnClose) {
    btnClose.addEventListener('click', (e) => {
      e.stopPropagation();
      closeLightbox();
    });
  }

  /* Клик по самой картинке — закрыть (если нет выбора) */
  img.addEventListener('click', () => {
    if (onSelect) return; // при выборе клик по картинке не закрывает
    closeLightbox();
  });

  /* Клик по фону — закрыть */
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) closeLightbox();
  });

  /* Стрелки */
  if (btnPrev) btnPrev.addEventListener('click', (e) => { e.stopPropagation(); prevImage(); });
  if (btnNext) btnNext.addEventListener('click', (e) => { e.stopPropagation(); nextImage(); });
  if (btnSelect) btnSelect.addEventListener('click', (e) => { e.stopPropagation(); selectCurrent(); });

  /* Клавиатура */
  document.addEventListener('keydown', (e) => {
    if (!dialog.open) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); prevImage(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); nextImage(); }
    else if (e.key === 'Enter') { e.preventDefault(); selectCurrent(); }
    else if (e.key === 'Escape') { /* нативно закроет dialog */ }
  });

  /* Свайпы (мобильные) */
  dialog.addEventListener('touchstart', (e) => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchMoved = false;
  }, { passive: true });

  dialog.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchStartX;
    const dy = e.touches[0].clientY - touchStartY;
    if (Math.abs(dx) > 40 || Math.abs(dy) > 40) touchMoved = true;
  }, { passive: true });

  dialog.addEventListener('touchend', (e) => {
    if (!touchMoved) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 40) prevImage();
      else if (dx < -40) nextImage();
    } else {
      if (dy > 40) closeLightbox();
    }
    touchMoved = false;
  });

  /* Нативное закрытие (Esc) */
  dialog.addEventListener('close', () => {
    img.src = '';
    items = [];
    index = 0;
    onSelect = null;
    document.body.classList.remove('lightbox-open');
  });

  /* Глобальная функция для открытия галереи из скриптов страниц */
  window.openLightboxGallery = openLightbox;
});