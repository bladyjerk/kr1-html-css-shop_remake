/* ==========================================================================
   Tarnished Relics Vault — данные товаров на странице и новые возможности
   1. Применяет функции из utils.js к карточкам (цена, скидка, статус)
   2. Выводит результат работы функций в консоль
   3. Избранное (сердечко на карточках, счётчик в шапке)
   4. Недавно просмотренные (страницы товаров)
   Весь динамический текст вставляется через textContent (без innerHTML).
   ========================================================================== */
(() => {
  'use strict';

  const TRV = window.TRV;
  if (!TRV || !TRV.PRODUCTS) return;

  const { PRODUCTS, formatPrice, calculateDiscount, getProductStatus, buildShortDescription, readJSON, writeJSON } = TRV;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const byId = Object.fromEntries(PRODUCTS.map((product) => [product.id, product]));

  const KEY_FAVORITES = 'trv.favorites';
  const KEY_RECENT = 'trv.recent';
  const RECENT_LIMIT = 5;

  /* 1. Цена, скидка и статус на странице ---------------------------------- */
  function applyProductData() {
    $$('[data-product-id]').forEach((element) => {
      const product = byId[element.dataset.productId];
      if (!product) return;

      const status = getProductStatus(product);
      const { final, percent, hasDiscount } = calculateDiscount(product.price, product.discount);

      // статус
      element.dataset.availability = status.code;
      $$('[data-status-badge]', element).forEach((badge) => { badge.textContent = status.label; });

      // цена (для сортировки, корзины и показа)
      element.dataset.price = final;
      $$('[data-price-view]', element).forEach((view) => { view.textContent = formatPrice(final); });

      const oldPrice = $('[data-old-price]', element);
      const saleBadge = $('[data-sale-badge]', element);
      if (oldPrice) { oldPrice.textContent = formatPrice(product.price); oldPrice.hidden = !hasDiscount; }
      if (saleBadge) { saleBadge.textContent = `−${percent}%`; saleBadge.hidden = !hasDiscount; }

      // кнопка «В корзину» получает итоговую цену и недоступна, если товара нет
      $$('[data-add-to-cart]', element).forEach((button) => {
        button.dataset.price = final;
        button.disabled = !status.available;
        if (!status.available) button.textContent = status.label;
      });
    });
  }

  /* 2. Консольный отчёт ---------------------------------------------------- */
  function logReport() {
    console.group('Tarnished Relics Vault — отчёт по товарам');
    const rows = PRODUCTS.map((product) => {
      const status = getProductStatus(product);
      const discount = calculateDiscount(product.price, product.discount);
      return {
        Товар: product.name,
        Цена: formatPrice(product.price),
        'Скидка, %': discount.percent,
        'Цена со скидкой': formatPrice(discount.final),
        Статус: status.label,
        'В продаже': status.available,
      };
    });
    console.table(rows);
    PRODUCTS.forEach((product) => console.log(buildShortDescription(product)));
    console.groupEnd();
  }

  /* 3. Избранное ----------------------------------------------------------- */
  const getFavorites = () => {
    const list = readJSON(KEY_FAVORITES, []);
    return Array.isArray(list) ? list : [];
  };
  TRV.getFavorites = getFavorites;

  function renderFavorites() {
    const favorites = getFavorites();
    $$('[data-fav-count]').forEach((badge) => {
      badge.textContent = favorites.length;
      badge.hidden = favorites.length === 0;
    });
    $$('[data-fav-toggle]').forEach((button) => {
      const active = favorites.includes(button.dataset.favToggle);
      button.setAttribute('aria-pressed', String(active));
      const text = $('[data-fav-text]', button);
      if (text) text.textContent = active ? 'В избранном' : 'В избранное';
    });
  }

  function toggleFavorite(id) {
    const favorites = getFavorites();
    const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
    writeJSON(KEY_FAVORITES, next);
    console.log(`Избранное: ${byId[id] ? byId[id].name : id} — ${next.includes(id) ? 'добавлено' : 'удалено'}. Всего: ${next.length}`);
    renderFavorites();
    document.dispatchEvent(new CustomEvent('favorites:change'));
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-fav-toggle]');
    if (button) toggleFavorite(button.dataset.favToggle);
  });

  /* 4. Недавно просмотренные ---------------------------------------------- */
  function createMiniCard(product) {
    const link = document.createElement('a');
    link.className = 'mini-card';
    link.href = product.url;

    const image = document.createElement('img');
    image.className = 'mini-card__img';
    image.src = product.image;
    image.alt = product.alt || product.name;
    image.width = 96;
    image.height = 120;
    image.loading = 'lazy';
    image.addEventListener('error', () => image.classList.add('is-broken'));

    const body = document.createElement('div');
    body.className = 'mini-card__body';

    const title = document.createElement('p');
    title.className = 'mini-card__title';
    title.textContent = product.name;

    const text = document.createElement('p');
    text.className = 'mini-card__text';
    text.textContent = buildShortDescription(product);

    body.append(title, text);
    link.append(image, body);
    return link;
  }

  function initRecent() {
    const section = $('[data-recent]');
    const list = $('[data-recent-list]');
    if (!section || !list) return;

    // История пишется только на страницах товаров; на главной и в каталоге блок её показывает
    const current = document.body.dataset.page === 'product' ? $('[data-product-id]') : null;
    const id = current ? current.dataset.productId : null;
    const stored = readJSON(KEY_RECENT, []);
    const history = Array.isArray(stored) ? stored : [];

    if (id) writeJSON(KEY_RECENT, [id, ...history.filter((item) => item !== id)].slice(0, RECENT_LIMIT));

    const others = history.filter((item) => item !== id && byId[item]).slice(0, 3);
    if (others.length === 0) return;

    list.replaceChildren(...others.map((item) => createMiniCard(byId[item])));
    section.hidden = false;
  }

  // Скрипт подключён с defer: DOM уже готов, поэтому цены обновляются до фильтров каталога (main.js)
  applyProductData();
  renderFavorites();
  initRecent();
  logReport();
})();
