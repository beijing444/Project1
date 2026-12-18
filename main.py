from pathlib import Path
from datetime import date, time, datetime, timedelta
from decimal import Decimal
from threading import Lock
from typing import Optional, Dict, Any
import json
import re

import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, field_validator


app = FastAPI(title="Кофейня Зёрнышко")

BASE_DIR = Path(__file__).resolve().parent # находит папки с файлом(у нас это css,js,images)
DATA_DIR = BASE_DIR / "data"  # путь для папки с json файлами
# сами пути для json
PRODUCTS_FILE = DATA_DIR / "products.json"
BOOKINGS_FILE = DATA_DIR / "bookings.json"
CONTENT_FILE = DATA_DIR / "content.json"
JSON_LOCK = Lock() # нужно чисто чтобы одновременные запросы не сломали сам файл

class CreateMenu(BaseModel): # класс создан чтобы была возможность работать с ручкой пост
    name: str
    description: Optional[str] = None
    price: Decimal
    image_url: Optional[str] = None
    category: str
    stock: int = 0

class CreateBooking(BaseModel):
    name: str
    phone: str
    booking_date: date
    booking_time: time
    quantity: int
    description: str = ""

def read_json(path): # читает файл и преобразует текст и питон объект
    if not path.exists():
        path.write_text("[]", encoding="utf-8")
    if not path.read_text(encoding="utf-8").strip():
        path.write_text("[]", encoding="utf-8")
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise HTTPException(500, f"Ошибка JSON-файла {path.name}: {exc}")

def write_json(path, data): # чисто для записи данных в json
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2),
        encoding="utf-8"
    )

def next_id(items): # для айди, ищет свободное айди
    return max((int(item.get("id", 0)) for item in items), default=0) + 1

def read_content(): # для админ панели тоже самое что и первая json функция
    if not CONTENT_FILE.exists():
        return {}
    try:
        return json.loads(CONTENT_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise HTTPException(500, f"Ошибка JSON-файла {CONTENT_FILE.name}: {exc}")

def write_content(data): # та же самая записть только для админ панели
    tmp = CONTENT_FILE.with_suffix(CONTENT_FILE.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(CONTENT_FILE)

    @field_validator("booking_time", mode="before") # валидация для букинг-времени
    @classmethod
    def parse_time(cls, value):
        if value is None:
            raise ValueError("Укажите время")
        if isinstance(value, str):
            value = value.strip()
            if re.fullmatch(r"^\d{2}:\d{2}$", value):
                value += ":00"
            try:
                value = time.fromisoformat(value.replace("Z", "+00:00"))
            except ValueError:
                raise ValueError("Некорректный формат времени. Используйте HH:MM")
        value = value.replace(tzinfo=None, microsecond=0)
        if value < time(9, 0) or value > time(21, 0):
            raise ValueError("Время бронирования — с 09:00 до 21:00")
        return value

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        value = (value or "").strip()
        if not re.fullmatch(r"[А-Яа-яЁёA-Za-z][А-Яа-яЁёA-Za-z\s-]{1,39}", value):
            raise ValueError("Имя должно содержать 2–40 букв, пробел или дефис")
        return value

    @field_validator("description")
    @classmethod
    def validate_description(cls, value):
        value = (value or "").strip()
        if len(value) > 200:
            raise ValueError("Максимальная длина комментария 200 символов")
        return value

    @field_validator("quantity")
    @classmethod
    def validate_quantity(cls, value):
        if int(value) < 1 or int(value) > 8:
            raise ValueError("Количество гостей должно быть от 1 до 8")
        return int(value)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value):
        digits = re.sub(r"\D", "", value or "")
        if len(digits) == 11 and digits.startswith("8"):
            digits = "7" + digits[1:]
        elif len(digits) == 10:
            digits = "7" + digits
        if not re.fullmatch(r"7\d{10}", digits):
            raise ValueError("Номер должен быть в формате +7 (999) 123-45-67")
        return "+" + digits

# вот как раз тут используется переменая для нахождения папок
app.mount("/css", StaticFiles(directory=BASE_DIR / "css"), name="css")
app.mount("/js", StaticFiles(directory=BASE_DIR / "js"), name="js")
app.mount("/images", StaticFiles(directory=BASE_DIR / "images"), name="images")

def page(file_name: str):
    return FileResponse(BASE_DIR / file_name, media_type="text/html")


# открывает главную страницу
@app.get("/")
def index():
    return page("index.html")

@app.get("/index.html") # добавил чтобы с других страниц можно было перейти на главную
def index_html():
    return page("index.html")
# все остальные ручки для открытие страниц
@app.get("/menu.html")
def menu():
    return page("menu.html")
@app.get("/about.html")
def about():
    return page("about.html")
@app.get("/booking.html")
def booking():
    return page("booking.html")
@app.get("/contacts.html")
def contacts():
    return page("contacts.html")
@app.get("/admin.html")
def admin_page():
    return page("admin.html")


@app.post("/booking") # ручка пост для брони + json
def add_booking(booking: CreateBooking):
    today = date.today()
    if booking.booking_date < today:
        raise HTTPException(400, "Вы не можете выбрать прошлую дату")
    if booking.booking_date > today + timedelta(days=30):
        raise HTTPException(400, "Дата должна быть не позже чем через 30 дней")
    if booking.booking_date == today and booking.booking_time < datetime.now().time().replace(second=0, microsecond=0):
        raise HTTPException(400, "Вы не можете выбрать прошедшее время")
    with JSON_LOCK:
        data = read_json(BOOKINGS_FILE)
        booking_id = next_id(data)
        data.append({
            "id": booking_id,
            "name": booking.name,
            "phone": booking.phone,
            "booking_date": booking.booking_date.isoformat(),
            "booking_time": booking.booking_time.isoformat(),
            "quantity": booking.quantity,
            "description": booking.description,
        })
        write_json(BOOKINGS_FILE, data)
    return {"message": "Бронирование успешно создано", "booking_id": booking_id}

def product(data, product_id):
    return {
        "id": product_id,
        "name": data.name,
        "description": data.description,
        "price": float(data.price),
        "image_url": data.image_url,
        "category": data.category,
        "stock": data.stock,
    }

@app.get("/api/menu")
def get_menu():
    with JSON_LOCK:
        data = read_json(PRODUCTS_FILE)
    order = {"Кофе": 0, "Чай": 1, "Десерты": 2, "Завтраки": 3}
    return sorted(data, key=lambda item: (order.get(item.get("category", ""), 99), item.get("id", 0)))

@app.get("/api/menu/{product_id}")
def get_menu_item(product_id: int):
    with JSON_LOCK:
        item = next((row for row in read_json(PRODUCTS_FILE) if row.get("id") == product_id), None)
    if item is None:
        raise HTTPException(404, "Товар не найден")
    return item

@app.post("/api/menu")
def add_menu(menu_item: CreateMenu):
    with JSON_LOCK:
        data = read_json(PRODUCTS_FILE)
        item = product(menu_item, next_id(data))
        data.append(item)
        write_json(PRODUCTS_FILE, data)
    return {"message": "Товар успешно добавлен", "product": item}

@app.delete("/api/menu/{product_id}")
def delete_menu(product_id: int):
    with JSON_LOCK:
        data = read_json(PRODUCTS_FILE)
        new_data = [row for row in data if row.get("id") != product_id]
        if len(new_data) == len(data):
            raise HTTPException(404, "Товар не найден")
        write_json(PRODUCTS_FILE, new_data)
    return {"message": "Товар удалён"}

@app.get("/api/content")
def get_content():
    with JSON_LOCK:
        return read_content()

@app.get("/api/content/{page_name}")
def get_page_content(page_name: str):
    with JSON_LOCK:
        data = read_content()
    if page_name not in data:
        raise HTTPException(404, "Страница не найдена")
    return data[page_name]

@app.put("/api/content/{page_name}") # сделано с помощью гпт
def update_page_content(page_name: str, payload: Dict[str, Any]):
    with JSON_LOCK:
        data = read_content()
        if page_name not in data:
            raise HTTPException(404, "Страница не найдена")
        if not isinstance(payload, dict):
            raise HTTPException(400, "Некорректный формат")
        current = data[page_name] if isinstance(data[page_name], dict) else {}
        for key, value in payload.items():
            if not isinstance(key, str) or key not in current:
                continue
            if value is None:
                current[key] = ""
            elif isinstance(value, (str, int, float, bool)):
                current[key] = value if isinstance(value, str) else str(value)
            else:
                raise HTTPException(400, f"Некорректное значение для {key}")
        data[page_name] = current
        write_content(data)
    return {"message": "Контент страницы обновлён", "page": page_name, "content": data[page_name]}


#конструкция для запуска напрямую можно и через цмд запускать
if __name__ == ("__main__"):
    uvicorn.run("main:app", host="127.0.0.1", port=8082, reload=False)
