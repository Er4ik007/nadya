/* ============================================================
   ui.js — интерфейсные сценарии на jQuery:
   мобильное меню, подсказки поиска, аккордеон, вкладки,
   таймер акции, тосты, кнопка «наверх», модальные окна,
   анимация появления блоков, подмена отсутствующих картинок.
   ============================================================ */

window.ZooShop = window.ZooShop || {};

(function (window, $) {
  'use strict';

  var UI = {};

  /* ------------------------------------------------------------
     Тосты (всплывающие уведомления)
     ------------------------------------------------------------ */

  UI.toast = function (message, type) {
    var $wrap = $('[data-toasts]');
    if (!$wrap.length) {
      $wrap = $('<div class="toasts" data-toasts aria-live="polite"></div>').appendTo('body');
    }

    var icons = { success: 'i-check', error: 'i-alert', info: 'i-info' };
    var iconName = icons[type] || icons.info;

    var $toast = $(
      '<div class="toast toast--' + (type || 'info') + '" role="status">' +
        '<span class="toast__icon">' +
          '<svg class="i" width="18" height="18" aria-hidden="true"><use href="#' + iconName + '"></use></svg>' +
        '</span>' +
        '<span class="toast__text"></span>' +
      '</div>'
    );

    $toast.find('.toast__text').text(message);
    $wrap.append($toast);

    window.setTimeout(function () {
      $toast.addClass('is-hiding');
      window.setTimeout(function () { $toast.remove(); }, 260);
    }, 3600);
  };

  /* ------------------------------------------------------------
     Мобильное меню
     ------------------------------------------------------------ */

  function openDrawer() {
    var $drawer = $('[data-drawer]');
    if (!$drawer.length) return;

    $drawer.addClass('is-open').attr('aria-hidden', 'false');
    $('body').css('overflow', 'hidden');
    $('[data-drawer-open]').attr('aria-expanded', 'true');
    $drawer.find('[data-drawer-close]').first().trigger('focus');
  }

  function closeDrawer() {
    var $drawer = $('[data-drawer]');
    if (!$drawer.length) return;

    if (document.activeElement && $drawer[0].contains(document.activeElement)) {
      $('[data-drawer-open]').first().trigger('focus');
    }

    $drawer.removeClass('is-open').attr('aria-hidden', 'true');
    $('body').css('overflow', '');
    $('[data-drawer-open]').attr('aria-expanded', 'false');
  }

  $(document).on('click', '[data-drawer-open]', function () {
    openDrawer();
  });

  $(document).on('click', '[data-drawer-close], [data-drawer]', function (event) {
    // Закрываем по клику на подложку, но не по клику внутри панели
    if (event.target === this || $(this).is('[data-drawer-close]')) {
      closeDrawer();
    }
  });

  /* ------------------------------------------------------------
     Подсказки поиска
     ------------------------------------------------------------ */

  var hintTimer = null;

  function buildHints(query) {
    var $hints = $('[data-search-hints]');
    var Data = window.ZooShop.Data;
    if (!$hints.length || !Data || !Data.state.products.length) return;

    if (query.trim().length < 2) {
      $hints.attr('hidden', true).empty();
      return;
    }

    var found = Data.search(query).slice(0, 5);

    if (found.length === 0) {
      $hints.attr('hidden', true).empty();
      return;
    }

    var html = found.map(function (product) {
      var safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var title = product.name.replace(
        new RegExp(safeQuery, 'ig'),
        function (match) { return '<span class="search__hint-mark">' + match + '</span>'; }
      );

      return '<li class="search__hint">' +
        '<a href="product.html?id=' + encodeURIComponent(product.id) + '">' +
          '<img src="' + product.images[0].src + '" alt="" width="40" height="40" ' +
               'style="border-radius:8px;object-fit:cover;flex:none">' +
          '<span>' + title + '<br>' +
            '<small class="muted">' + Data.formatPrice(product.price) + '</small>' +
          '</span>' +
        '</a></li>';
    }).join('');

    $hints.html(html).removeAttr('hidden');
  }

  $(document).on('input', '[data-search-input]', function () {
    var value = this.value;
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(function () { buildHints(value); }, 180);
  });

  $(document).on('keydown', '[data-search-input]', function (event) {
    if (event.key === 'Escape') {
      $('[data-search-hints]').attr('hidden', true).empty();
    }
  });

  $(document).on('click', function (event) {
    if (!$(event.target).closest('[data-search]').length) {
      $('[data-search-hints]').attr('hidden', true);
    }
  });

  /* ------------------------------------------------------------
     Аккордеон
     ------------------------------------------------------------ */

  $(document).on('click', '[data-accordion-btn]', function () {
    var $btn = $(this);
    var $item = $btn.closest('.accordion__item');
    var $group = $btn.closest('[data-accordion]');
    var isOpen = $item.hasClass('is-open');
    var single = !$group.length || $group.data('multi') !== true;

    if (single && !isOpen) {
      $group.find('.accordion__item').removeClass('is-open')
        .find('[data-accordion-btn]').attr('aria-expanded', 'false');
    }

    $item.toggleClass('is-open', !isOpen);
    $btn.attr('aria-expanded', String(!isOpen));
  });

  /* ------------------------------------------------------------
     Вкладки
     ------------------------------------------------------------ */

  $(document).on('click', '[data-tab]', function () {
    var $tab = $(this);
    var $group = $tab.closest('[data-tabs]');
    var name = $tab.data('tab');

    $group.find('[data-tab]').attr('aria-selected', 'false').removeClass('is-active');
    $tab.attr('aria-selected', 'true').addClass('is-active');

    $group.find('[data-tab-panel]').each(function () {
      var $panel = $(this);
      var active = $panel.data('tab-panel') === name;
      $panel.prop('hidden', !active);
      $panel.toggleClass('is-active', active);
    });
  });

  // Стрелки влево/вправо переключают вкладки — привычное поведение
  $(document).on('keydown', '[data-tab]', function (event) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;

    var $tabs = $(this).closest('[data-tabs]').find('[data-tab]');
    var index = $tabs.index(this);
    var next = event.key === 'ArrowRight' ? index + 1 : index - 1;

    if (next < 0) next = $tabs.length - 1;
    if (next >= $tabs.length) next = 0;

    $tabs.eq(next).trigger('focus').trigger('click');
    event.preventDefault();
  });

  /* ------------------------------------------------------------
     Таймер обратного отсчёта до конца акции
     ------------------------------------------------------------ */

  function pad(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function initCountdowns() {
    var $timers = $('[data-countdown]');
    if (!$timers.length) return;

    function tick() {
      var now = Date.now();

      $timers.each(function () {
        var $timer = $(this);
        var target = Date.parse($timer.data('countdown'));
        if (isNaN(target)) return;

        var left = Math.max(0, target - now);
        var totalSeconds = Math.floor(left / 1000);

        var days = Math.floor(totalSeconds / 86400);
        var hours = Math.floor((totalSeconds % 86400) / 3600);
        var minutes = Math.floor((totalSeconds % 3600) / 60);
        var seconds = totalSeconds % 60;

        $timer.find('[data-days]').text(pad(days));
        $timer.find('[data-hours]').text(pad(hours));
        $timer.find('[data-minutes]').text(pad(minutes));
        $timer.find('[data-seconds]').text(pad(seconds));
      });
    }

    tick();
    window.setInterval(tick, 1000);
  }

  /* ------------------------------------------------------------
     Кнопка «наверх»
     ------------------------------------------------------------ */

  function initToTop() {
    var $btn = $('[data-to-top]');
    if (!$btn.length) return;

    function update() {
      $btn.toggleClass('is-visible', window.scrollY > 420);
    }

    $(window).on('scroll', update);
    update();

    $btn.on('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ------------------------------------------------------------
     Модальные окна: [data-modal-open="id"] / [data-modal-close]
     ------------------------------------------------------------ */

  UI.openModal = function (id) {
    var $modal = $('#' + id);
    if (!$modal.length) return;

    $modal.addClass('is-open').attr('aria-hidden', 'false');
    $('body').css('overflow', 'hidden');
    $modal.find('[data-modal-close]').first().trigger('focus');
  };

  UI.closeModal = function ($modal) {
    $modal = $modal && $modal.length ? $modal : $('.modal.is-open');
    if (!$modal.length) return;

    $modal.removeClass('is-open').attr('aria-hidden', 'true');
    if (!$('[data-drawer].is-open').length) $('body').css('overflow', '');
  };

  $(document).on('click', '[data-modal-open]', function () {
    UI.openModal($(this).data('modal-open'));
  });

  $(document).on('click', '[data-modal-close]', function () {
    UI.closeModal($(this).closest('.modal'));
  });

  $(document).on('click', '.modal', function (event) {
    if (event.target === this) UI.closeModal($(this));
  });

  /* ------------------------------------------------------------
     Escape закрывает верхний слой
     ------------------------------------------------------------ */

  $(document).on('keydown', function (event) {
    if (event.key !== 'Escape') return;

    if ($('.modal.is-open').length) {
      UI.closeModal();
      return;
    }
    if ($('[data-drawer].is-open').length) {
      closeDrawer();
    }
  });

  /* ------------------------------------------------------------
     Появление блоков при прокрутке
     ------------------------------------------------------------ */

  function initReveal() {
    var $items = $('.reveal');
    if (!$items.length) return;

    if (!('IntersectionObserver' in window)) {
      $items.addClass('is-visible');
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          $(entry.target).addClass('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    $items.each(function () { observer.observe(this); });
  }

  /* ------------------------------------------------------------
     Подмена отсутствующих изображений заглушкой
     ------------------------------------------------------------ */

  var PLACEHOLDER =
    'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">' +
        '<rect width="400" height="300" fill="#FBF3EF"/>' +
        '<g fill="none" stroke="#D9A566" stroke-width="6" stroke-linecap="round">' +
          '<circle cx="200" cy="132" r="34"/>' +
          '<circle cx="160" cy="98" r="16"/><circle cx="240" cy="98" r="16"/>' +
          '<circle cx="144" cy="140" r="13"/><circle cx="256" cy="140" r="13"/>' +
        '</g>' +
        '<text x="200" y="212" text-anchor="middle" font-family="Segoe UI, Arial" ' +
          'font-size="17" fill="#8C7A75">Фото товара</text>' +
      '</svg>'
    );

  function bindImageFallback() {
    $(document).on('error', 'img', function () {
      var $img = $(this);

      // Заглушка ставится один раз, чтобы не зациклить событие
      if ($img.data('fallback')) return;
      $img.data('fallback', true).attr('src', PLACEHOLDER).addClass('is-placeholder');
    });
  }

  /* ------------------------------------------------------------
     Подсветка раздела каталога в верхнем меню

     Статичный пункт «Каталог» подсвечивает сборщик, но выбранный
     раздел (?category=cats) известен только в браузере — поэтому
     активный пункт переставляется здесь.
     ------------------------------------------------------------ */

  UI.syncNavCategory = function (category) {
    var $links = $('.nav__link[data-nav]');
    if (!$links.length) return;

    var current = category;
    if (current === undefined || current === null) {
      current = new URLSearchParams(window.location.search).get('category') || '';
    }

    $links.removeClass('nav__link--active').removeAttr('aria-current');

    var $target = current ? $('.nav__link[data-nav="' + current + '"]') : $();
    if (!$target.length) $target = $('.nav__link[data-nav="catalog"]');

    $target.addClass('nav__link--active').attr('aria-current', 'page');
  };

  /* ------------------------------------------------------------
     Выезд разделов каталога из пункта «Каталог»

     Разделы свёрнуты везде, кроме страниц каталога и товара.
     При переходе с другой страницы меню сначала раскрывается,
     и только потом происходит переход — поэтому анимация видна
     на обеих сторонах навигации. Обратный переход так же
     «задвигает» разделы перед сменой страницы.
     ------------------------------------------------------------ */

  var NAV_DELAY = 260;

  function reducedMotion() {
    return window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function catalogNavIsOpen() {
    return $('.nav__catalog').hasClass('is-open');
  }

  function setCatalogNav(open) {
    var $wrap = $('.nav__catalog');
    if (!$wrap.length) return;

    $wrap.toggleClass('is-open', open);

    // inert исключает свёрнутые пункты из порядка табуляции
    var node = $wrap[0];
    if (open) {
      node.removeAttribute('inert');
      node.removeAttribute('aria-hidden');
    } else {
      node.setAttribute('inert', '');
      node.setAttribute('aria-hidden', 'true');
    }
  }

  function onCatalogPage() {
    return /(?:^|\/)(?:catalog|product)\.html$/.test(window.location.pathname);
  }

  // Ссылки, ведущие в каталог, раскрывают разделы перед переходом
  $(document).on('click', 'a[href]', function (event) {
    var href = $(this).attr('href') || '';

    if (!href || href.charAt(0) === '#') return;
    if (/^(https?:|mailto:|tel:|javascript:|data:)/.test(href)) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.which && event.which !== 1) return;
    if (this.target && this.target !== '_self') return;
    if (reducedMotion()) return;

    var goesToCatalog = /(?:catalog|product)\.html/.test(href);
    if (goesToCatalog === catalogNavIsOpen()) return;

    event.preventDefault();
    var url = this.href;
    setCatalogNav(goesToCatalog);

    window.setTimeout(function () {
      window.location.href = url;
    }, NAV_DELAY);
  });

  /* ------------------------------------------------------------
     Инициализация
     ------------------------------------------------------------ */

  $(function () {
    bindImageFallback();
    initCountdowns();
    initToTop();
    initReveal();
    UI.syncNavCategory();

    setCatalogNav(false);
    if (onCatalogPage()) {
      // Раскрываем в следующем кадре, чтобы сработал переход
      window.requestAnimationFrame(function () {
        window.setTimeout(function () { setCatalogNav(true); }, 40);
      });
    }

    // Фильтры каталога меняют раздел без перезагрузки страницы
    $(document).on('zoo:catalog-updated', function () {
      var Catalog = window.ZooShop.Catalog;
      UI.syncNavCategory(Catalog && Catalog.state ? Catalog.state.category : '');
    });

    // Плавная прокрутка к якорям внутри страницы
    $(document).on('click', 'a[href^="#"]:not([href="#"])', function (event) {
      var id = $(this).attr('href').slice(1);
      var $target = $('#' + id);
      if (!$target.length) return;

      event.preventDefault();
      var top = $target.offset().top - 90;
      window.scrollTo({ top: top, behavior: 'smooth' });

      if (history.replaceState) history.replaceState(null, '', '#' + id);
    });
  });

  window.ZooShop.UI = UI;
})(window, window.jQuery);
