// Booking form
const bookingForm = document.getElementById('bookingForm');

if (bookingForm) {
  const dateInput = document.getElementById('bookingDate');
  const formMessage = document.getElementById('formMessage');

  if (dateInput) {
    const today = new Date();
    const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
      .toISOString()
      .split('T')[0];
    dateInput.min = localDate;
  }

  bookingForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!bookingForm.checkValidity()) {
      bookingForm.reportValidity();
      return;
    }

    const formData = new FormData(bookingForm);
    const booking = Object.fromEntries(formData.entries());
    if (formMessage) formMessage.textContent = 'Отправляем заявку...';

    try {
      const response = await fetch('/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(booking),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        let msg = 'Не удалось отправить заявку';
        if (typeof result.detail === 'string') {
          msg = result.detail;
        } else if (Array.isArray(result.detail) && result.detail.length > 0) {
          msg = result.detail.map((d) => d.msg || JSON.stringify(d)).join('; ');
        }
        throw new Error(msg);
      }
      if (formMessage) formMessage.textContent = result.message || 'Готово';
      bookingForm.reset();
      if (dateInput) {
        const today = new Date();
        const localDate2 = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
          .toISOString()
          .split('T')[0];
        dateInput.min = localDate2;
      }
    } catch (error) {
      if (formMessage) formMessage.textContent = 'Ошибка: ' + error.message;
    }
  });
}

// Public menu loader
async function loadPublicMenu() {
  const container = document.getElementById('menuContent');
  if (!container) return;

  try {
    const res = await fetch('/api/menu');
    const products = await res.json();
    if (!res.ok) {
      throw new Error(products.detail || 'Не удалось загрузить меню');
    }

    if (!Array.isArray(products) || products.length === 0) {
      container.innerHTML = '<p>Меню пока пустое. Добавьте товары в <a href="/admin">админ-панели</a>.</p>';
      return;
    }

    const grouped = {};
    for (const p of products) {
      const cat = p.category || 'Другое';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(p);
    }

    const filters = document.getElementById('menuFilters');
    if (filters) {
      const categories = Object.keys(grouped);
      const categoryFilter = document.getElementById('categoryFilter');
      if (categoryFilter) {
        categoryFilter.innerHTML = '<option value="Все">Все категории</option>' +
          categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('');
        categoryFilter.addEventListener('change', () => {
          renderPublicMenu(categoryFilter.value === 'Все'
            ? products
            : products.filter((item) => (item.category || 'Другое') === categoryFilter.value));
        });
      }
    }

    renderPublicMenu(products);

    function renderPublicMenu(items) {
      const filteredGrouped = {};
      for (const item of items) {
        const category = item.category || 'Другое';
        if (!filteredGrouped[category]) filteredGrouped[category] = [];
        filteredGrouped[category].push(item);
      }

      let html = '';
      for (const [category, items] of Object.entries(filteredGrouped)) {
      html += `<h2>${escapeHtml(category)}</h2><div class="cards">`;
      for (const item of items) {
        const img = item.image_url && item.image_url.trim()
          ? item.image_url
          : 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600';
        html += `
          <div class="card">
            <img src="${escapeHtml(img)}" alt="${escapeHtml(item.name)}" onerror="this.src='https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600'">
            <h3>${escapeHtml(item.name)}</h3>
            <p>${escapeHtml(item.description || '')}</p>
            <b>${Number(item.price).toFixed(0)} ₽</b>
          </div>
        `;
      }
      html += '</div>';
      }
      container.innerHTML = html || '<p>В этой категории пока нет товаров.</p>';
    }
  } catch (err) {
    container.innerHTML = `<p>Ошибка загрузки меню: ${escapeHtml(err.message)}</p>`;
  }
}

// Admin panel logic
async function loadAdminProducts() {
  const tbody = document.getElementById('productsTableBody');
  const msg = document.getElementById('adminMsg');
  if (!tbody) return;

  try {
    const res = await fetch('/api/menu');
    const products = await res.json();
    if (!res.ok) throw new Error(products.detail || 'Ошибка загрузки');

    if (!Array.isArray(products) || products.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">Товаров нет.</td></tr>';
      return;
    }

    tbody.innerHTML = products.map((p) => `
      <tr>
        <td>${p.id}</td>
        <td>${escapeHtml(p.name)}</td>
        <td>${escapeHtml(p.category)}</td>
        <td>${Number(p.price).toFixed(2)}</td>
        <td>${p.stock ?? 0}</td>
        <td>${escapeHtml(p.description || '')}</td>
        <td>
          <div class="row-actions">
            <button class="btn btn-small" type="button" onclick="editProduct(${p.id})">Редактировать</button>
            <button class="btn btn-small btn-danger" type="button" onclick="deleteProduct(${p.id})">Удалить</button>
          </div>
        </td>
      </tr>
    `).join('');
    if (msg) msg.textContent = '';
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7">Ошибка: ${escapeHtml(err.message)}</td></tr>`;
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
  const msg = document.getElementById('adminMsg');
  try {
    const res = await fetch('/api/menu/' + id);
    const product = await res.json();
    if (!res.ok) throw new Error(product.detail || 'Не найдено');
    fillAdminForm(product);
    if (msg) msg.textContent = '';
  } catch (err) {
    if (msg) msg.textContent = 'Ошибка: ' + err.message;
  }
}

async function deleteProduct(id) {
  if (!confirm('Удалить товар #' + id + '?')) return;
  const msg = document.getElementById('adminMsg');
  try {
    const res = await fetch('/api/menu/' + id, { method: 'DELETE' });
    const result = await res.json();
    if (!res.ok) throw new Error(result.detail || 'Ошибка удаления');
    if (msg) msg.textContent = result.message || 'Удалено';
    await loadAdminProducts();
  } catch (err) {
    if (msg) msg.textContent = 'Ошибка: ' + err.message;
  }
}

function resetAdminForm() {
  document.getElementById('menuAdminForm').reset();
  document.getElementById('productId').value = '';
  document.getElementById('stock').value = '0';
  document.getElementById('formTitle').textContent = 'Добавить товар';
  document.getElementById('submitBtn').textContent = 'Сохранить';
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

// ---------- Редактируемый контент страниц ----------

const CONTENT_PAGE_KEY = (() => {
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const file = path.split('/').pop();
  if (!file || file === 'index' || file === 'index.html') return 'home';
  const key = file.replace(/\.html$/, '');
  return ['menu', 'about', 'booking', 'contacts'].includes(key) ? key : null;
})();

function applySiteContent(data) {
  document.querySelectorAll('[data-content]').forEach((el) => {
    const key = el.dataset.content;
    if (data[key] !== undefined && data[key] !== null) el.textContent = data[key];
  });
  document.querySelectorAll('[data-content-html]').forEach((el) => {
    const key = el.dataset.contentHtml;
    if (data[key] !== undefined && data[key] !== null) el.innerHTML = data[key];
  });
  document.querySelectorAll('[data-content-href]').forEach((el) => {
    const key = el.dataset.contentHref;
    if (data[key]) el.setAttribute('href', data[key]);
  });
  document.querySelectorAll('[data-content-src]').forEach((el) => {
    const key = el.dataset.contentSrc;
    if (data[key]) el.setAttribute('src', data[key]);
  });
}

async function loadSiteContent() {
  if (!CONTENT_PAGE_KEY) return;
  try {
    const res = await fetch('/api/content/' + CONTENT_PAGE_KEY);
    if (!res.ok) return;
    applySiteContent(await res.json());
  } catch {
    /* статический предпросмотр без сервера — остаются тексты по умолчанию */
  }
}

const FIELD_LABELS = {
  hero_subtitle: 'Надзаголовок первого экрана',
  hero_title: 'Заголовок первого экрана (можно <br>)',
  hero_text: 'Текст под заголовком',
  hero_button: 'Текст кнопки',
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
  banner_title: 'Заголовок зелёного баннера',
  banner_button: 'Кнопка баннера',
  page_subtitle: 'Надзаголовок страницы',
  page_title: 'Заголовок страницы',
  page_desc: 'Описание страницы',
  about_image: 'Фото кофейни (URL)',
  about_title: 'Заголовок «Наша кофейня»',
  about_p1: 'Абзац 1',
  about_p2: 'Абзац 2',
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
  const msg = document.getElementById('contentMsg');
  if (!form || !select || !fields) return;

  const load = async (page) => {
    fields.innerHTML = '<p class="muted">Загрузка…</p>';
    try {
      const res = await fetch('/api/content/' + page);
      if (!res.ok) throw new Error('Не удалось загрузить страницу');
      const data = await res.json();
      fields.innerHTML = Object.entries(data).map(([key, value]) => {
        const id = 'cf_' + key;
        const label = escapeHtml(FIELD_LABELS[key] || prettifyContentKey(key));
        const val = value === null || value === undefined ? '' : String(value);
        const long = val.length > 60 || val.includes('\n');
        const control = long
          ? `<textarea id="${id}" data-key="${escapeHtml(key)}">${escapeHtml(val)}</textarea>`
          : `<input id="${id}" data-key="${escapeHtml(key)}" type="text" value="${escapeHtml(val)}">`;
        return `<div class="${long ? 'full' : ''}"><label for="${id}">${label}</label>${control}</div>`;
      }).join('');
      if (msg) msg.textContent = '';
    } catch (err) {
      fields.innerHTML = '';
      if (msg) msg.textContent = 'Ошибка: ' + err.message;
    }
  };

  select.addEventListener('change', () => load(select.value));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {};
    fields.querySelectorAll('[data-key]').forEach((el) => { payload[el.dataset.key] = el.value; });
    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    if (msg) msg.textContent = 'Сохранение…';
    try {
      const res = await fetch('/api/content/' + select.value, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.detail || 'Ошибка сохранения');
      if (msg) msg.textContent = result.message || 'Сохранено';
    } catch (err) {
      if (msg) msg.textContent = 'Ошибка: ' + err.message;
    } finally {
      submitBtn.disabled = false;
    }
  });

  const resetBtn = document.getElementById('contentReset');
  if (resetBtn) resetBtn.addEventListener('click', () => load(select.value));

  load(select.value || 'home');
}

document.addEventListener('DOMContentLoaded', () => {
  loadPublicMenu();
  loadSiteContent();
  initContentEditor();

  const adminForm = document.getElementById('menuAdminForm');
  const resetBtn = document.getElementById('resetBtn');
  if (resetBtn) resetBtn.addEventListener('click', resetAdminForm);

  if (adminForm) {
    adminForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const msg = document.getElementById('adminMsg');
        const id = document.getElementById('productId').value;

  const payload = {
    name: document.getElementById('name').value.trim(),
    category: document.getElementById('category').value.trim(),
    price: Number(document.getElementById('price').value),
    stock: Number(document.getElementById('stock').value || 0),
    image_url: document.getElementById('image_url').value.trim() || null,
    description: document.getElementById('description').value.trim() || null
  };

  const submitBtn = document.getElementById('submitBtn');
  submitBtn.disabled = true;
  msg.textContent = 'Сохранение...';

  try {
    const url = id ? `/api/menu/${id}` : '/api/menu';
    const method = id ? 'PUT' : 'POST';

    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok) {
      const errorText = Array.isArray(result.detail)
        ? result.detail.map(error => error.msg).join(', ')
        : result.detail || 'Ошибка сохранения';

      throw new Error(errorText);
    }

    msg.textContent = result.message || 'Товар успешно сохранён';

    resetAdminForm();
    await loadAdminProducts();

    msg.textContent = 'Товар успешно сохранён';
  } catch (error) {
    console.error('Ошибка сохранения:', error);
    msg.textContent = 'Ошибка: ' + error.message;
  } finally {
    submitBtn.disabled = false;
  }
});
  }
});
