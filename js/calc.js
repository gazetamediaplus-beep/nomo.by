﻿const DEFAULT_CALC_CONFIG = {
  priceBlackA4Single: 0.45,
  blackFormatMultipliers: { 'A4': 1.0, 'A3': 2.0, 'SRA3': 2.0, 'A5': 0.5, 'A6': 0.3 },

  pricePerA4Color: 0.80,
  colorTiers: [
    { qty: 1,   price1: 7.00,   price2: 9.80   },
    { qty: 2,   price1: 10.70,  price2: 16.50  },
    { qty: 10,  price1: 40.50,  price2: 51.50  },
    { qty: 50,  price1: 122.00, price2: 177.00 },
    { qty: 100, price1: 225.00, price2: 335.00 },
    { qty: 200, price1: 430.00, price2: 650.00 },
    { qty: 300, price1: 630.00, price2: 965.00 },
    { qty: 500, price1: 1050.00, price2: 1600.00 }
  ],
  colorTierRef: { format: 'SRA3', paperDensity: '300' },

  paperPrices: { '80': 0.05, '130': 0.5, '170': 0.5, '250': 0.7, '300': 0.7 },
  formatMultipliers: { 'SRA3': 2.0, 'A3': 1.414, 'A4': 1.0, 'A5': 0.5, 'A6': 0.25 },

  discountTiers: [
    { minQty: 10,   discount: 0 },
    { minQty: 50,   discount: 10 },
    { minQty: 100,  discount: 20 },
    { minQty: 250,  discount: 40 },
    { minQty: 500,  discount: 40 },
    { minQty: 1000, discount: 45 }
  ],

  photoDiscountTiers: [
    { minQty: 1,   discount: 0 },
    { minQty: 50,  discount: 10 },
    { minQty: 100, discount: 15 },
    { minQty: 200, discount: 15 }
  ],

  cutCost: 9,
  foldCost: 9,
  stapleCost: 9
};

let CALC_CONFIG = (function () {
  try {
    const raw = localStorage.getItem('bm_calc_config');
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_CALC_CONFIG));
    const stored = JSON.parse(raw);

    if (!stored.colorTiers) stored.colorTiers = JSON.parse(JSON.stringify(DEFAULT_CALC_CONFIG.colorTiers));
    if (!stored.colorTierRef) stored.colorTierRef = { ...DEFAULT_CALC_CONFIG.colorTierRef };
    if (!stored.photoDiscountTiers) stored.photoDiscountTiers = JSON.parse(JSON.stringify(DEFAULT_CALC_CONFIG.photoDiscountTiers));
    if (stored.priceBlackA4Single === undefined) stored.priceBlackA4Single = DEFAULT_CALC_CONFIG.priceBlackA4Single;
    if (!stored.blackFormatMultipliers) stored.blackFormatMultipliers = { ...DEFAULT_CALC_CONFIG.blackFormatMultipliers };

    // Миграция: если в старом конфиге нет SRA3 — подставляем множитель A3 (или 2.0 по умолчанию)
    if (stored.blackFormatMultipliers && stored.blackFormatMultipliers['SRA3'] === undefined) {
      stored.blackFormatMultipliers['SRA3'] = stored.blackFormatMultipliers['A3'] || 2.0;
    }

    if (stored.cutCost === undefined) stored.cutCost = DEFAULT_CALC_CONFIG.cutCost;
    if (stored.foldCost === undefined) stored.foldCost = DEFAULT_CALC_CONFIG.foldCost;
    if (stored.stapleCost === undefined) stored.stapleCost = DEFAULT_CALC_CONFIG.stapleCost;

    delete stored.priceBlackA3Single;
    delete stored.priceBlackA5Single;
    delete stored.priceBlackA6Single;
    delete stored.pricePerA4Black;
    delete stored.colorExpK;
    delete stored.colorExpLambda;

    return stored;
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_CALC_CONFIG));
  }
})();

function saveCalcConfig() {
  localStorage.setItem('bm_calc_config', JSON.stringify(CALC_CONFIG));
}

function roundCommercial(value) {
  if (!isFinite(value)) return 0;
  const step = 0.05;
  const rounded = Math.ceil((value - 0.0001) / step) * step;
  return Math.round(rounded * 100) / 100;
}

function round2(value) {
  if (!isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

/* ===== Цветная ===== */
function colorTierTotal(qty, doubleSide) {
  const tiers = CALC_CONFIG.colorTiers
    .map(t => ({ qty: t.qty, price: doubleSide ? t.price2 : t.price1 }))
    .sort((a, b) => a.qty - b.qty);
  if (!tiers.length) return 0;
  if (qty <= tiers[0].qty) return tiers[0].price;
  for (let i = 1; i < tiers.length; i++) {
    if (qty <= tiers[i].qty) {
      const a = tiers[i - 1], b = tiers[i];
      const ratio = (qty - a.qty) / (b.qty - a.qty);
      return a.price + (b.price - a.price) * ratio;
    }
  }
  const last = tiers[tiers.length - 1];
  const prev = tiers[tiers.length - 2];
  const unitPrice = (last.price - prev.price) / (last.qty - prev.qty);
  return last.price + unitPrice * (qty - last.qty);
}

function colorTierScale(format, paperDensity) {
  const ref = CALC_CONFIG.colorTierRef || { format: 'SRA3', paperDensity: '300' };
  const refFormatMult = CALC_CONFIG.formatMultipliers[ref.format] || 2.0;
  const curFormatMult = CALC_CONFIG.formatMultipliers[format]     || 2.0;
  const formatK = curFormatMult / refFormatMult;
  const refPaper = CALC_CONFIG.paperPrices[ref.paperDensity] || 0.12;
  const curPaper = CALC_CONFIG.paperPrices[paperDensity]     || 0.02;
  const paperK = curPaper / refPaper;
  return 0.6 * formatK + 0.4 * (formatK * paperK);
}

/* ===== Ч/Б ===== */
function blackUnitPrice(format, doubleSide, paperDensity) {
  const mult = CALC_CONFIG.blackFormatMultipliers[format] || 1.0;
  const sidesMult = doubleSide ? 2 : 1;
  const printCost = (Number(CALC_CONFIG.priceBlackA4Single) || 0) * mult * sidesMult;
  const paperCost = (Number(CALC_CONFIG.paperPrices[paperDensity]) || 0) * mult;
  return printCost + paperCost;
}

function blackDiscountPercent(qty) {
  let pct = 0;
  for (const tier of CALC_CONFIG.discountTiers) {
    if (qty >= tier.minQty) pct = tier.discount;
  }
  return pct;
}

function firstUnitPriceFor(p) {
  if (p.isColor) {
    const firstTier = CALC_CONFIG.colorTiers.slice().sort((a, b) => a.qty - b.qty)[0];
    const firstTotal = p.doubleSide ? firstTier.price2 : firstTier.price1;
    return firstTotal * colorTierScale(p.format, p.paperDensity);
  }
  return blackUnitPrice(p.format, p.doubleSide, p.paperDensity);
}

/* ===== Универсальный калькулятор (главная) ===== */
function calculatePrice(p) {
  const qty = Math.max(1, parseInt(p.qty) || 1);
  const firstUnitPrice = round2(firstUnitPriceFor(p));

  if (p.isColor) {
    const rawTotal = colorTierTotal(qty, p.doubleSide) * colorTierScale(p.format, p.paperDensity);
    const total = roundCommercial(rawTotal);
    return {
      firstUnitPrice,
      pricePerUnit: round2(total / qty),
      subtotal: total,
      discountPercent: 0,
      discountAmount: 0,
      total
    };
  }

  const unit = blackUnitPrice(p.format, p.doubleSide, p.paperDensity);
  const subtotal = unit * qty;
  const discountPercent = blackDiscountPercent(qty);
  const discountAmount = subtotal * (discountPercent / 100);
  const rawTotal = subtotal - discountAmount;
  const total = roundCommercial(rawTotal);

  return {
    firstUnitPrice,
    pricePerUnit: round2(unit),
    subtotal: roundCommercial(subtotal),
    discountPercent,
    discountAmount: roundCommercial(discountAmount),
    total
  };
}

/* ===== Фотографии ===== */
function calculatePhotoPrice(p) {
  const qty = Math.max(1, parseInt(p.qty) || 1);
  const unit = (Number(p.variantPrice) || 0) + (Number(p.paperPrice) || 0) + (Number(p.finishPrice) || 0);
  const subtotal = unit * qty;
  let discountPercent = 0;
  const tiers = (CALC_CONFIG.photoDiscountTiers || []).slice().sort((a, b) => a.minQty - b.minQty);
  for (const tier of tiers) {
    if (qty >= tier.minQty) discountPercent = tier.discount;
  }
  const discountAmount = subtotal * (discountPercent / 100);
  const total = roundCommercial(subtotal - discountAmount);
  return {
    pricePerUnit: round2(unit),
    subtotal: roundCommercial(subtotal),
    discountPercent,
    discountAmount: roundCommercial(discountAmount),
    total
  };
}

/* ===== Визитки ===== */
function calculateCardPrice(variant, qty, qtyTiers) {
  const tiers = qtyTiers || [24, 48, 96, 192, 288, 384, 480, 576, 672, 768, 864, 960];
  const idx = tiers.indexOf(Number(qty));
  const prices = variant && Array.isArray(variant.prices) ? variant.prices : [];
  const price = idx >= 0 ? (Number(prices[idx]) || 0) : 0;
  return {
    price,
    qty: Number(qty),
    hasDiscount: Number(qty) > 96
  };
}

/* ===== Листовки и буклеты: расчёт через SRA3 ===== */
function itemsPerSra3(format) {
  switch (format) {
    case 'A6': return 8;
    case 'A5': return 4;
    case 'A4': return 2;
    case 'A3': return 1;
    case 'SRA3': return 1;
    default: return 1;
  }
}

function calculatePrintPrice(p) {
  const qty = Math.max(1, parseInt(p.qty) || 1);
  const format = p.format || 'A4';
  const perSheet = itemsPerSra3(format);
  const sheets = Math.ceil(qty / perSheet);

  const printResult = calculatePrice({
    format: 'SRA3',
    qty: sheets,
    isColor: !!p.isColor,
    paperDensity: p.paperDensity || '80',
    doubleSide: !!p.doubleSide
  });

  const cutCost = p.cut ? (Number(CALC_CONFIG.cutCost) || 0) : 0;
  const foldCost = (Number(p.folds) || 0) * (Number(CALC_CONFIG.foldCost) || 0);
  const printCost = printResult.total;

  const total = roundCommercial(printCost + cutCost + foldCost);
  const unitPrice = round2(total / qty);

  const breakdown = [];
  breakdown.push(`Печать SRA3 × ${sheets} л. (${format}, ${p.doubleSide ? '4+4' : '4+0'}, ${p.paperDensity} г/м²): ${printCost.toFixed(2)} BYN`);
  if (cutCost > 0) breakdown.push(`Резка на формат: ${cutCost.toFixed(2)} BYN`);
  if (foldCost > 0) breakdown.push(`Биговка (${p.folds} сгиб${p.folds === 1 ? '' : p.folds < 5 ? 'а' : 'ов'}): ${foldCost.toFixed(2)} BYN`);

  return {
    sheets,
    printCost,
    cutCost,
    foldCost,
    unitPrice,
    total,
    hasDiscount: qty > 1,
    breakdown
  };
}