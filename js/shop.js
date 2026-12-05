/* ==========================================================================
   Tarnished Relics Vault — корзина на Go (WebAssembly, без сервера)
   Логика корзины, скидок, остатков, промокодов и депозита работает в браузере
   через скомпилированный Go-модуль js/cart.wasm.
   ========================================================================== */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const KEY = { cart: 'trv.cart', orders: 'trv.orders', user: 'trv.user', payment: 'trv.payment', promo: 'trv.promo' };
  const STEP_MS = 120000;
  const STEPS = ['Заказ принят', 'Ручная роспись', 'Отправлен', 'Доставлен'];
  const { formatPrice } = window.TRV;
  const money = { format: formatPrice };

  const read = (key, fallback) => {
    try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; } catch { return fallback; }
  };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* хранилище недоступно */ } };
  const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let cartState = {
    items: [],
    count: 0,
    payment: 'full',
    promo: '',
    promoPercent: 0,
    promoActive: false,
    promoMessage: '',
    subtotal: 0,
    saved: 0,
    total: 0,
    due: 0,
  };
  let orders = read(KEY.orders, []);
  let user = read(KEY.user, null);

  /* Загрузка Go WebAssembly (без сервера) --------------------------------- */
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (typeof window.Go === 'function') { resolve(); return; }
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Не удалось загрузить ${src}`));
      document.head.appendChild(script);
    });
  }

  let goCartReady = null;
  function getGoCart() {
    if (goCartReady) return goCartReady;
    goCartReady = (async () => {
      await loadScript('js/wasm_exec.js');
      const go = new window.Go();
      const response = await fetch('js/cart.wasm');
      if (!response.ok) throw new Error(`Ошибка загрузки js/cart.wasm (${response.status})`);
      const wasm = WebAssembly.instantiateStreaming
        ? await WebAssembly.instantiateStreaming(response, go.importObject).catch(async () => {
            const bytes = await (await fetch('js/cart.wasm')).arrayBuffer();
            return WebAssembly.instantiate(bytes, go.importObject);
          })
        : await WebAssembly.instantiate(await response.arrayBuffer(), go.importObject);

      go.run(wasm.instance);

      const savedItems = read(KEY.cart, []);
      const savedPayment = read(KEY.payment, 'full');
      const savedPromo = read(KEY.promo, '') || '';
      const payload = JSON.stringify({
        items: Array.isArray(savedItems) ? savedItems.map((i) => ({ id: i.id, qty: Number(i.qty) || 0 })) : [],
        payment: savedPayment,
        promo: savedPromo,
      });
      const res = JSON.parse(window.TRVGoCart.hydrate(payload));
      applyState(res.state, false);
      return window.TRVGoCart;
    })();
    return goCartReady;
  }

  function callGo(api, method, ...args) {
    const res = JSON.parse(api[method](...args));
    if (res.state) applyState(res.state, true);
    if (!res.ok) throw new Error(res.error || 'Ошибка корзины.');
    return res.state;
  }

  /* Корзина --------------------------------------------------------------- */
  const dialog = $('[data-cart]');

  function renderPaymentToggles() {
    $$('[data-payment]').forEach((button) => {
      const active = button.dataset.payment === cartState.payment;
      button.classList.toggle('pay-toggle__option--active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function renderCart() {
    const items = cartState.items || [];
    const count = cartState.count || 0;
    $$('[data-cart-count]').forEach((badge) => { badge.textContent = count; badge.hidden = count === 0; });
    renderPaymentToggles();
    if (!dialog) return;

    const list = $('[data-cart-list]', dialog);
    $('[data-cart-empty]', dialog).hidden = items.length > 0;
    $('[data-cart-footer]', dialog).hidden = items.length === 0;

    list.innerHTML = items.map((item) => `
      <li class="cart__item">
        <div class="cart__thumb"><img class="cart__img" src="${esc(item.image)}" alt="${esc(item.alt || item.name)}" width="80" height="96"></div>
        <div class="cart__info">
          <div class="cart__row">
            <span class="cart__name">${esc(item.name)}</span>
            <button class="cart__remove" type="button" data-cart-remove="${esc(item.id)}" aria-label="Удалить">×</button>
          </div>
          <span class="cart__meta">${esc(item.scale)} · ${esc(item.material)}</span>
          <div class="cart__bottom">
            <div class="cart__qty">
              <button class="cart__qty-btn" type="button" data-cart-dec="${esc(item.id)}" aria-label="Уменьшить">−</button>
              <span class="cart__qty-value">${item.qty}</span>
              <button class="cart__qty-btn" type="button" data-cart-inc="${esc(item.id)}" aria-label="Увеличить">+</button>
            </div>
            <span class="cart__price">${money.format(item.price * item.qty)}</span>
          </div>
        </div>
      </li>`).join('');

    list.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => img.classList.add('is-broken')));
    $('[data-cart-total]', dialog).textContent = money.format(cartState.subtotal);
    $('[data-cart-due]', dialog).textContent = money.format(cartState.due);

    const promoLine = $('[data-promo-line]', dialog);
    promoLine.hidden = !cartState.promoActive;
    $('[data-promo-code]', dialog).textContent = cartState.promo || '';
    $('[data-promo-saved]', dialog).textContent = `−${money.format(cartState.saved)}`;

    const message = $('[data-promo-message]', dialog);
    if (cartState.promoMessage) {
      message.textContent = cartState.promoMessage;
    } else if (!cartState.promo) {
      message.textContent = '';
    }
  }

  function applyState(nextState, persist) {
    cartState = nextState;
    if (persist) {
      write(KEY.cart, cartState.items || []);
      write(KEY.payment, cartState.payment || 'full');
      write(KEY.promo, cartState.promo || null);
    }
    renderCart();
    if (document.body.dataset.page === 'cabinet') renderCheckout();
  }

  function openCart() { if (dialog && !dialog.open) dialog.showModal(); }
  function closeCart() { if (dialog && dialog.open) dialog.close(); }

  async function setQty(id, qty) {
    try {
      const api = await getGoCart();
      callGo(api, qty <= 0 ? 'removeItem' : 'setQty', id, qty);
    } catch (err) {
      const message = dialog && $('[data-promo-message]', dialog);
      if (message) message.textContent = err.message;
    }
  }

  async function addToCart(data) {
    try {
      const api = await getGoCart();
      callGo(api, 'addItem', data.id, 1);
      openCart();
    } catch (err) {
      const message = dialog && $('[data-promo-message]', dialog);
      if (message) message.textContent = err.message;
      openCart();
    }
  }

  document.addEventListener('click', async (e) => {
    const add = e.target.closest('[data-add-to-cart]');
    if (add) { await addToCart(add.dataset); return; }
    if (e.target.closest('[data-cart-open]')) { openCart(); return; }
    if (e.target.closest('[data-cart-close]') || e.target === dialog) { closeCart(); return; }

    const inc = e.target.closest('[data-cart-inc]');
    const dec = e.target.closest('[data-cart-dec]');
    const remove = e.target.closest('[data-cart-remove]');
    if (inc) {
      const current = (cartState.items || []).find((i) => i.id === inc.dataset.cartInc)?.qty || 0;
      await setQty(inc.dataset.cartInc, current + 1);
      return;
    }
    if (dec) {
      const current = (cartState.items || []).find((i) => i.id === dec.dataset.cartDec)?.qty || 0;
      await setQty(dec.dataset.cartDec, current - 1);
      return;
    }
    if (remove) {
      await setQty(remove.dataset.cartRemove, 0);
      return;
    }

    if (e.target.closest('[data-promo-remove]')) {
      const api = await getGoCart();
      callGo(api, 'removePromo');
      return;
    }

    const pay = e.target.closest('[data-payment]');
    if (pay) {
      const api = await getGoCart();
      callGo(api, 'setPayment', pay.dataset.payment);
    }
  });

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-promo-form]');
    if (!form) return;
    e.preventDefault();

    const code = form.elements.code.value.trim();
    const message = $('[data-promo-message]', dialog);
    try {
      const api = await getGoCart();
      callGo(api, 'applyPromo', code);
      form.reset();
    } catch (err) {
      message.textContent = err.message;
    }
  });

  /* Кабинет --------------------------------------------------------------- */
  const orderStep = (order) => Math.min(STEPS.length - 1, Math.floor((Date.now() - order.createdAt) / STEP_MS));

  const timelineHtml = (order) => {
    const step = orderStep(order);
    const check = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    return `<ol class="timeline">${STEPS.map((label, i) => `
      <li class="timeline__step${i <= step ? ' timeline__step--done' : ''}${i === step ? ' timeline__step--current' : ''}">
        <span class="timeline__marker"><span>${i <= step ? check : i + 1}</span></span>
        <span class="timeline__label">${label}</span>
      </li>`).join('')}</ol>`;
  };

  const orderHtml = (order, withHead = true) => `
    <article class="order">
      ${withHead ? `<div class="order__head"><span class="order__id">${esc(order.id)}</span><span class="order__date">${new Date(order.createdAt).toLocaleDateString('ru-RU')}</span></div>
      <p class="order__items">${order.items.map((i) => `${esc(i.name)} × ${i.qty}`).join(' · ')}</p>` : ''}
      ${timelineHtml(order)}
      <p class="order__total"><span>${order.payment === 'deposit' ? 'Внесён депозит 25%' : 'Оплачено полностью'}</span><span>${money.format(order.due)}</span></p>
    </article>`;

  function renderUser() {
    const guest = $('[data-auth-guest]');
    const signed = $('[data-auth-user]');
    if (!guest || !signed) return;
    guest.hidden = Boolean(user);
    signed.hidden = !user;
    if (user) $('[data-user-email]', signed).textContent = user;
  }

  function renderCheckout() {
    const section = $('[data-checkout]');
    if (!section) return;
    const items = cartState.items || [];
    const filled = items.length > 0;
    $('[data-checkout-form]', section).hidden = !filled;
    $('[data-checkout-empty]', section).hidden = filled;
    if (!filled) return;
    $('[data-checkout-summary]', section).innerHTML = `
      ${items.map((i) => `<p class="cabinet__summary-line"><span>${esc(i.name)} × ${i.qty}</span><span>${money.format(i.price * i.qty)}</span></p>`).join('')}
      <p class="cabinet__summary-line"><span>Итого</span><span>${money.format(cartState.subtotal)}</span></p>
      ${cartState.promoActive ? `<p class="cabinet__summary-line"><span>Промокод ${esc(cartState.promo)}</span><span>−${money.format(cartState.saved)}</span></p>` : ''}
      <p class="cabinet__summary-line cabinet__summary-line--due"><span>К оплате сейчас${cartState.payment === 'deposit' ? ' (депозит 25%)' : ''}</span><span>${money.format(cartState.due)}</span></p>`;
  }

  function renderOrders() {
    const box = $('[data-orders]');
    if (!box) return;
    $('[data-orders-empty]').hidden = orders.length > 0;
    box.innerHTML = orders.map((order) => orderHtml(order)).join('');
  }

  function initCabinet() {
    renderUser();
    renderCheckout();
    renderOrders();
    setInterval(renderOrders, 30000);

    const login = $('[data-login-form]');
    login?.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = login.elements.email;
      const pass = login.elements.password;
      const emailOk = /^\S+@\S+\.\S+$/.test(email.value.trim());
      email.classList.toggle('form__input--error', !emailOk);
      pass.classList.toggle('form__input--error', !pass.value);
      $('[data-error-for="login-email"]').textContent = emailOk ? '' : 'Неверный email';
      $('[data-error-for="login-password"]').textContent = pass.value ? '' : 'Обязательное поле';
      if (!emailOk || !pass.value) return;
      user = email.value.trim().toLowerCase();
      write(KEY.user, user);
      login.reset();
      renderUser();
    });
    $('[data-logout]')?.addEventListener('click', () => { user = null; write(KEY.user, user); renderUser(); });

    const form = $('[data-checkout-form]');
    const required = ['name', 'email', 'phone', 'city', 'address'];
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      let valid = true;
      required.forEach((name) => {
        const input = form.elements[name];
        const value = input.value.trim();
        const error = !value ? 'Обязательное поле' : name === 'email' && !/^\S+@\S+\.\S+$/.test(value) ? 'Неверный email' : '';
        input.classList.toggle('form__input--error', Boolean(error));
        $(`[data-error-for="${name}"]`, form).textContent = error;
        if (error) valid = false;
      });
      const items = cartState.items || [];
      if (!valid || !items.length) return;

      const order = {
        id: `TRV-${Math.floor(100000 + Math.random() * 900000)}`,
        createdAt: Date.now(),
        items: items.map(({ name, qty }) => ({ name, qty })),
        total: cartState.total,
        due: cartState.due,
        payment: cartState.payment,
        promo: cartState.promoActive ? cartState.promo : null,
        customer: Object.fromEntries(new FormData(form).entries()),
      };
      orders = [order, ...orders];
      write(KEY.orders, orders);
      if (!user) { user = form.elements.email.value.trim().toLowerCase(); write(KEY.user, user); }

      const api = await getGoCart();
      callGo(api, 'clear');

      form.reset();
      renderUser();
      renderOrders();
      const success = $('[data-order-success]');
      $('[data-order-number]', success).textContent = order.id;
      success.hidden = false;
      success.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    const track = $('[data-track-form]');
    track?.addEventListener('submit', (e) => {
      e.preventDefault();
      const number = track.elements.number.value.trim().toUpperCase();
      const result = $('[data-track-result]');
      const found = orders.find((order) => order.id === number);
      result.innerHTML = found ? orderHtml(found, false) : '<p class="panel__text">Заказ не найден.</p>';
    });
  }

  getGoCart().catch((err) => console.error('Ошибка инициализации Go WASM корзины:', err));
  if (document.body.dataset.page === 'cabinet') initCabinet();
})();
