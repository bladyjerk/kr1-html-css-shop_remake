/* ==========================================================================
   Tarnished Relics Vault — функции для работы с данными товара
   Данные товаров лежат в js/products.js (массив объектов TRV.PRODUCTS).

   Здесь используются:
   - типы данных: строки, числа, логические значения (boolean), объекты;
   - арифметические операторы:  +  -  *  /  %
   - операторы сравнения:       ===  !==  <  <=  >  >=
   - логические операторы:      &&  ||  !
   ========================================================================== */
(() => {
  'use strict';

  const TRV = (window.TRV = window.TRV || {});

  /* Константы: число и объекты-словари */
  const LOW_STOCK = 5; // «последние экземпляры», если на складе не больше 5 шт.
  const DEPOSIT_RATE = 0.25; // депозит на предзаказ — 25%
  const MATERIALS = { polystone: 'Полистоун', resin: 'Смола', bronze: 'Холодная бронза' };

  /* Выбор правильной формы слова: 1 экземпляр, 2 экземпляра, 5 экземпляров (оператор %) */
  function pluralize(count, forms) {
    const n = Math.abs(count);
    const lastDigit = n % 10;
    const lastTwoDigits = n % 100;

    if (lastDigit === 1 && lastTwoDigits !== 11) return forms[0];
    if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) return forms[1];
    return forms[2];
  }

  /* 1. Форматирование цены: 118680 → "118 680 ₽" */
  function formatPrice(value) {
    const isNumber = typeof value === 'number' && !Number.isNaN(value);
    if (!isNumber || value < 0) return '—'; // защита от неверных данных

    const rubles = Math.round(value);
    const grouped = String(rubles).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); // пробел между тысячами
    return `${grouped}\u00a0₽`;
  }

  /* 2. Расчёт скидки: возвращает объект с процентом, суммой скидки и итоговой ценой */
  function calculateDiscount(price, percent = 0) {
    const basePrice = Number(price) || 0;
    const rawPercent = Number(percent) || 0;
    const safePercent = Math.min(Math.max(rawPercent, 0), 100); // процент всегда от 0 до 100

    const saved = Math.round((basePrice * safePercent) / 100); // арифметика: * и /
    const final = basePrice - saved; // арифметика: -

    return { percent: safePercent, saved, final, hasDiscount: safePercent > 0 && saved > 0 };
  }

  /* 3. Статус товара: объект { code, label, available } */
  function getProductStatus(product) {
    const isPreorder = product.preorder === true;
    const isSoldOut = !isPreorder && product.stock <= 0;
    const isLowStock = !isPreorder && product.stock > 0 && product.stock <= LOW_STOCK;

    if (isPreorder) return { code: 'pre-order', label: 'Предзаказ', available: true };
    if (isSoldOut) return { code: 'sold-out', label: 'Нет в наличии', available: false };
    if (isLowStock) return { code: 'last-units', label: 'Последние экземпляры', available: true };
    return { code: 'in-stock', label: 'В наличии', available: true };
  }

  /* 4. Краткое описание: одна строка из свойств объекта */
  function buildShortDescription(product, maxLength = 140) {
    const status = getProductStatus(product);
    const { final, percent, hasDiscount } = calculateDiscount(product.price, product.discount);
    const material = MATERIALS[product.material] || product.material;

    let text = `${product.name} · ${product.scale} · ${material} · ${product.studio}`;
    text += ` — ${formatPrice(final)}`;
    if (hasDiscount) text += ` (скидка ${percent}%)`;
    text += `, ${status.label.toLowerCase()}`;

    if (status.code === 'last-units') {
      text += ` (${product.stock} ${pluralize(product.stock, ['экземпляр', 'экземпляра', 'экземпляров'])})`;
    }
    return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
  }

  /* Вспомогательное: безопасная работа с localStorage */
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* хранилище недоступно */
    }
  }

  Object.assign(TRV, {
    LOW_STOCK, DEPOSIT_RATE, MATERIALS,
    pluralize, formatPrice, calculateDiscount, getProductStatus, buildShortDescription,
    readJSON, writeJSON,
  });
})();
