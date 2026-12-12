/* Общий скрипт сайта кофейни «Зёрнышко».
   Работает и со статической версией (GitHub Pages), и с FastAPI-версией,
   где доступны /api/menu, /api/content и админ-панель. */

const MENU_FALLBACK_URL = 'data/products.json';
const DEFAULT_MENU_IMAGE = 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=75';
const PHOTO_PLACEHOLDER = 'images/photo-placeholder.svg';
const MENU_CATEGORY_ORDER = ['Кофе', 'Чай', 'Десерты', 'Завтраки'];

/* API используется только на локальном сервере FastAPI.
   На GitHub Pages и в статической версии данные берутся из JSON. */
const API_ENABLED = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  && ['8000', '8088', '8099'].includes(window.location.port)
  || Boolean(document.getElementById('contentForm'));

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatPrice(value) {
  const price = Number(value);
  if (!Number.isFinite(price)) return '0';
  return Number.isInteger(price) ? String(price) : price.toFixed(2).replace('.', ',');
}

/* ---------- Мобильное меню ---------- */

function initMobileNav() {
  const toggle = document.getElementById('navToggle');
  const nav = document.getElementById('siteNav');
  if (!toggle || !nav) return;

  const close = () => {
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Открыть меню');
  };

  toggle.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
    toggle.setAttribute('aria-label', isOpen ? 'Закрыть меню' : 'Открыть меню');
  });

  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) close();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      close();
      toggle.focus();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 768) close();
  });
}

/* ---------- Кнопка «Наверх» ---------- */

function initToTop() {
  const button = document.getElementById('toTop');
  if (!button) return;

  const update = () => {
    button.classList.toggle('is-visible', window.scrollY > window.innerHeight * 0.6);
  };

  window.addEventListener('scroll', update, { passive: true });
  update();

  button.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

/* ---------- Меню и фильтр ---------- */

let menuProducts = null;
let menuCategory = 'all';

async function fetchMenuProducts() {
  if (API_ENABLED) {
    try {
      const response = await fetch('/api/menu');
      if (!response.ok) throw new Error('API недоступен');
      const data = await response.json();
      if (Array.isArray(data)) return data;
    } catch {
      /* статическая версия — читаем JSON рядом с сайтом */
    }
  }

  const response = await fetch(MENU_FALLBACK_URL);
  if (!response.ok) throw new Error('Не удалось загрузить меню');
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

function renderMenu(products) {
  const container = document.getElementById('menuContent');
  if (!container) return;

  const sorted = [...products].sort((a, b) => {
    const orderA = MENU_CATEGORY_ORDER.indexOf(a.category);
    const orderB = MENU_CATEGORY_ORDER.indexOf(b.category);
    const categoryA = orderA === -1 ? 99 : orderA;
    const categoryB = orderB === -1 ? 99 : orderB;
    return categoryA - categoryB || Number(a.id || 0) - Number(b.id || 0);
  });

  container.innerHTML = sorted.map((item) => {
    const image = item.image_url && item.image_url.trim() ? item.image_url.trim() : DEFAULT_MENU_IMAGE;
    const category = item.category || 'Другое';
    return `
      <article class="menu-item" data-category="${escapeHtml(category)}">
        <img src="${escapeHtml(image)}" alt="${escapeHtml(item.name)}" width="600" height="420">
        <div class="menu-body">
          <h3>${escapeHtml(item.name)}</h3>
          <p>${escapeHtml(item.description || '')}</p>
          <span class="price">${formatPrice(item.price)} ₽</span>
        </div>
      </article>
    `;
  }).join('');
}

function applyMenuFilter(category) {
  const container = document.getElementById('menuContent');
  const filters = document.getElementById('menuFilters');
  if (!container) return;

  menuCategory = category || 'all';
  let visible = 0;

  container.querySelectorAll('.menu-item').forEach((card) => {
    const show = menuCategory === 'all' || card.dataset.category === menuCategory;
    card.hidden = !show;
    if (show) visible += 1;
  });

  if (filters) {
    filters.querySelectorAll('.filter-btn').forEach((button) => {
      const isActive = button.dataset.category === menuCategory;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });
  }

  let empty = container.querySelector('.menu-empty');
  if (!visible) {
    if (!empty) {
      empty = document.createElement('p');
      empty.className = 'menu-empty';
      empty.textContent = 'В этой категории пока нет позиций.';
      container.appendChild(empty);
    }
    empty.hidden = false;
  } else if (empty) {
    empty.hidden = true;
  }
}

async function initMenu() {
  const container = document.getElementById('menuContent');
  if (!container) return;

  const filters = document.getElementById('menuFilters');
  if (filters) {
    filters.addEventListener('click', (event) => {
      const button = event.target.closest('.filter-btn');
      if (!button) return;
      applyMenuFilter(button.dataset.category || 'all');
    });
  }

  applyMenuFilter('all');

  try {
    const products = await fetchMenuProducts();
    if (Array.isArray(products) && products.length > 0) {
      menuProducts = products;
      renderMenu(products);
      applyMenuFilter(menuCategory);
    }
  } catch {
    /* остаются карточки, свёрстанные в menu.html */
  }
}

/* ---------- Бронирование ---------- */

function toISODate(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .split('T')[0];
}

function formatDateRu(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}.${month}.${year}`;
}

function formatPhone(value) {
  let digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('8')) digits = '7' + digits.slice(1);
  if (!digits.startsWith('7')) digits = '7' + digits;
  digits = digits.slice(0, 11);

  let result = '+7';
  if (digits.length > 1) result += ' (' + digits.slice(1, 4);
  if (digits.length >= 4) result += ') ' + digits.slice(4, 7);
  if (digits.length >= 7) result += '-' + digits.slice(7, 9);
  if (digits.length >= 9) result += '-' + digits.slice(9, 11);
  return result;
}

/* ---------- Бронирование ---------- */

let bookingApiPromise = null;

/* Проверяем, доступен ли backend. На GitHub Pages и в статической версии
   /api/health вернёт 404, поэтому форма останется клиентской. */
function detectBookingApi() {
  if (!bookingApiPromise) {
    bookingApiPromise = (async () => {
      try {
        const response = await fetch('/api/health', {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) return false;
        const data = await response.json();
        return data && data.status === 'ok';
      } catch {
        return false;
      }
    })();
  }
  return bookingApiPromise;
}

async function saveBooking(payload) {
  const response = await fetch('/booking', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    /* ответ без JSON — покажем общий текст ошибки */
  }

  if (!response.ok) {
    let text = 'Сервер не принял бронь. Попробуйте ещё раз.';
    const detail = data && data.detail;
    if (typeof detail === 'string') {
      text = detail;
    } else if (Array.isArray(detail) && detail.length > 0) {
      const messages = detail.map((item) => item.msg).filter(Boolean);
      if (messages.length > 0) text = messages.join('; ');
    }
    throw new Error(text);
  }

  return data || {};
}

function initBookingForm() {
  const form = document.getElementById('bookingForm');
  if (!form) return;

  const nameInput = document.getElementById('bookingName');
  const phoneInput = document.getElementById('bookingPhone');
  const dateInput = document.getElementById('bookingDate');
  const timeInput = document.getElementById('bookingTime');
  const guestsInput = document.getElementById('bookingGuests');
  const commentInput = document.getElementById('bookingComment');
  const commentCount = document.getElementById('comment-count');
  const message = document.getElementById('formMessage');
  const note = document.getElementById('bookingNote');
  const submitButton = form.querySelector('button[type="submit"]');
  let bookingSubmitting = false;

  detectBookingApi().then((available) => {
    if (!note) return;
    note.textContent = available
      ? 'Учебный проект. Бронь сохраняется на сервере в data/bookings.json.'
      : 'Учебный проект. Данные формы не передаются.';
  });

  const today = new Date();
  const maxDate = new Date(today);
  maxDate.setDate(maxDate.getDate() + 30);
  const todayISO = toISODate(today);
  const maxDateISO = toISODate(maxDate);

  const setDateLimits = () => {
    dateInput.min = todayISO;
    dateInput.max = maxDateISO;
  };
  setDateLimits();

  const updateCount = () => {
    if (commentCount) commentCount.textContent = `${commentInput.value.length} / 200`;
  };
  updateCount();

  const fieldOf = (input) => input.closest('.field');

  const setError = (input, text) => {
    const field = fieldOf(input);
    if (!field) return;
    field.classList.add('invalid');
    const error = field.querySelector('.field-error');
    if (error) error.textContent = text;
    input.setAttribute('aria-invalid', 'true');
  };

  const clearError = (input) => {
    const field = fieldOf(input);
    if (!field) return;
    field.classList.remove('invalid');
    const error = field.querySelector('.field-error');
    if (error) error.textContent = '';
    input.removeAttribute('aria-invalid');
  };

  const clearAll = () => {
    [nameInput, phoneInput, dateInput, timeInput, guestsInput, commentInput].forEach(clearError);
    message.textContent = '';
    message.className = '';
  };

  const validateName = () => {
    const value = nameInput.value.trim();
    if (!value) return 'Введите имя.';
    const letters = value.replace(/[^А-Яа-яЁёA-Za-z]/g, '');
    if (!/^[А-Яа-яЁёA-Za-z][А-Яа-яЁёA-Za-z\s-]*$/.test(value)) {
      return 'Имя может содержать только буквы, пробел и дефис.';
    }
    if (letters.length < 2) return 'Имя должно содержать минимум 2 буквы.';
    if (value.length > 40) return 'Имя должно содержать не более 40 символов.';
    return '';
  };

  const validatePhone = () => {
    if (!phoneInput.value.trim()) return 'Введите номер телефона.';
    if (!/^\+7 \(\d{3}\) \d{3}-\d{2}-\d{2}$/.test(phoneInput.value)) {
      return 'Введите телефон в формате +7 (999) 123-45-67.';
    }
    return '';
  };

  const validateDate = () => {
    if (!dateInput.value) return 'Выберите дату посещения.';
    if (dateInput.value < todayISO) return 'Выберите дату не раньше сегодняшней.';
    if (dateInput.value > maxDateISO) return 'Дата должна быть не позже чем через 30 дней.';
    return '';
  };

  const validateTime = () => {
    if (!timeInput.value) return 'Выберите время посещения.';
    if (timeInput.value < '09:00' || timeInput.value > '21:00') {
      return 'Выберите время с 09:00 до 21:00.';
    }
    return '';
  };

  const validateGuests = () => {
    const value = Number(guestsInput.value);
    if (!guestsInput.value) return 'Выберите количество гостей.';
    if (!Number.isInteger(value) || value < 1 || value > 8) {
      return 'Количество гостей должно быть от 1 до 8.';
    }
    return '';
  };

  const validateComment = () => {
    if (commentInput.value.length > 200) return 'Комментарий не должен превышать 200 символов.';
    return '';
  };

  phoneInput.addEventListener('input', () => {
    phoneInput.value = formatPhone(phoneInput.value);
    clearError(phoneInput);
  });

  commentInput.addEventListener('input', () => {
    updateCount();
    clearError(commentInput);
  });

  [nameInput, dateInput, timeInput, guestsInput].forEach((input) => {
    input.addEventListener('input', () => clearError(input));
    input.addEventListener('change', () => clearError(input));
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (bookingSubmitting) return;
    clearAll();

    const checks = [
      [nameInput, validateName()],
      [phoneInput, validatePhone()],
      [dateInput, validateDate()],
      [timeInput, validateTime()],
      [guestsInput, validateGuests()],
      [commentInput, validateComment()],
    ];

    const invalid = checks.filter(([, error]) => error);
    if (invalid.length > 0) {
      invalid.forEach(([input, error]) => setError(input, error));
      const count = invalid.length;
      const word = count === 1 ? 'ошибка' : (count >= 2 && count <= 4 ? 'ошибки' : 'ошибок');
      message.textContent = `Проверьте поля формы: ${count} ${word}.`;
      message.classList.add('error');
      invalid[0][0].focus();
      return;
    }

    const guestName = nameInput.value.trim();
    const dateText = formatDateRu(dateInput.value);
    const timeText = timeInput.value;
    const successText = `Спасибо, ${guestName}! Ждём вас ${dateText} в ${timeText}`;

    const resetForm = () => {
      form.reset();
      setDateLimits();
      updateCount();
      [nameInput, phoneInput, dateInput, timeInput, guestsInput, commentInput].forEach(clearError);
    };

    const canSave = await detectBookingApi();
    if (!canSave) {
      message.textContent = successText;
      message.classList.add('success');
      resetForm();
      return;
    }

    bookingSubmitting = true;
    if (submitButton) submitButton.disabled = true;
    message.textContent = 'Сохраняем бронь…';
    message.className = '';

    try {
      await saveBooking({
        name: guestName,
        phone: phoneInput.value,
        booking_date: dateInput.value,
        booking_time: timeText,
        quantity: Number(guestsInput.value),
        description: commentInput.value.trim(),
      });
      message.textContent = successText;
      message.classList.add('success');
      resetForm();
    } catch (error) {
      message.textContent = `Не удалось сохранить бронь: ${error.message}`;
      message.classList.add('error');
    } finally {
      bookingSubmitting = false;
      if (submitButton) submitButton.disabled = false;
    }
  });
}

/* ---------- Редактируемый контент страниц (FastAPI) ---------- */

const CONTENT_PAGE_KEY = (() => {
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const file = path.split('/').pop();
  if (!file || file === 'index' || file === 'index.html') return 'home';
  const key = file.replace(/\.html$/, '');
  return ['menu', 'about', 'booking', 'contacts'].includes(key) ? key : null;
})();

function applySiteContent(data) {
  document.querySelectorAll('[data-content]').forEach((element) => {
    const key = element.dataset.content;
    if (data[key] !== undefined && data[key] !== null) element.textContent = data[key];
  });
  document.querySelectorAll('[data-content-html]').forEach((element) => {
    const key = element.dataset.contentHtml;
    if (data[key] !== undefined && data[key] !== null) element.innerHTML = data[key];
  });
  document.querySelectorAll('[data-content-href]').forEach((element) => {
    const key = element.dataset.contentHref;
    if (data[key]) element.setAttribute('href', data[key]);
  });
  document.querySelectorAll('[data-content-src]').forEach((element) => {
    const key = element.dataset.contentSrc;
    if (data[key]) element.setAttribute('src', data[key]);
  });
}

async function loadSiteContent() {
  if (!CONTENT_PAGE_KEY || !API_ENABLED) return;
  try {
    const response = await fetch('/api/content/' + CONTENT_PAGE_KEY);
    if (!response.ok) return;
    applySiteContent(await response.json());
  } catch {
    /* статическая версия — остаются тексты по умолчанию */
  }
}

const FIELD_LABELS = {
  hero_subtitle: 'Надзаголовок первого экрана',
  hero_title: 'Заголовок первого экрана (можно <br>)',
  hero_text: 'Текст под заголовком',
  hero_button: 'Текст кнопки «Забронировать»',
  advantages_subtitle: 'Надзаголовок блока «Почему мы»',
  advantages_title: 'Заголовок блока преимуществ',
  adv1_emoji: 'Преимущество 1 — эмодзи',
  adv1_title: 'Преимущество 1 — заголовок',
  adv1_text: 'Преимущество 1 — текст',
  adv2_emoji: 'Преимущество 2 — эмодзи',
  adv2_title: 'Преимущество 2 — заголовок',
  adv2_text: 'Преимущество 2 — текст',
  adv3_emoji: 'Преимущество 3 — эмодзи',
  adv3_title: 'Преимущество 3 — заголовок',
  adv3_text: 'Преимущество 3 — текст',
  popular_subtitle: 'Надзаголовок популярного меню',
  popular_title: 'Заголовок популярного меню',
  popular_desc: 'Описание популярного меню',
  reviews_subtitle: 'Надзаголовок отзывов',
  reviews_title: 'Заголовок отзывов',
  review1_text: 'Отзыв 1 — текст',
  review1_name: 'Отзыв 1 — автор',
  review2_text: 'Отзыв 2 — текст',
  review2_name: 'Отзыв 2 — автор',
  review3_text: 'Отзыв 3 — текст',
  review3_name: 'Отзыв 3 — автор',
  banner_title: 'Заголовок зелёного баннера',
  banner_button: 'Кнопка баннера',
  page_subtitle: 'Надзаголовок страницы',
  page_title: 'Заголовок страницы',
  page_desc: 'Описание страницы',
  about_title: 'Заголовок «Наша кофейня»',
  about_p1: 'История — абзац 1',
  about_p2: 'История — абзац 2',
  about_image1: 'Фото интерьера 1 (URL)',
  about_image2: 'Фото интерьера 2 (URL)',
  about_image3: 'Фото интерьера 3 (URL)',
  values_subtitle: 'Надзаголовок ценностей',
  values_title: 'Заголовок ценностей',
  value1_title: 'Ценность 1 — заголовок',
  value1_text: 'Ценность 1 — текст',
  value2_title: 'Ценность 2 — заголовок',
  value2_text: 'Ценность 2 — текст',
  value3_title: 'Ценность 3 — заголовок',
  value3_text: 'Ценность 3 — текст',
  team_subtitle: 'Надзаголовок команды',
  team_title: 'Заголовок команды',
  team1_image: 'Сотрудник 1 — фото (URL)',
  team1_name: 'Сотрудник 1 — имя',
  team1_role: 'Сотрудник 1 — должность',
  team2_image: 'Сотрудник 2 — фото (URL)',
  team2_name: 'Сотрудник 2 — имя',
  team2_role: 'Сотрудник 2 — должность',
  team3_image: 'Сотрудник 3 — фото (URL)',
  team3_name: 'Сотрудник 3 — имя',
  team3_role: 'Сотрудник 3 — должность',
  rules_title: 'Заголовок правил',
  rule1: 'Правило 1',
  rule2: 'Правило 2',
  rule3: 'Правило 3',
  rule4: 'Правило 4',
  address: 'Адрес',
  phone: 'Телефон',
  hours: 'Часы работы',
  map_title: 'Заголовок карты',
  map_src: 'Ссылка для карты (iframe src)',
  social_title: 'Заголовок соцсетей',
  social1_name: 'Соцсеть 1 — название',
  social1_url: 'Соцсеть 1 — ссылка',
  social2_name: 'Соцсеть 2 — название',
  social2_url: 'Соцсеть 2 — ссылка',
  social3_name: 'Соцсеть 3 — название',
  social3_url: 'Соцсеть 3 — ссылка',
};

function prettifyContentKey(key) {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

async function initContentEditor() {
  const form = document.getElementById('contentForm');
  const select = document.getElementById('contentPage');
  const fields = document.getElementById('contentFields');
  const message = document.getElementById('contentMsg');
  if (!form || !select || !fields) return;

  const load = async (page) => {
    fields.innerHTML = '<p class="muted">Загрузка…</p>';
    try {
      const response = await fetch('/api/content/' + page);
      if (!response.ok) throw new Error('Не удалось загрузить страницу');
      const data = await response.json();
      fields.innerHTML = Object.entries(data).map(([key, value]) => {
        const id = 'cf_' + key;
        const label = escapeHtml(FIELD_LABELS[key] || prettifyContentKey(key));
        const text = value === null || value === undefined ? '' : String(value);
        const long = text.length > 60 || text.includes('\n');
        const control = long
          ? `<textarea id="${id}" data-key="${escapeHtml(key)}">${escapeHtml(text)}</textarea>`
          : `<input id="${id}" data-key="${escapeHtml(key)}" type="text" value="${escapeHtml(text)}">`;
        return `<div class="${long ? 'full' : ''}"><label for="${id}">${label}</label>${control}</div>`;
      }).join('');
      if (message) message.textContent = '';
    } catch (error) {
      fields.innerHTML = '';
      if (message) message.textContent = 'Ошибка: ' + error.message;
    }
  };

  select.addEventListener('change', () => load(select.value));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {};
    fields.querySelectorAll('[data-key]').forEach((element) => {
      payload[element.dataset.key] = element.value;
    });

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    if (message) message.textContent = 'Сохранение…';

    try {
      const response = await fetch('/api/content/' + select.value, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.detail || 'Ошибка сохранения');
      if (message) message.textContent = result.message || 'Сохранено';
    } catch (error) {
      if (message) message.textContent = 'Ошибка: ' + error.message;
    } finally {
      submitButton.disabled = false;
    }
  });

  const resetButton = document.getElementById('contentReset');
  if (resetButton) resetButton.addEventListener('click', () => load(select.value));

  load(select.value || 'home');
}

/* ---------- Админ-панель: товары ---------- */

async function loadAdminProducts() {
  const tbody = document.getElementById('productsTableBody');
  const message = document.getElementById('adminMsg');
  if (!tbody) return;

  try {
    const response = await fetch('/api/menu');
    const products = await response.json();
    if (!response.ok) throw new Error(products.detail || 'Ошибка загрузки');

    if (!Array.isArray(products) || products.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">Товаров нет.</td></tr>';
      return;
    }

    tbody.innerHTML = products.map((product) => `
      <tr>
        <td>${product.id}</td>
        <td>${escapeHtml(product.name)}</td>
        <td>${escapeHtml(product.category)}</td>
        <td>${Number(product.price).toFixed(2)}</td>
        <td>${product.stock ?? 0}</td>
        <td>${escapeHtml(product.description || '')}</td>
        <td>
          <div class="row-actions">
            <button class="btn btn-small" type="button" onclick="editProduct(${product.id})">Редактировать</button>
            <button class="btn btn-small btn-danger" type="button" onclick="deleteProduct(${product.id})">Удалить</button>
          </div>
        </td>
      </tr>
    `).join('');
    if (message) message.textContent = '';
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan="7">Ошибка: ${escapeHtml(error.message)}</td></tr>`;
  }
}

function fillAdminForm(product) {
  document.getElementById('productId').value = product.id;
  document.getElementById('name').value = product.name || '';
  document.getElementById('category').value = product.category || '';
  document.getElementById('price').value = product.price ?? '';
  document.getElementById('stock').value = product.stock ?? 0;
  document.getElementById('image_url').value = product.image_url || '';
  document.getElementById('description').value = product.description || '';
  document.getElementById('formTitle').textContent = 'Редактировать товар #' + product.id;
  document.getElementById('submitBtn').textContent = 'Обновить';
}

async function editProduct(id) {
  const message = document.getElementById('adminMsg');
  try {
    const response = await fetch('/api/menu/' + id);
    const product = await response.json();
    if (!response.ok) throw new Error(product.detail || 'Не найдено');
    fillAdminForm(product);
    if (message) message.textContent = '';
  } catch (error) {
    if (message) message.textContent = 'Ошибка: ' + error.message;
  }
}

async function deleteProduct(id) {
  if (!window.confirm('Удалить товар #' + id + '?')) return;
  const message = document.getElementById('adminMsg');
  try {
    const response = await fetch('/api/menu/' + id, { method: 'DELETE' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || 'Ошибка удаления');
    if (message) message.textContent = result.message || 'Удалено';
    await loadAdminProducts();
  } catch (error) {
    if (message) message.textContent = 'Ошибка: ' + error.message;
  }
}

function resetAdminForm() {
  document.getElementById('menuAdminForm').reset();
  document.getElementById('productId').value = '';
  document.getElementById('stock').value = '0';
  document.getElementById('formTitle').textContent = 'Добавить товар';
  document.getElementById('submitBtn').textContent = 'Сохранить';
}

function initAdminProducts() {
  const adminForm = document.getElementById('menuAdminForm');
  if (!adminForm) return;

  const resetButton = document.getElementById('resetBtn');
  if (resetButton) resetButton.addEventListener('click', resetAdminForm);

  adminForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const message = document.getElementById('adminMsg');
    const id = document.getElementById('productId').value;
    const payload = {
      name: document.getElementById('name').value.trim(),
      category: document.getElementById('category').value.trim(),
      price: Number(document.getElementById('price').value),
      stock: Number(document.getElementById('stock').value || 0),
      image_url: document.getElementById('image_url').value.trim() || null,
      description: document.getElementById('description').value.trim() || null,
    };

    const submitButton = document.getElementById('submitBtn');
    submitButton.disabled = true;
    if (message) message.textContent = 'Сохранение...';

    try {
      const url = id ? `/api/menu/${id}` : '/api/menu';
      const method = id ? 'PUT' : 'POST';
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        const errorText = Array.isArray(result.detail)
          ? result.detail.map((error) => error.msg).join(', ')
          : result.detail || 'Ошибка сохранения';
        throw new Error(errorText);
      }
      if (message) message.textContent = result.message || 'Товар сохранён';
      resetAdminForm();
      await loadAdminProducts();
    } catch (error) {
      if (message) message.textContent = 'Ошибка: ' + error.message;
    } finally {
      submitButton.disabled = false;
    }
  });

  loadAdminProducts();
}

/* ---------- Запуск ---------- */

/* Если внешняя фотография не загрузилась, показываем локальную заглушку. */
function applyImageFallback(image) {
  if (!image || image.dataset.fallbackApplied) return;
  image.dataset.fallbackApplied = 'true';
  image.removeAttribute('srcset');
  image.src = PHOTO_PLACEHOLDER;
}

function initImageFallbacks() {
  document.addEventListener('error', (event) => {
    if (event.target instanceof HTMLImageElement) applyImageFallback(event.target);
  }, true);
  document.querySelectorAll('img').forEach((image) => {
    if (image.complete && image.naturalWidth === 0) applyImageFallback(image);
  });
  /* Страховка для «зависших» внешних запросов: если фото не пришло за 8 секунд,
     показываем локальную заглушку вместо пустого места. */
  window.setTimeout(() => {
    document.querySelectorAll('img').forEach((image) => {
      if (!image.dataset.fallbackApplied && (!image.complete || image.naturalWidth === 0)) {
        applyImageFallback(image);
      }
    });
  }, 8000);
}

document.addEventListener('DOMContentLoaded', () => {
  initMobileNav();
  initToTop();
  initImageFallbacks();
  initMenu();
  initBookingForm();
  loadSiteContent();
  initContentEditor();
  initAdminProducts();
});
