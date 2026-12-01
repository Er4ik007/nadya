/* ============================================================
   forms.js — валидация форм без серверной части.

   Каждое поле с атрибутом data-validate проверяется по своему
   правилу. Ошибка выводится в .field__error рядом с полем,
   сообщение об успехе — в .form__status.

   Правила: name | phone | email | message | address | agree
   ============================================================ */

window.ZooShop = window.ZooShop || {};

(function (window, $) {
  'use strict';

  var Forms = {};

  var RULES = {
    name: {
      test: function (value) {
        return /^[А-Яа-яЁёA-Za-z][А-Яа-яЁёA-Za-z\s-]{1,39}$/.test(value.trim());
      },
      message: 'Укажите имя: буквы, минимум 2 символа'
    },
    phone: {
      test: function (value) {
        var digits = value.replace(/\D/g, '');
        return digits.length >= 9 && digits.length <= 13;
      },
      message: 'Укажите телефон в формате +375 (29) 123-45-67'
    },
    email: {
      test: function (value) {
        return /^[^\s@]+@[^\s@]+\.[A-Za-zА-Яа-я]{2,}$/.test(value.trim());
      },
      message: 'Укажите корректный адрес почты'
    },
    message: {
      test: function (value) {
        return value.trim().length >= 20;
      },
      message: 'Сообщение должно быть не короче 20 символов'
    },
    address: {
      test: function (value) {
        return value.trim().length >= 5;
      },
      message: 'Укажите улицу, дом и квартиру'
    },
    agree: {
      test: function (value, $input) {
        return $input.is(':checked');
      },
      message: 'Без согласия на обработку данных заявку отправить нельзя'
    }
  };

  function fieldOf($input) {
    var $field = $input.closest('[data-field]');
    return $field.length ? $field : $input.closest('.field');
  }

  function setError($input, message) {
    var $field = fieldOf($input);
    $field.addClass('is-invalid');

    var $error = $field.find('[data-error]');
    if ($error.length && message) $error.text(message);

    $input.attr('aria-invalid', 'true');
  }

  function clearError($input) {
    var $field = fieldOf($input);
    $field.removeClass('is-invalid');
    $input.removeAttr('aria-invalid');
  }

  function validateField($input) {
    var rule = $input.data('validate');

    if (!rule && $input.prop('required')) {
      rule = $input.attr('type') === 'checkbox' ? 'agree' : 'name';
    }

    if (!rule || !RULES[rule]) return true;

    var value = $input.val() || '';
    var ok = RULES[rule].test(value, $input);

    if (ok) {
      clearError($input);
    } else {
      setError($input, RULES[rule].message);
    }

    return ok;
  }

  /**
   * Проверяет всю форму. Возвращает true, если ошибок нет,
   * и переводит фокус на первое проблемное поле.
   */
  Forms.validate = function ($form) {
    var $fields = $form.find('[data-validate], [required]');
    var firstInvalid = null;

    $fields.each(function () {
      var $input = $(this);
      if (!validateField($input) && !firstInvalid) firstInvalid = $input;
    });

    if (firstInvalid) {
      firstInvalid.trigger('focus');
      if (window.ZooShop.UI) {
        window.ZooShop.UI.toast('Проверьте выделенные поля формы', 'error');
      }
      return false;
    }

    return true;
  };

  /* ------------------------------------------------------------
     Живая проверка
     ------------------------------------------------------------ */

  $(document).on('blur change', '[data-validate]', function () {
    var $input = $(this);
    if ($input.val() || $input.is(':checked')) validateField($input);
  });

  $(document).on('input', '[data-validate]', function () {
    var $input = $(this);
    if (fieldOf($input).hasClass('is-invalid')) validateField($input);
  });

  /* ------------------------------------------------------------
     Маска телефона: +375 (29) 123-45-67
     ------------------------------------------------------------ */

  $(document).on('input', '[data-validate="phone"]', function () {
    var input = this;
    var digits = input.value.replace(/\D/g, '');

    if (digits.indexOf('375') === 0) digits = digits.slice(3);
    digits = digits.slice(0, 9);

    var out = '+375';
    if (digits.length > 0) out += ' (' + digits.slice(0, 2);
    if (digits.length >= 2) out += ') ' + digits.slice(2, 5);
    if (digits.length >= 5) out += '-' + digits.slice(5, 7);
    if (digits.length >= 7) out += '-' + digits.slice(7, 9);

    input.value = out;
  });

  /* ------------------------------------------------------------
     Отправка форм (демонстрационный режим)
     ------------------------------------------------------------ */

  function showStatus($form, type, message) {
    var $status = $form.find('[data-form-status]');
    if (!$status.length) return;

    $status
      .removeClass('is-success is-error')
      .addClass(type === 'error' ? 'is-error' : 'is-success')
      .text(message);
  }

  $(document).on('submit', '[data-subscribe-form], [data-contact-form], [data-review-form]', function (event) {
    event.preventDefault();

    var $form = $(this);
    var $status = $form.find('[data-form-status]');
    if ($status.length) $status.removeClass('is-success is-error').text('');

    if (!Forms.validate($form)) return;

    var message = $form.data('success') ||
      'Спасибо! Заявка отправлена. Мы свяжемся в рабочие часы.';

    showStatus($form, 'success', message);
    if (window.ZooShop.UI) window.ZooShop.UI.toast(message, 'success');

    $form[0].reset();
    $form.find('[data-field]').removeClass('is-invalid');

    // Через 8 секунд убираем сообщение, чтобы не мешало
    window.setTimeout(function () {
      $form.find('[data-form-status]').removeClass('is-success is-error').text('');
    }, 8000);
  });

  window.ZooShop.Forms = Forms;
})(window, window.jQuery);
