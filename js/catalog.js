/* ============================================================
   catalog.js — страница каталога: фильтры, сортировка, поиск,
   пагинация «Показать ещё» и синхронизация состояния с адресом.

   Состояние хранится в строке запроса:
     catalog.html?category=cats&brand=Royal+Canin&sort=price-asc&q=корм
   Так ссылкой можно поделиться, а кнопка «назад» возвращает фильтры.
   ============================================================ */

window.ZooShop = window.ZooShop || {};

(function (window, $) {
  'use strict';

  var Data = null;
  var PAGE_SIZE = 9;

  var state = {
    category: '',
    brands: [],
    maxPrice: 0,
    onlyStock: false,
    onlySale: false,
    query: '',
    sort: 'popular',
    view: 'grid',
    shown: PAGE_SIZE
  };

  var limits = { min: 0, max: 400 };

  /* ------------------------------------------------------------
     Чтение и запись адреса
     ------------------------------------------------------------ */

  function readUrl() {
    var params = new URLSearchParams(window.location.search);

    state.category = params.get('category') || '';
    state.query = params.get('q') || '';
    state.sort = params.get('sort') || 'popular';
    state.onlySale = params.get('sale') === '1';
    state.view = params.get('view') === 'favorites' ? 'favorites' : 'grid';

    var brands = params.get('brand');
    state.brands = brands ? brands.split(',').filter(Boolean) : [];

    var maxPrice = parseInt(params.get('max'), 10);
    // 0 означает «фильтр по цене не задан»: верхняя граница подставится после загрузки данных
    state.maxPrice = isNaN(maxPrice) ? 0 : maxPrice;
  }

  function writeUrl() {
    var params = new URLSearchParams();

    if (state.category) params.set('category', state.category);
    if (state.brands.length) params.set('brand', state.brands.join(','));
    if (state.maxPrice < limits.max) params.set('max', state.maxPrice);
    if (state.onlySale) params.set('sale', '1');
    if (state.query) params.set('q', state.query);
    if (state.sort !== 'popular') params.set('sort', state.sort);
    if (state.view === 'favorites') params.set('view', 'favorites');

    var query = params.toString();
    var url = window.location.pathname + (query ? '?' + query : '');

    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', url);
    }
  }

  /* ------------------------------------------------------------
     Фильтрация
     ------------------------------------------------------------ */

  function baseList() {
    var list = Data.getAll();

    if (state.view === 'favorites') {
      var favourites = window.ZooShop.Cart.favourites();
      list = list.filter(function (p) { return favourites.indexOf(p.id) > -1; });
    }

    return list;
  }

  function filteredList() {
    var list = baseList();

    if (state.category) {
      list = list.filter(function (p) { return p.category === state.category; });
    }

    if (state.brands.length) {
      list = list.filter(function (p) { return state.brands.indexOf(p.brand) > -1; });
    }

    if (state.maxPrice < limits.max) {
      list = list.filter(function (p) { return p.price <= state.maxPrice; });
    }

    if (state.onlyStock) {
      list = list.filter(function (p) { return p.stock === 'in'; });
    }

    if (state.onlySale) {
      list = list.filter(function (p) { return p.oldPrice > 0 || p.badge === 'sale'; });
    }

    if (state.query) {
      var found = Data.search(state.query).map(function (p) { return p.id; });
      list = list.filter(function (p) { return found.indexOf(p.id) > -1; });
    }

    return sortList(list);
  }

  function sortList(list) {
    var sorted = list.slice();

    switch (state.sort) {
      case 'price-asc':
        sorted.sort(function (a, b) { return a.price - b.price; });
        break;
      case 'price-desc':
        sorted.sort(function (a, b) { return b.price - a.price; });
        break;
      case 'rating':
        sorted.sort(function (a, b) { return b.rating - a.rating; });
        break;
      case 'new':
        sorted.sort(function (a, b) {
          return Number(b.isNew) - Number(a.isNew) || b.rating - a.rating;
        });
        break;
      default:
        // «По популярности»: сначала хиты, затем по числу отзывов
        sorted.sort(function (a, b) {
          var hitA = a.badge === 'hit' ? 1 : 0;
          var hitB = b.badge === 'hit' ? 1 : 0;
          return hitB - hitA || b.reviews - a.reviews;
        });
    }

    return sorted;
  }

  /* ------------------------------------------------------------
     Отрисовка
     ------------------------------------------------------------ */

  function renderGrid() {
    var list = filteredList();
    var $grid = $('[data-catalog-grid]');
    var visible = list.slice(0, state.shown);

    $('[data-catalog-count]').text(list.length);

    if (list.length === 0) {
      $grid.html(
        '<div class="empty-state catalog-empty" style="grid-column:1/-1">' +
          '<span class="empty-state__icon">' + Data.icon('i-search', 30) + '</span>' +
          '<h3 class="empty-state__title">Ничего не нашлось</h3>' +
          '<p class="empty-state__text">' +
            (state.view === 'favorites'
              ? 'В избранном пока пусто. Нажмите на сердечко в карточке товара, чтобы сохранить его.'
              : 'Попробуйте изменить фильтры или сбросить их.') +
          '</p>' +
          (state.view === 'favorites'
            ? '<a class="btn btn--primary" href="catalog.html">Перейти в каталог</a>'
            : '<button class="btn btn--outline" type="button" data-filters-reset>Сбросить фильтры</button>') +
        '</div>'
      );
    } else {
      $grid.html(visible.map(Data.cardHtml).join('')).removeClass('is-hidden');
    }

    var $more = $('[data-load-more]');
    var left = list.length - visible.length;

    $more.toggleClass('is-hidden', left <= 0);
    $('[data-load-more-count]').text(left);
    $('[data-load-more-progress]').text(
      'Показано ' + visible.length + ' из ' + list.length
    );

    $grid.toggleClass('catalog-grid--list', state.view === 'list');

    // Новые кнопки «в избранное» должны получить актуальное состояние
    if (window.ZooShop.Cart && window.ZooShop.Cart.syncFavButtons) {
      window.ZooShop.Cart.syncFavButtons();
    }

    renderChips();
    renderHeadings(list.length);
  }

  function renderHeadings(count) {
    var $title = $('[data-catalog-title]');
    var $text = $('[data-catalog-subtitle]');

    if (state.view === 'favorites') {
      $title.text('Избранное');
      $text.text('Товары, которые вы сохранили. Всего: ' + count + '.');
      return;
    }

    if (state.query) {
      $title.text('Поиск: «' + state.query + '»');
      $text.text('Найдено товаров: ' + count + '. Уточните запрос или сбросьте фильтры.');
      return;
    }

    if (state.category) {
      $title.text(Data.categoryTitle(state.category));
      $text.text('Товаров в разделе: ' + count + '. Доставка по Минску — от 2 часов.');
      return;
    }

    $title.text('Каталог товаров');
    $text.text('Всего ' + count + ' товаров в семи разделах. Фильтры помогают сузить выбор.');
  }

  function renderChips() {
    var $chips = $('[data-catalog-chips]');
    var items = [];

    if (state.category) {
      items.push(chip('Раздел: ' + Data.categoryTitle(state.category), 'category'));
    }

    state.brands.forEach(function (brand) {
      items.push(chip('Бренд: ' + brand, 'brand', brand));
    });

    if (state.maxPrice < limits.max) {
      items.push(chip('До ' + Data.formatPrice(state.maxPrice), 'price'));
    }

    if (state.onlyStock) items.push(chip('В наличии', 'stock'));
    if (state.onlySale) items.push(chip('Со скидкой', 'sale'));
    if (state.query) items.push(chip('Поиск: ' + state.query, 'query'));

    if (items.length === 0) {
      $chips.attr('hidden', true).empty();
      return;
    }

    var html = items.join('') +
      '<button class="chip chip--reset" type="button" data-filters-reset>Сбросить всё</button>';

    $chips.html(html).removeAttr('hidden');
  }

  function chip(label, type, value) {
    return '<span class="chip">' + label +
      '<button class="chip__remove" type="button" data-chip="' + type + '"' +
      (value ? ' data-chip-value="' + value + '"' : '') +
      ' aria-label="Убрать фильтр: ' + label + '">' +
      Data.icon('i-close', 12) + '</button></span>';
  }

  function renderBrands() {
    var $box = $('[data-filter-brands]');
    if (!$box.length) return;

    var list = baseList();
    if (state.category) {
      list = list.filter(function (p) { return p.category === state.category; });
    }

    var counts = {};
    list.forEach(function (p) {
      counts[p.brand] = (counts[p.brand] || 0) + 1;
    });

    var brands = Object.keys(counts).sort(function (a, b) { return a.localeCompare(b); });

    $box.html(brands.map(function (brand) {
      var checked = state.brands.indexOf(brand) > -1;
      return '<li><label class="checkbox">' +
        '<input type="checkbox" value="' + brand + '" data-filter-brand' +
        (checked ? ' checked' : '') + '>' +
        '<span>' + brand + '</span>' +
        '<span class="checkbox__count">' + counts[brand] + '</span>' +
        '</label></li>';
    }).join(''));
  }

  function syncControls() {
    $('[data-filter-category]').each(function () {
      this.checked = this.value === state.category;
    });

    var $range = $('[data-filter-price]');
    if ($range.length) {
      $range.val(state.maxPrice);
      $('[data-filter-price-value]').text(Data.formatPrice(state.maxPrice));
    }

    $('[data-filter-stock]').prop('checked', state.onlyStock);
    $('[data-filter-sale]').prop('checked', state.onlySale);
    $('[data-sort]').val(state.sort);

    $('[data-view]').each(function () {
      var active = $(this).data('view') === state.view;
      $(this).toggleClass('is-active', active).attr('aria-pressed', String(active));
    });
  }

  /* ------------------------------------------------------------
     Применение изменений
     ------------------------------------------------------------ */

  function apply(options) {
    if (!options || options.resetPaging !== false) state.shown = PAGE_SIZE;

    writeUrl();
    syncControls();
    renderGrid();

    $(document).trigger('zoo:catalog-updated');
  }

  /* ------------------------------------------------------------
     Обработчики
     ------------------------------------------------------------ */

  $(document).on('change', '[data-filter-category]', function () {
    state.category = this.checked ? this.value : '';
    state.brands = [];
    renderBrands();
    apply();
  });

  $(document).on('change', '[data-filter-brand]', function () {
    var brand = this.value;
    var index = state.brands.indexOf(brand);

    if (this.checked && index === -1) state.brands.push(brand);
    if (!this.checked && index > -1) state.brands.splice(index, 1);

    apply();
  });

  $(document).on('input', '[data-filter-price]', function () {
    state.maxPrice = parseInt(this.value, 10);
    $('[data-filter-price-value]').text(Data.formatPrice(state.maxPrice));
  });

  $(document).on('change', '[data-filter-price]', function () {
    state.maxPrice = parseInt(this.value, 10);
    apply();
  });

  $(document).on('change', '[data-filter-stock]', function () {
    state.onlyStock = this.checked;
    apply();
  });

  $(document).on('change', '[data-filter-sale]', function () {
    state.onlySale = this.checked;
    apply();
  });

  $(document).on('change', '[data-sort]', function () {
    state.sort = this.value;
    apply();
  });

  $(document).on('click', '[data-view]', function () {
    state.view = $(this).data('view');
    apply();
  });

  $(document).on('click', '[data-filters-reset]', function () {
    state.category = '';
    state.brands = [];
    state.maxPrice = limits.max;
    state.onlyStock = false;
    state.onlySale = false;
    state.query = '';
    state.view = 'grid';
    state.sort = 'popular';

    renderBrands();
    apply();

    window.ZooShop.UI.toast('Фильтры сброшены', 'info');
  });

  $(document).on('click', '[data-chip]', function () {
    var type = $(this).data('chip');
    var value = $(this).data('chip-value');

    if (type === 'category') state.category = '';
    if (type === 'price') state.maxPrice = limits.max;
    if (type === 'stock') state.onlyStock = false;
    if (type === 'sale') state.onlySale = false;
    if (type === 'query') state.query = '';
    if (type === 'brand') {
      state.brands = state.brands.filter(function (b) { return b !== value; });
    }

    renderBrands();
    apply();
  });

  $(document).on('click', '[data-load-more]', function () {
    state.shown += PAGE_SIZE;
    apply({ resetPaging: false });
  });

  // Мобильная панель фильтров
  $(document).on('click', '[data-filters-open]', function () {
    $('[data-filters]').addClass('is-open');
    $('[data-filters-backdrop]').addClass('is-open');
    $('body').css('overflow', 'hidden');
  });

  $(document).on('click', '[data-filters-close], [data-filters-backdrop]', function () {
    $('[data-filters]').removeClass('is-open');
    $('[data-filters-backdrop]').removeClass('is-open');
    $('body').css('overflow', '');
  });

  /* ------------------------------------------------------------
     Инициализация
     ------------------------------------------------------------ */

  $(function () {
    Data = window.ZooShop.Data;
    if (!Data) return;

    $(document).on('zoo:catalog-ready', function () {
      var prices = Data.getAll().map(function (p) { return Math.ceil(p.price / 10) * 10; });
      limits.max = Math.max.apply(null, prices.concat([100]));

      readUrl();
      if (!state.maxPrice || state.maxPrice > limits.max) state.maxPrice = limits.max;

      $('[data-filter-price]').attr({ min: 10, max: limits.max, step: 10 });

      // Заголовок страницы из адреса нужен до первой отрисовки
      if (state.query) {
        var $input = $('[data-search-input]');
        if ($input.length) $input.val(state.query);
      }

      renderBrands();
      apply();
    });

    $(document).on('zoo:catalog-updated', function () {
      $('[data-filters-open]').find('[data-filters-count]').text(filteredList().length);
    });

    // Вид «Избранное» обновляется при добавлении товара из сетки
    $(document).on('zoo:favourites-changed', function () {
      if (state.view === 'favorites') apply();
    });
  });

  window.ZooShop.Catalog = {
    apply: apply,
    state: state,
    filteredList: filteredList
  };
})(window, window.jQuery);
