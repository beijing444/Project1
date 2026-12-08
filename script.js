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

    let html = '';
    for (const [category, items] of Object.entries(grouped)) {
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
    container.innerHTML = html;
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

document.addEventListener('DOMContentLoaded', () => {
  loadPublicMenu();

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
        price: document.getElementById('price').value,
        stock: parseInt(document.getElementById('stock').value || '0', 10),
        image_url: document.getElementById('image_url').value.trim() || null,
        description: document.getElementById('description').value.trim() || null,
      };

      try {
        let res;
        if (id) {
          res = await fetch('/api/menu/' + id, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
        } else {
          res = await fetch('/api/menu', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
        }
        const result = await res.json();
        if (!res.ok) throw new Error(result.detail || 'Ошибка сохранения');
        if (msg) msg.textContent = result.message || 'Сохранено';
        resetAdminForm();
        await loadAdminProducts();
      } catch (err) {
        if (msg) msg.textContent = 'Ошибка: ' + err.message;
      }
    });

    loadAdminProducts();
  }
});