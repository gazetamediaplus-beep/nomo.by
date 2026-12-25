﻿document.addEventListener('DOMContentLoaded', () => {
  const pad = document.getElementById('promoPad');
  const caption = document.getElementById('promoPrint');
  const drops = document.getElementById('promoDrops');
  const sparkles = document.getElementById('promoSparkles');
  const visual = document.getElementById('promoVisual');
  if (!pad || !visual) return;

  const SHAPES = ['rect', 'square', 'tri', 'oval'];

  /* Надписи для каждой формы (многострочные через <br>) */
  const CAPTIONS = {
    rect: 'Заменим Вашу подушку<br>оригинальной краской<br><span class="caption-brand">Trodat</span>',
    square: 'Круглая печать?<br>Подберём подушку<br><span class="caption-brand">по размеру</span>',
    tri: 'Треугольный штамп<br>восстановим за 10 минут<br><span class="caption-brand">без замены оснастки</span>',
    oval: 'Овальная печать<br>снова даёт чёткий оттиск<br><span class="caption-brand">экономия 30% стоимости</span>'
  };

  let shapeIndex = 0;

  function isNarrow() {
    return window.matchMedia('(max-width: 768px)').matches;
  }
  function isHidden() {
    return visual.offsetParent === null;
  }

  function setShape(shape) {
    pad.classList.remove('shape-rect', 'shape-square', 'shape-tri', 'shape-oval');
    pad.classList.add('shape-' + shape);
  }

  function setCaption(shape) {
    if (!caption) return;
    caption.innerHTML = CAPTIONS[shape] || CAPTIONS.rect;
  }

  function nextShape() {
    shapeIndex = (shapeIndex + 1) % SHAPES.length;
    const shape = SHAPES[shapeIndex];
    setShape(shape);
    setCaption(shape);
  }

  function dropPaint() {
    if (isNarrow() || isHidden()) return;

    /* капли */
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        if (isNarrow() || isHidden()) return;
        const d = document.createElement('div');
        d.className = 'promo-pad-drop';
        d.style.left = (20 + i * 14) + '%';
        d.style.top = '10px';
        d.style.animationDelay = '0s';
        drops.appendChild(d);
        setTimeout(() => d.remove(), 1600);
      }, i * 100);
    }

    /* через 1.2 сек — «свежая» + подпись */
    setTimeout(() => {
      if (isNarrow() || isHidden()) return;
      pad.classList.add('fresh');
      if (caption) caption.classList.add('show');
    }, 1200);

    /* искры */
    for (let i = 0; i < 8; i++) {
      setTimeout(() => {
        if (isNarrow() || isHidden()) return;
        const s = document.createElement('div');
        s.className = 'promo-pad-sparkle';
        s.style.left = (25 + Math.random() * 50) + '%';
        s.style.top = (15 + Math.random() * 50) + '%';
        sparkles.appendChild(s);
        setTimeout(() => s.remove(), 1300);
      }, 1200 + i * 80);
    }
  }

  function resetPaint() {
    pad.classList.remove('fresh');
    if (caption) caption.classList.remove('show');
  }

  /* Клик — сменить форму + надпись + анимацию */
  visual.style.cursor = 'pointer';
  visual.title = 'Нажмите, чтобы сменить форму';
  visual.addEventListener('click', () => {
    if (isNarrow()) return;
    resetPaint();
    nextShape();
    dropPaint();
  });

  /* Первый запуск */
  setShape(SHAPES[shapeIndex]);
  setCaption(SHAPES[shapeIndex]);
  if (!isNarrow() && !isHidden()) {
    setTimeout(dropPaint, 800);
  }

  /* Автоповтор каждые 8 секунд: смена формы + надписи + анимация */
  let interval = null;
  function startAuto() {
    if (isNarrow() || isHidden()) return;
    if (interval) return;
    interval = setInterval(() => {
      if (isNarrow() || isHidden()) return;
      resetPaint();
      nextShape();
      dropPaint();
    }, 8000);
  }
  function stopAuto() {
    if (interval) { clearInterval(interval); interval = null; }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAuto(); else startAuto();
  });
  startAuto();
});