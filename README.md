# Сайт кофейни «Зёрнышко»

Учебный проект: адаптивный сайт кофейни из пяти страниц с меню, фильтрацией,
формой бронирования и контактной информацией.

## 1. Как скачать репозиторий и запустить
- Клонирование репозитория
```git clone https://github.com/beijing444/zernyshko.git```
- Переход в директорию zernyshko
```cd zernyshko```
- Установка зависимостей
```pip install -r requirements.txt```

Как запустить приложение
- вы можете использовать конструкцию ``` if __name__ == ("__main__") uvicorn.run(main:app, reload=True)``` и запускать через run
- либо запускать через cmd в python ``` fastapi dev main.py```
Два этих способа рабочие 

## 2. Структура проекта
```
zernyshko/
├── index.html            # главная
├── menu.html             # меню и фильтры
├── about.html            # история, интерьер, ценности, команда
├── booking.html          # бронирование столика
├── contacts.html         # контакты и карта
├── admin.html            # админ-панель (дополнительно)
├── css/
│   └── style.css         # единая таблица стилей
├── js/
│   └── script.js         # единый клиентский скрипт
├── images/
│   ├── logo.svg          # логотип
│   ├── hero.svg          # иллюстрация первого экрана
│   ├── banner.svg        # фон CTA-баннера
│   └── photo-placeholder.svg  # заглушка, если внешнее фото не загрузилось
├── data/
│   ├── products.json     # меню
│   ├── content.json      # редактируемые тексты страниц
│   └── bookings.json     # создаётся API при бронировании через backend
├── docs/
│   ├── maket.pdf         # макет / wireframes пяти страниц
│   ├── test-report.docx  # отчёт о тестировании
│   ├── presentation.pdf  # презентация, 10 слайдов
│   └── presentation.pptx # редактируемый исходник презентации
├── main.py               # FastAPI: страницы, меню, контент, бронирования
├── requirements.txt
└── README.md
```
