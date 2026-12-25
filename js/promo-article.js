﻿document.addEventListener('DOMContentLoaded', () => {
  const steps = document.querySelectorAll('#promoSteps .promo-step');
  const indicator = document.getElementById('stepIndicator');
  const prevBtn = document.getElementById('stepPrev');
  const nextBtn = document.getElementById('stepNext');
  if (!steps.length) return;

  let current = 0;

  function render() {
    steps.forEach((el, i) => {
      el.classList.toggle('active', i === current);
    });
    if (indicator) indicator.textContent = `Шаг ${current + 1} из ${steps.length}`;
    if (prevBtn) prevBtn.disabled = current === 0;
    if (nextBtn) nextBtn.disabled = current === steps.length - 1;
  }

  if (prevBtn) prevBtn.addEventListener('click', () => {
    if (current > 0) { current--; render(); }
  });
  if (nextBtn) nextBtn.addEventListener('click', () => {
    if (current < steps.length - 1) { current++; render(); }
  });

  // Клик по шагу — сделать активным
  steps.forEach((el, i) => {
    el.addEventListener('click', () => { current = i; render(); });
  });

  render();
});