/* ============================================================
   cart.js — корзина и избранное.

   Данные хранятся в localStorage (ключи zoo:cart и zoo:fav),
   поэтому переживают перезагрузку страницы. Серверной части нет:
   оформление заказа имитируется на клиенте, номер заказа
   генерируется случайно.

   Корзина: [{ id: 'cat-food-royal', qty: 2 }, …]
   Избранное: ['dog-bed', …]
   ============================================================ */

window.ZooShop = window.ZooShop || {};

(function (window, $) {
  'use strict';

  var Cart = {};
  var Data = null;
  var KEY_CART = 'zoo:cart';
  var KEY_FAV = 'zoo:fav';
  var KEY_PROMO = 'zoo:promo';

  var FREE_DELIVERY_FROM = 70;
  var DELIVERY_PRICE = 5.9;

  var PROMOS = {
    ZOOFEED: { type: 'percent', value: 20, min: 50, title: '−20% на заказ от 50 BYN' },
    FIRST5: { type: 'percent', value: 5, min: 0, title: '−5% на первый заказ' },
    AQUA10: { type: 'percent', value: 10, min: 30, title: '−10% на аквариумистику' }
  };

  /* ------------------------------------------------------------
     Хранилище
     ------------------------------------------------------------ */

  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : null;
      return parsed || fallback;
    } catch (err) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      // Приватный режим или переполнение — просто сообщаем вызывающему
      return false;
    }
  }

  /* ------------------------------------------------------------
     Корзина
     ------------------------------------------------------------ */

  Cart.rawItems = function () {
    var list = read(KEY_CART, []);
    return Array.isArray(list) ? list : [];
  };

  Cart.items = function () {
    var result = [];

    Cart.rawItems().forEach(function (row) {
      var product = Data.byId(row.id);
      if (!product) return;
      var qty = Math.max(1, parseInt(row.qty, 10) || 1);
      result.push({
        product: product,
        qty: qty,
        sum: Math.round(product.price * qty * 100) / 100
      });
    });

    return result;
  };

  Cart.count = function () {
    return Cart.rawItems().reduce(function (acc, row) {
      return acc + (Math.max(1, parseInt(row.qty, 10) || 1));
    }, 0);
  };

  Cart.subtotal = function () {
    return Cart.items().reduce(function (acc, row) { return acc + row.sum; }, 0);
  };

  Cart.add = function (id, qty) {
    qty = Math.max(1, parseInt(qty, 10) || 1);
    var list = Cart.rawItems();
    var found = null;

    list.forEach(function (row) { if (row.id === id) found = row; });

    if (found) {
      found.qty = Math.min(99, found.qty + qty);
    } else {
      list.push({ id: id, qty: qty });
    }

    write(KEY_CART, list);
    updateBadges();
    return found ? found.qty : qty;
  };

  Cart.setQty = function (id, qty) {
    qty = parseInt(qty, 10);
    var list = Cart.rawItems();

    list = list.map(function (row) {
      if (row.id !== id) return row;
      return { id: id, qty: Math.max(1, Math.min(99, qty || 1)) };
    });

    write(KEY_CART, list);
    updateBadges();
  };

  Cart.remove = function (id) {
    write(KEY_CART, Cart.rawItems().filter(function (row) { return row.id !== id; }));
    updateBadges();
  };

  Cart.clear = function () {
    write(KEY_CART, []);
    updateBadges();
  };

  /* ------------------------------------------------------------
     Избранное
     ------------------------------------------------------------ */

  Cart.favourites = function () {
    var list = read(KEY_FAV, []);
    return Array.isArray(list) ? list : [];
  };

  Cart.isFavourite = function (id) {
    return Cart.favourites().indexOf(id) > -1;
  };

  Cart.toggleFavourite = function (id) {
    var list = Cart.favourites();
    var index = list.indexOf(id);
    var added;

    if (index > -1) {
      list.splice(index, 1);
      added = false;
    } else {
      list.push(id);
      added = true;
    }

    write(KEY_FAV, list);
    updateBadges();
    $(document).trigger('zoo:favourites-changed');
    return added;
  };

  /* ------------------------------------------------------------
     Промокод и итоги
     ------------------------------------------------------------ */

  Cart.getPromo = function () {
    var code = '';
    try { code = window.sessionStorage.getItem(KEY_PROMO) || ''; } catch (err) { code = ''; }
    return code && PROMOS[code] ? code : '';
  };

  Cart.setPromo = function (code) {
    var normalized = String(code || '').trim().toUpperCase();
    try {
      if (normalized) window.sessionStorage.setItem(KEY_PROMO, normalized);
      else window.sessionStorage.removeItem(KEY_PROMO);
    } catch (err) { /* sessionStorage может быть недоступен */ }
    return normalized;
  };

  Cart.applyPromo = function (code) {
    var normalized = String(code || '').trim().toUpperCase();
    var promo = PROMOS[normalized];

    if (!promo) {
      return { ok: false, message: 'Промокод не найден. Проверьте написание.' };
    }
    if (Cart.subtotal() < promo.min) {
      return {
        ok: false,
        message: 'Промокод действует при заказе от ' + promo.min + ' BYN.'
      };
    }

    Cart.setPromo(normalized);
    return { ok: true, message: 'Промокод применён: ' + promo.title };
  };

  /**
   * @param {string} delivery 'courier' | 'pickup'
   */
  Cart.totals = function (delivery) {
    var subtotal = Cart.subtotal();
    var code = Cart.getPromo();
    var promo = code ? PROMOS[code] : null;
    var discount = 0;

    if (promo && subtotal >= promo.min) {
      discount = Math.round(subtotal * promo.value) / 100;
    }

    var afterDiscount = subtotal - discount;
    var deliveryPrice = 0;

    if (delivery !== 'pickup' && subtotal > 0) {
      deliveryPrice = afterDiscount >= FREE_DELIVERY_FROM ? 0 : DELIVERY_PRICE;
    }

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      discount: Math.round(discount * 100) / 100,
      delivery: deliveryPrice,
      total: Math.round((afterDiscount + deliveryPrice) * 100) / 100,
      promo: promo,
      freeDeliveryFrom: FREE_DELIVERY_FROM,
      untilFree: Math.max(0, Math.round((FREE_DELIVERY_FROM - afterDiscount) * 100) / 100)
    };
  };

  /* ------------------------------------------------------------
     Счётчики в шапке
     ------------------------------------------------------------ */

  function updateBadges() {
    var cartCount = Cart.count();
    var favCount = Cart.favourites().length;

    $('[data-cart-count]').each(function () {
      var $badge = $(this);
      $badge.text(cartCount).prop('hidden', cartCount === 0);
    });

    $('[data-fav-count]').each(function () {
      var $badge = $(this);
      $badge.text(favCount).prop('hidden', favCount === 0);
    });
  }

  Cart.updateBadges = updateBadges;

  function syncFavButtons() {
    $('[data-fav]').each(function () {
      var $btn = $(this);
      var active = Cart.isFavourite($btn.data('fav'));
      $btn.toggleClass('is-active', active).attr('aria-pressed', String(active));
    });
  }

  Cart.syncFavButtons = syncFavButtons;

  /* ------------------------------------------------------------
     Глобальные обработчики кнопок
     ------------------------------------------------------------ */

  $(document).on('click', '[data-add-to-cart]', function (event) {
    event.preventDefault();

    var $btn = $(this);
    var id = $btn.data('add-to-cart');
    var product = Data.byId(id);
    if (!product) return;

    var qty = 1;

    // На карточке товара количество берётся из счётчика
    var $qtyInput = $btn.closest('[data-product-buy]').find('[data-qty-input]');
    if ($qtyInput.length) qty = parseInt($qtyInput.val(), 10) || 1;

    Cart.add(id, qty);
    window.ZooShop.UI.toast(
      product.name + ' — добавлено в корзину' + (qty > 1 ? ' (' + qty + ' шт.)' : ''),
      'success'
    );
  });

  $(document).on('click', '[data-fav]', function (event) {
    event.preventDefault();

    var id = $(this).data('fav');
    var product = Data.byId(id);
    var added = Cart.toggleFavourite(id);

    syncFavButtons();

    if (product) {
      window.ZooShop.UI.toast(
        added ? 'Добавлено в избранное: ' + product.name : 'Удалено из избранного',
        added ? 'success' : 'info'
      );
    }
  });

  /* ------------------------------------------------------------
     Счётчик количества на странице товара
     ------------------------------------------------------------ */

  $(document).on('click', '[data-qty-plus], [data-qty-minus]', function () {
    var $btn = $(this);
    var $wrap = $btn.closest('.qty');
    var $input = $wrap.find('[data-qty-input]');
    if (!$input.length) $input = $wrap.find('input');

    var current = parseInt($input.val(), 10) || 1;
    var next = $btn.is('[data-qty-plus]') ? current + 1 : current - 1;

    $input.val(Math.max(1, Math.min(99, next))).trigger('change');
  });

  $(document).on('change', '[data-qty-input]', function () {
    var value = parseInt(this.value, 10) || 1;
    this.value = Math.max(1, Math.min(99, value));
  });

  /* ------------------------------------------------------------
     Страница корзины
     ------------------------------------------------------------ */

  function renderCartRow(item) {
    var product = item.product;
    var image = product.images[0] || { src: '', alt: '' };
    var url = 'product.html?id=' + encodeURIComponent(product.id);

    return '' +
      '<div class="cart-item" data-cart-item data-id="' + product.id + '">' +
        '<a class="cart-item__media" href="' + url + '">' +
          '<img src="' + image.src + '" alt="' + (image.alt || product.name) + '" ' +
               'width="92" height="92" loading="lazy">' +
        '</a>' +
        '<div>' +
          '<span class="cart-item__brand">' + product.brand + '</span>' +
          '<h3 class="cart-item__title"><a href="' + url + '">' + product.name + '</a></h3>' +
          '<div class="cart-item__controls">' +
            '<div class="qty">' +
              '<button class="qty__btn" type="button" data-qty-minus ' +
                      'aria-label="Уменьшить количество">' + Data.icon('i-minus', 16) + '</button>' +
              '<input class="qty__input" type="text" inputmode="numeric" value="' + item.qty + '" ' +
                     'data-qty-input data-cart-qty aria-label="Количество товара">' +
              '<button class="qty__btn" type="button" data-qty-plus ' +
                      'aria-label="Увеличить количество">' + Data.icon('i-plus', 16) + '</button>' +
            '</div>' +
            '<button class="cart-item__remove" type="button" data-cart-remove>Удалить</button>' +
          '</div>' +
        '</div>' +
        '<div class="cart-item__sum">' +
          Data.formatPrice(item.sum) +
          '<div class="cart-item__unit">' + Data.formatPrice(product.price) + ' × ' + item.qty + '</div>' +
        '</div>' +
      '</div>';
  }

  function renderSummary(delivery) {
    var totals = Cart.totals(delivery);

    $('[data-sum-subtotal]').text(Data.formatPrice(totals.subtotal));
    $('[data-sum-total]').text(Data.formatPrice(totals.total));

    var $discountRow = $('[data-sum-discount-row]');
    if (totals.discount > 0) {
      $discountRow.prop('hidden', false);
      $('[data-sum-discount]').text('−' + Data.formatPrice(totals.discount));
      $('[data-sum-promo-title]').text(totals.promo ? totals.promo.title : '');
    } else {
      $discountRow.prop('hidden', true);
    }

    var $delivery = $('[data-sum-delivery]');
    if (totals.delivery === 0) {
      $delivery.text(delivery === 'pickup' ? 'самовывоз' : 'бесплатно');
    } else {
      $delivery.text(Data.formatPrice(totals.delivery));
    }

    var $hint = $('[data-delivery-hint]');
    if ($hint.length) {
      if (delivery === 'pickup') {
        $hint.text('Самовывоз из магазина на пр-те Независимости, 44 — сегодня после 12:00.');
      } else if (totals.untilFree > 0) {
        $hint.text('До бесплатной доставки не хватает ' + Data.formatPrice(totals.untilFree) + '.');
      } else {
        $hint.text('Доставка бесплатная: сумма заказа превышает ' + FREE_DELIVERY_FROM + ' BYN.');
      }
    }

    $('[data-cart-total-count]').text(Cart.count());
  }

  function renderCartPage() {
    var $list = $('[data-cart-items]');
    if (!$list.length) return;

    var items = Cart.items();
    var isEmpty = items.length === 0;

    $('[data-cart-layout]').toggleClass('is-hidden', isEmpty);
    $('[data-cart-empty]').toggleClass('is-hidden', !isEmpty);
    $('[data-cart-filled]').toggleClass('is-hidden', isEmpty);

    if (isEmpty) {
      updateBadges();
      return;
    }

    $list.html(items.map(renderCartRow).join(''));

    var $promoApplied = $('[data-promo-applied]');
    var promoCode = Cart.getPromo();
    if (promoCode && PROMOS[promoCode]) {
      $promoApplied.prop('hidden', false).find('[data-promo-code]').text(promoCode);
    } else {
      $promoApplied.prop('hidden', true);
    }

    renderSummary(currentDelivery());
    updateBadges();
  }

  function currentDelivery() {
    var value = $('[data-delivery-option]:checked').val();
    return value || 'courier';
  }

  $(document).on('change', '[data-cart-qty]', function () {
    var $row = $(this).closest('[data-cart-item]');
    Cart.setQty($row.data('id'), this.value);
    renderCartPage();
  });

  $(document).on('click', '[data-cart-remove]', function () {
    var $row = $(this).closest('[data-cart-item]');
    var product = Data.byId($row.data('id'));

    Cart.remove($row.data('id'));
    renderCartPage();

    window.ZooShop.UI.toast(
      product ? 'Удалено из корзины: ' + product.name : 'Товар удалён из корзины',
      'info'
    );
  });

  $(document).on('click', '[data-cart-clear]', function () {
    Cart.clear();
    renderCartPage();
    window.ZooShop.UI.toast('Корзина очищена', 'info');
  });

  $(document).on('submit', '[data-promo-form]', function (event) {
    event.preventDefault();

    var $form = $(this);
    var code = $form.find('input').val();
    var result = Cart.applyPromo(code);

    window.ZooShop.UI.toast(result.message, result.ok ? 'success' : 'error');

    if (result.ok) {
      $form.find('input').val('');
      renderCartPage();
    }
  });

  $(document).on('click', '[data-promo-remove]', function () {
    Cart.setPromo('');
    renderCartPage();
    window.ZooShop.UI.toast('Промокод отменён', 'info');
  });

  $(document).on('change', '[data-delivery-option]', function () {
    var delivery = currentDelivery();
    $('[data-address-block]').toggleClass('is-hidden', delivery === 'pickup');
    $('[data-pickup-block]').toggleClass('is-hidden', delivery !== 'pickup');
    renderSummary(delivery);
  });

  /* ------------------------------------------------------------
     Оформление заказа
     ------------------------------------------------------------ */

  function orderNumber() {
    var now = new Date();
    var stamp = String(now.getFullYear()).slice(2) +
      ('0' + (now.getMonth() + 1)).slice(-2) +
      ('0' + now.getDate()).slice(-2);
    var random = Math.floor(1000 + Math.random() * 9000);
    return 'ZM-' + stamp + '-' + random;
  }

  $(document).on('submit', '[data-checkout-form]', function (event) {
    event.preventDefault();

    var $form = $(this);
    var Forms = window.ZooShop.Forms;

    if (Forms && !Forms.validate($form)) return;

    if (Cart.count() === 0) {
      window.ZooShop.UI.toast('Корзина пуста', 'error');
      return;
    }

    var number = orderNumber();
    var totals = Cart.totals(currentDelivery());

    $('[data-order-number]').text(number);
    $('[data-order-total]').text(Data.formatPrice(totals.total));

    $('[data-cart-layout]').addClass('is-hidden');
    $('[data-cart-empty]').addClass('is-hidden');
    $('[data-checkout-block]').addClass('is-hidden');
    $('[data-order-success]').removeClass('is-hidden').prop('hidden', false);

    Cart.clear();
    Cart.setPromo('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.ZooShop.UI.toast('Заказ оформлен: ' + number, 'success');
  });

  /* ------------------------------------------------------------
     Инициализация
     ------------------------------------------------------------ */

  $(function () {
    Data = window.ZooShop.Data;

    updateBadges();
    syncFavButtons();
    renderCartPage();

    $(document).on('zoo:catalog-ready', function () {
      syncFavButtons();
      if ($('[data-cart-items]').length) renderCartPage();
    });
  });

  window.ZooShop.Cart = Cart;
})(window, window.jQuery);
