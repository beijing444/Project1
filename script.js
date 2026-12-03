const bookingForm = document.getElementById('bookingForm');

if (bookingForm) {
  const dateInput = document.getElementById('bookingDate');
  const formMessage = document.getElementById('formMessage');

  const today = new Date();
  const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
    .toISOString().split('T')[0];
  dateInput.min = localDate;

  bookingForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!bookingForm.checkValidity()) {
      bookingForm.reportValidity();
      return;
    }

    const formData = new FormData(bookingForm);
    const booking = Object.fromEntries(formData.entries());
    formMessage.textContent = 'Отправляем заявку...';

    try {
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(booking)
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || 'Не удалось отправить заявку');
      }
      formMessage.textContent = result.message;
      bookingForm.reset();
      dateInput.min = localDate;
    } catch (error) {
      formMessage.textContent = 'Ошибка: ' + error.message;
    }
  });
}
