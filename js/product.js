/* ============================================================
   product.js — страница товара.

   Идентификатор берётся из адреса: product.html?id=cat-food-royal.
   Если товар не найден, показывается блок «Товар не найден»,
   а основное содержимое скрывается.
   ============================================================ */

window.ZooShop = window.ZooShop || {};

(function (window, $) {
  'use strict';

  var Data = null;
  var UI = null;

  function param(name) {
    return new URLSearchParams(window.location.search).get(name) || '';
  }

  function specGroups(product) {
    var order = [];
    var map = {};

    product.specs.forEach(function (spec) {
      if (!map[spec.group]) {
        map[spec.group] = [];
        order.push(spec.group);
      }
      map[spec.group].push(spec);
    });

    return order.map(function (group) { return { title: group, items: map[group] }; });
  }

  function renderSpecs(product) {
    var groups = specGroups(product);

    // Короткая таблица на вкладке «Описание» — первые четыре характеристики
    var shortRows = product.specs.slice(0, 4).map(function (spec) {
      return '<tr><th scope="row">' + spec.name + '</th><td>' + spec.value + '</td></tr>';
    });
    $('[data-specs]').html(shortRows.join(''));

    var $full = $('[data-specs-full]');

    if (!groups.length) {
      $full.html('<tr><td class="muted">Характеристики ещё не заполнены.</td></tr>');
      return;
    }

    var rows = [];

    groups.forEach(function (group) {
      rows.push(
        '<tr class="specs__group"><th colspan="2">' + group.title + '</th></tr>'
      );
      group.items.forEach(function (spec) {
        rows.push(
          '<tr><th scope="row">' + spec.name + '</th><td>' + spec.value + '</td></tr>'
        );
      });
    });

    $full.html(rows.join(''));
  }

  function renderGallery(product) {
    var images = product.images.length ? product.images : [{ src: '', alt: product.name }];

    var $main = $('[data-gallery-main]');
    $main.attr({
      src: images[0].src,
      alt: images[0].alt || product.name
    });

    var $thumbs = $('[data-gallery-thumbs]');
    $thumbs.empty();

    if (images.length < 2) {
      $thumbs.addClass('is-hidden');
      return;
    }

    images.forEach(function (image, index) {
      $thumbs.append(
        '<button class="gallery__thumb' + (index === 0 ? ' is-active' : '') + '" ' +
        'type="button" data-gallery-thumb="' + index + '" ' +
        'aria-label="Фото ' + (index + 1) + '">' +
          '<img src="' + image.src + '" alt="" width="120" height="120" loading="lazy">' +
        '</button>'
      );
    });
  }

  function reviewTemplate(product) {
    var reviews = [
      {
        name: 'Ольга В.',
        date: '18 ноября 2026',
        rating: 5,
        text: 'Беру второй раз. Упаковка целая, срок годности большой — до 2028 года. ' +
              'Курьер привёз на следующий день, позвонил заранее.'
      },
      {
        name: 'Сергей П.',
        date: '2 ноября 2026',
        rating: 4,
        text: 'Товар соответствует описанию. Единственное — хотелось бы больше вариантов ' +
              'по весу упаковки, пришлось заказывать две.'
      }
    ];

    return reviews.map(function (review) {
      var initials = review.name.split(' ').map(function (part) {
        return part.charAt(0);
      }).join('');

      return '' +
        '<article class="review">' +
          '<header class="review__head">' +
            '<span class="review__avatar" aria-hidden="true">' + initials + '</span>' +
            '<div>' +
              '<div class="review__name">' + review.name + '</div>' +
              '<div class="review__date">' + review.date + '</div>' +
            '</div>' +
          '</header>' +
          '<div class="stars" role="img" aria-label="Оценка ' + review.rating + ' из 5">' +
            Data.starsHtml(review.rating) +
          '</div>' +
          '<p class="review__text">' + review.text + '</p>' +
          '<p class="review__product">' + product.name + '</p>' +
        '</article>';
    }).join('');
  }

  function renderRelated(product) {
    var list = Data.getAll().filter(function (item) {
      return item.category === product.category && item.id !== product.id;
    });

    if (list.length === 0) {
      list = Data.getAll().filter(function (item) { return item.id !== product.id; });
    }

    $('[data-related]').html(list.slice(0, 4).map(Data.cardHtml).join(''));
  }

  function render(product) {
    var Data = window.ZooShop.Data;
    var categoryTitle = Data.categoryTitle(product.category);
    var stock = Data.STOCK[product.stock] || Data.STOCK.in;

    document.title = product.name + ' — купить в магазине';

    $('[data-category-link]').text(categoryTitle).attr(
      'href',
      'catalog.html?category=' + product.category
    );
    $('[data-product-crumb]').text(product.name);

    $('[data-p-brand]').text(product.brand);
    $('[data-p-title]').text(product.name);
    $('[data-p-sku]').text(product.id.toUpperCase());
    $('[data-p-short]').text(product.short);

    $('[data-p-rating]').html(
      Data.starsHtml(product.rating) +
      '<span>' + product.rating.toFixed(1) + ' · ' +
      product.reviews + ' ' + Data.plural(product.reviews, 'отзыв', 'отзыва', 'отзывов') +
      '</span>'
    );

    $('[data-p-stock]').text(stock.text).addClass('badge ' + stock.cls);

    $('[data-p-price]').text(Data.formatPrice(product.price));

    if (product.oldPrice) {
      $('[data-p-price]').addClass('price--sale');
      $('[data-p-old]').text(Data.formatPrice(product.oldPrice)).removeClass('is-hidden');
      $('[data-p-discount]').text('−' + product.discount + '%').removeClass('is-hidden');
    } else {
      $('[data-p-old]').addClass('is-hidden');
      $('[data-p-discount]').addClass('is-hidden');
    }

    if (product.stock === 'out') {
      $('[data-product-buy]').find('[data-add-to-cart]')
        .prop('disabled', true).find('span').text('Нет в наличии');
    } else {
      $('[data-product-buy]').find('[data-add-to-cart]')
        .attr('data-add-to-cart', product.id);
    }

    $('[data-product-id]').val(product.id);

    // Кнопка избранного получает идентификатор товара
    $('[data-product-fav]').attr('data-fav', product.id);

    renderGallery(product);

    $('[data-description]').html('<p>' + product.description + '</p>');
    renderSpecs(product);

    var $reviews = $('[data-reviews]');
    $reviews.html(reviewTemplate(product));
    $('[data-reviews-count]').text(product.reviews);

    renderRelated(product);

    $('[data-product-root]').removeClass('is-hidden');
    $('[data-product-skeleton]').addClass('is-hidden');

    // Кнопки избранного на странице синхронизируются с хранилищем
    window.ZooShop.Cart.syncFavButtons();

    // В меню подсвечивается раздел, к которому относится товар
    if (window.ZooShop.UI && window.ZooShop.UI.syncNavCategory) {
      window.ZooShop.UI.syncNavCategory(product.category);
    }

    // Микроразметка товара для поисковых систем
    updateJsonLd(product);
  }

  function updateJsonLd(product) {
    var block = document.getElementById('product-jsonld');
    if (!block) return;

    var data = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      sku: product.id,
      brand: { '@type': 'Brand', name: product.brand },
      description: product.short,
      image: product.images.map(function (image) { return image.src; }),
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: product.rating,
        reviewCount: product.reviews
      },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'BYN',
        price: product.price,
        availability: product.stock === 'out'
          ? 'https://schema.org/OutOfStock'
          : 'https://schema.org/InStock'
      }
    };

    block.textContent = JSON.stringify(data);
  }

  function showNotFound() {
    $('[data-product-root]').addClass('is-hidden');
    $('[data-product-skeleton]').addClass('is-hidden');
    $('[data-product-notfound]').removeClass('is-hidden');
  }

  $(function () {
    Data = window.ZooShop.Data;
    UI = window.ZooShop.UI;

    $(document).on('zoo:catalog-ready', function () {
      var id = param('id');

      if (!id) {
        showNotFound();
        return;
      }

      var product = Data.byId(id);

      if (!product) {
        showNotFound();
        return;
      }

      render(product);
    });

    // Переключение миниатюр галереи
    $(document).on('click', '[data-gallery-thumb]', function () {
      var index = parseInt($(this).data('gallery-thumb'), 10);
      var product = Data.byId($('[data-product-id]').val());
      if (!product || !product.images[index]) return;

      $('[data-gallery-main]').attr({
        src: product.images[index].src,
        alt: product.images[index].alt || product.name
      });

      $('[data-gallery-thumb]').removeClass('is-active');
      $(this).addClass('is-active');
    });

    // Ссылка «Перейти к оформлению» на странице корзины
    $(document).on('click', '[data-goto-checkout]', function (event) {
      event.preventDefault();
      var top = $('#checkout').offset().top - 90;
      window.scrollTo({ top: top, behavior: 'smooth' });
    });
  });

  window.ZooShop.Product = { render: render };
})(window, window.jQuery);
