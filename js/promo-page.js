﻿document.addEventListener('DOMContentLoaded', () => {
  // Данные по размерам и ценам.
  // Новая подушка — ориентировочная цена новой сменной подушки.
  // Восстановление = новая × 0.7 (скидка 30%), округлено вниз до 0.5.
  const SIZES = {
    round: [
      { label: 'Ø 17 мм', newPrice: 17 },
      { label: 'Ø 24 мм', newPrice: 19 },
      { label: 'Ø 30 мм', newPrice: 20 },
      { label: 'Ø 40 мм', newPrice: 22 },
      { label: 'Ø 45 мм', newPrice: 28 }
    ],
    rect: [
      { label: '38 × 14 мм', newPrice: 15 },
      { label: '47 × 18 мм', newPrice: 17 },
      { label: '59 × 23 мм', newPrice: 22 },
      { label: '60 × 40 мм', newPrice: 27 },
      { label: '69 × 30 мм', newPrice: 27 }
    ]
  };

  const shapePicker = document.getElementById('shapePicker');
  const sizePicker = document.getElementById('sizePicker');
  const sizePickerTitle = document.getElementById('sizePickerTitle');
  const sizeList = document.getElementById('sizeList');
  const priceResult = document.getElementById('promoPriceResult');
  const priceCardShape = document.getElementById('priceCardShape');
  const priceCardSize = document.getElementById('priceCardSize');
  const priceCardNew = document.getElementById('priceCardNew');
  const priceCardRestore = document.getElementById('priceCardRestore');

  if (!shapePicker) return;

  let currentShape = null;
  let currentSizeIndex = null;

  function restorePrice(newPrice) {
    // −30% и округление вниз до 0.5
    const raw = newPrice * 0.7;
    return Math.floor(raw * 2) / 2;
  }

  function round2(v) {
    return Math.round(v * 100) / 100;
  }

  function selectShape(shape) {
    currentShape = shape;
    currentSizeIndex = null;
    priceResult.hidden = true;

    shapePicker.querySelectorAll('.shape-pick-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.shape === shape);
    });

    const list = SIZES[shape] || [];
    sizePicker.hidden = false;
    sizePickerTitle.textContent = shape === 'round'
      ? 'Выберите диаметр круглой оснастки'
      : 'Выберите размер прямоугольного штампа';

    sizeList.innerHTML = list.map((s, i) =>
      `<button class="size-btn" data-index="${i}">${s.label}</button>`
    ).join('');

    sizeList.querySelectorAll('.size-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index);
        selectSize(idx);
      });
    });
  }

  function selectSize(index) {
    if (!currentShape) return;
    const list = SIZES[currentShape];
    if (!list || !list[index]) return;
    currentSizeIndex = index;

    sizeList.querySelectorAll('.size-btn').forEach(b => {
      b.classList.toggle('active', parseInt(b.dataset.index) === index);
    });

    const item = list[index];
    const newPrice = item.newPrice;
    const restore = round2(restorePrice(newPrice));

    priceCardShape.textContent = currentShape === 'round' ? 'Круглая печать' : 'Прямоугольный штамп';
    priceCardSize.textContent = item.label;
    priceCardNew.innerHTML = `<s>${newPrice.toFixed(2)} BYN</s>`;
    priceCardRestore.textContent = `${restore.toFixed(2)} BYN`;

    priceResult.hidden = false;
    priceResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  shapePicker.querySelectorAll('.shape-pick-btn').forEach(btn => {
    btn.addEventListener('click', () => selectShape(btn.dataset.shape));
  });
});