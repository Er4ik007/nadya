/* ============================================================
   data.js — загрузка каталога из XML и построение карточек.

   Данные хранятся в data/products.xml. Генератор tools/build.mjs
   дублирует их в data/catalog-data.js, чтобы страница работала
   и при открытии файла напрямую (без сервера): браузер не разрешает
   fetch() для file://, а обычный <script> — разрешает.

   Порядок загрузки: XML → разбор через DOMParser → массив товаров
   → построение DOM-узлов карточек.
   ============================================================ */

window.ZooShop = window.ZooShop || {};

(function (window, $) {
  'use strict';

  var CATALOG_URL = 'data/products.xml';
  var IMG_BASE = 'assets/img/products/';

  var state = {
    xml: null,
    products: [],
    categories: [],
    currency: 'BYN',
    updated: ''
  };

  /* ------------------------------------------------------------
     Разбор XML
     ------------------------------------------------------------ */

  function parseXml(xmlText) {
    var parser = new DOMParser();
    var doc = parser.parseFromString(xmlText, 'application/xml');

    var error = doc.querySelector('parsererror');
    if (error) {
      throw new Error('Ошибка разбора XML: ' + error.textContent.trim().slice(0, 120));
    }
    return doc;
  }

  function text(node, selector, fallback) {
    var found = node.querySelector(selector);
    if (!found) return fallback || '';
    return (found.textContent || '').trim() || fallback || '';
  }

  function attr(node, name, fallback) {
    var value = node.getAttribute(name);
    return value === null || value === '' ? (fallback || '') : value;
  }

  function toNumber(value, fallback) {
    var num = parseFloat(String(value).replace(',', '.'));
    return isNaN(num) ? (fallback || 0) : num;
  }

  function readProduct(node) {
    var id = attr(node, 'id');
    var images = [];
    var imageNodes = node.querySelectorAll('images > image');

    if (imageNodes.length > 0) {
      Array.prototype.forEach.call(imageNodes, function (img) {
        images.push({
          src: attr(img, 'src'),
          alt: attr(img, 'alt', '')
        });
      });
    } else {
      // Изображения не описаны в XML — используем соглашение об именах файлов
      images.push({ src: IMG_BASE + id + '.jpg', alt: '' });
      images.push({ src: IMG_BASE + id + '-2.jpg', alt: '' });
    }

    var specs = [];
    Array.prototype.forEach.call(node.querySelectorAll('specs > spec'), function (spec) {
      specs.push({
        group: attr(spec, 'group', 'Прочее'),
        name: attr(spec, 'name'),
        value: attr(spec, 'value')
      });
    });

    var price = toNumber(attr(node, 'price'));
    var oldPrice = toNumber(attr(node, 'old-price'), 0);

    return {
      id: id,
      category: attr(node, 'category'),
      brand: attr(node, 'brand'),
      badge: attr(node, 'badge'),
      price: price,
      oldPrice: oldPrice > price ? oldPrice : 0,
      discount: oldPrice > price ? Math.round((1 - price / oldPrice) * 100) : 0,
      rating: toNumber(attr(node, 'rating'), 0),
      reviews: toNumber(attr(node, 'reviews'), 0),
      stock: attr(node, 'stock', 'in'),
      isNew: attr(node, 'is-new') === 'true',
      name: text(node, 'name'),
      short: text(node, 'short'),
      description: text(node, 'description'),
      specs: specs,
      images: images
    };
  }

  function readCatalog(doc) {
    var root = doc.documentElement;
    state.currency = attr(root, 'currency', 'BYN');
    state.updated = attr(root, 'updated', '');

    state.categories = Array.prototype.map.call(
      doc.querySelectorAll('categories > category'),
      function (node) {
        return {
          id: attr(node, 'id'),
          title: attr(node, 'title'),
          icon: attr(node, 'icon'),
          href: attr(node, 'href')
        };
      }
    );

    state.products = Array.prototype.map.call(
      doc.querySelectorAll('products > product'),
      readProduct
    );

    state.xml = doc;
  }

  /* ------------------------------------------------------------
     Форматирование
     ------------------------------------------------------------ */

  function formatPrice(value) {
    var rounded = Math.round(value * 100) / 100;
    var parts = rounded.toFixed(2).split('.');
    var integer = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    var decimals = parts[1] === '00' ? '' : ',' + parts[1];
    return integer + decimals + ' ' + state.currency;
  }

  function formatNumber(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function plural(number, one, few, many) {
    var n = Math.abs(number) % 100;
    var n1 = n % 10;
    if (n > 10 && n < 20) return many;
    if (n1 > 1 && n1 < 5) return few;
    if (n1 === 1) return one;
    return many;
  }

  var BADGES = {
    hit: { text: 'Хит', cls: 'badge--hit' },
    sale: { text: 'Скидка', cls: 'badge--sale' },
    new: { text: 'Новинка', cls: 'badge--new' }
  };

  var STOCK = {
    in: { text: 'В наличии', cls: 'badge--stock' },
    order: { text: 'Под заказ', cls: 'badge--order' },
    out: { text: 'Нет в наличии', cls: 'badge--out' }
  };

  function icon(name, size) {
    size = size || 20;
    return '<svg class="i" width="' + size + '" height="' + size +
      '" aria-hidden="true"><use href="#' + name + '"></use></svg>';
  }

  function starsHtml(rating) {
    var full = Math.round(rating);
    var out = '';
    for (var i = 1; i <= 5; i++) {
      out += '<svg class="i" width="13" height="13" aria-hidden="true" style="opacity:' +
        (i <= full ? 1 : 0.28) + '"><use href="#i-star"></use></svg>';
    }
    return '<span class="stars" aria-hidden="true">' + out + '</span>';
  }

  /* ------------------------------------------------------------
     Карточка товара
     ------------------------------------------------------------ */

  function badgeHtml(product) {
    var items = [];

    if (product.discount > 0) {
      items.push('<span class="badge badge--sale">−' + product.discount + '%</span>');
    } else if (product.badge && BADGES[product.badge]) {
      items.push('<span class="badge ' + BADGES[product.badge].cls + '">' +
        BADGES[product.badge].text + '</span>');
    }

    if (product.isNew && product.badge !== 'new') {
      items.push('<span class="badge badge--new">Новинка</span>');
    }

    return items.length
      ? '<span class="product-card__badges">' + items.join('') + '</span>'
      : '';
  }

  function cardHtml(product) {
    var image = product.images[0] || { src: '', alt: '' };
    var alt = image.alt || product.name;
    var url = 'product.html?id=' + encodeURIComponent(product.id);
    var outOfStock = product.stock === 'out';

    var priceHtml = '<span class="price' + (product.oldPrice ? ' price--sale' : '') + '">' +
      formatPrice(product.price) + '</span>';

    if (product.oldPrice) {
      priceHtml += '<span class="price__old">' + formatPrice(product.oldPrice) + '</span>';
    }

    var button = outOfStock
      ? '<button class="btn btn--outline btn--sm" type="button" disabled>Нет в наличии</button>'
      : '<button class="btn btn--primary btn--sm" type="button" data-add-to-cart="' + product.id + '">' +
        icon('i-cart', 16) + '<span>В корзину</span></button>';

    return '' +
      '<article class="product-card" data-product-card data-id="' + product.id + '">' +
        '<a class="product-card__media" href="' + url + '" tabindex="-1">' +
          '<img src="' + image.src + '" alt="' + alt + '" width="400" height="300" loading="lazy">' +
          badgeHtml(product) +
        '</a>' +
        '<button class="product-card__fav" type="button" data-fav="' + product.id +
          '" aria-label="Добавить в избранное: ' + product.name + '" aria-pressed="false">' +
          icon('i-heart', 18) +
        '</button>' +
        '<div class="product-card__body">' +
          '<span class="product-card__brand">' + product.brand + '</span>' +
          '<h3 class="product-card__title"><a href="' + url + '">' + product.name + '</a></h3>' +
          '<span class="product-card__meta">' +
            starsHtml(product.rating) +
            '<span>' + product.rating.toFixed(1) + ' · ' + product.reviews + ' ' +
              plural(product.reviews, 'отзыв', 'отзыва', 'отзывов') + '</span>' +
          '</span>' +
          '<span class="product-card__price">' + priceHtml + '</span>' +
          '<span class="product-card__actions">' + button + '</span>' +
        '</div>' +
      '</article>';
  }

  /* ------------------------------------------------------------
     Выборки
     ------------------------------------------------------------ */

  function getAll() {
    return state.products.slice();
  }

  function byId(id) {
    for (var i = 0; i < state.products.length; i++) {
      if (state.products[i].id === id) return state.products[i];
    }
    return null;
  }

  function byCategory(category) {
    if (!category) return getAll();
    return state.products.filter(function (p) { return p.category === category; });
  }

  function categoryTitle(id) {
    for (var i = 0; i < state.categories.length; i++) {
      if (state.categories[i].id === id) return state.categories[i].title;
    }
    return '';
  }

  /**
   * Поиск по названию, бренду, категории и описанию.
   * Возвращает массив товаров, отсортированный по релевантности.
   */
  function search(query) {
    var q = String(query || '').trim().toLowerCase();
    if (q.length < 2) return [];

    return getAll()
      .map(function (product) {
        var name = product.name.toLowerCase();
        var haystack = [
          name,
          product.brand.toLowerCase(),
          categoryTitle(product.category).toLowerCase(),
          product.short.toLowerCase()
        ].join(' ');

        var score = 0;
        if (name.indexOf(q) === 0) score += 100;
        else if (name.indexOf(q) > -1) score += 60;
        if (product.brand.toLowerCase().indexOf(q) > -1) score += 40;
        if (haystack.indexOf(q) > -1) score += 10;

        return { product: product, score: score };
      })
      .filter(function (item) { return item.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .map(function (item) { return item.product; });
  }

  /* ------------------------------------------------------------
     Отрисовка сеток

     Контейнер помечается атрибутом data-products. Параметры:
       data-badge="hit|sale|new" — только с этой меткой
       data-category="cats"      — только из категории
       data-limit="4"            — ограничить количество
       data-empty="текст"        — что показать, если ничего не нашлось
     ------------------------------------------------------------ */

  function renderContainer(container) {
    var $el = $(container);
    var list = getAll();
    var badge = $el.data('badge');
    var category = $el.data('category');
    var limit = parseInt($el.data('limit'), 10);
    var sort = $el.data('sort');

    if (category) list = list.filter(function (p) { return p.category === category; });

    if (badge) {
      list = list.filter(function (p) {
        return p.badge === badge || (badge === 'new' && p.isNew);
      });
    }

    if (sort === 'price-asc') list.sort(function (a, b) { return a.price - b.price; });
    if (sort === 'price-desc') list.sort(function (a, b) { return b.price - a.price; });
    if (sort === 'rating') list.sort(function (a, b) { return b.rating - a.rating; });

    if (limit > 0) list = list.slice(0, limit);

    if (list.length === 0) {
      $el.html(
        '<div class="empty-state" style="grid-column:1/-1">' +
          '<span class="empty-state__icon">' + icon('i-box', 30) + '</span>' +
          '<h3 class="empty-state__title">Пока пусто</h3>' +
          '<p class="empty-state__text">' + ($el.data('empty') || 'Товары не найдены.') + '</p>' +
        '</div>'
      );
      return;
    }

    $el.html(list.map(cardHtml).join(''));
    $(document).trigger('zoo:products-rendered', [container, list]);
  }

  function renderAllContainers() {
    $('[data-products]').each(function () { renderContainer(this); });
  }

  /* ------------------------------------------------------------
     Загрузка
     ------------------------------------------------------------ */

  function load() {
    // 1. Данные, внедрённые генератором: работают и при file://
    if (typeof window.ZOO_CATALOG_XML === 'string' && window.ZOO_CATALOG_XML) {
      readCatalog(parseXml(window.ZOO_CATALOG_XML));
      renderAllContainers();
      $(document).trigger('zoo:catalog-ready');
      return $.Deferred().resolve().promise();
    }

    // 2. Резервный путь: запрос к XML-файлу (нужен локальный сервер)
    var deferred = $.Deferred();

    $.ajax({
      url: CATALOG_URL,
      dataType: 'text',
      cache: false
    })
      .done(function (xmlText) {
        try {
          readCatalog(parseXml(xmlText));
          renderAllContainers();
          $(document).trigger('zoo:catalog-ready');
          deferred.resolve();
        } catch (err) {
          console.error(err);
          deferred.reject(err);
        }
      })
      .fail(function () {
        console.error(
          'Не удалось загрузить каталог. Откройте сайт через локальный сервер ' +
          '(start-server.bat) или выполните node tools/build.mjs.'
        );
        deferred.reject();
      });

    return deferred.promise();
  }

  window.ZooShop.Data = {
    load: load,
    state: state,    getAll: getAll,
    byId: byId,
    byCategory: byCategory,
    categoryTitle: categoryTitle,
    search: search,
    cardHtml: cardHtml,
    starsHtml: starsHtml,
    icon: icon,
    formatPrice: formatPrice,
    formatNumber: formatNumber,
    plural: plural,
    renderContainer: renderContainer,
    renderAllContainers: renderAllContainers,
    BADGES: BADGES,
    STOCK: STOCK
  };

  /* Автозапуск.
     Данные грузятся в следующем такте после DOMContentLoaded: к этому
     моменту остальные модули (каталог, товар, корзина) уже подписались
     на событие zoo:catalog-ready и успевают получить его. */
  $(function () {
    window.setTimeout(load, 0);
  });
})(window, window.jQuery);
