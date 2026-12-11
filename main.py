from pathlib import Path
from datetime import date, time, datetime
from decimal import Decimal
from threading import Lock
from typing import Optional, Dict, Any
import json, re
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, field_validator

app = FastAPI()
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
PRODUCTS_FILE = DATA_DIR / "products.json"
BOOKINGS_FILE = DATA_DIR / "bookings.json"
CONTENT_FILE = DATA_DIR / "content.json"
JSON_LOCK = Lock()
DATA_DIR.mkdir(exist_ok=True)

def read_json(path):
    if not path.exists(): path.write_text("[]", encoding="utf-8")
    try: return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e: raise HTTPException(500, f"Ошибка JSON-файла {path.name}: {e}")

def write_json(path, data):
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)

def next_id(items): return max((int(x.get("id", 0)) for x in items), default=0) + 1

def read_content():
    if not CONTENT_FILE.exists(): return {}
    try: return json.loads(CONTENT_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e: raise HTTPException(500, f"Ошибка JSON-файла {CONTENT_FILE.name}: {e}")

def write_content(data):
    tmp = CONTENT_FILE.with_suffix(CONTENT_FILE.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(CONTENT_FILE)

class CreateMenu(BaseModel):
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
    description: str

    @field_validator("booking_time", mode="before")
    @classmethod
    def parse_time(cls, value):
        if value is None: raise ValueError("Укажите время")
        if isinstance(value, str):
            value = value.strip()
            if re.fullmatch(r"^\d{2}:\d{2}$", value): value += ":00"
            try: value = time.fromisoformat(value.replace("Z", "+00:00"))
            except ValueError: raise ValueError("Некорректный формат времени. Используйте HH:MM")
        return value.replace(tzinfo=None, microsecond=0)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        value = (value or "").strip()
        if len(value) < 2: raise ValueError("Имя должно содержать минимум 2 символа")
        if len(value) > 100: raise ValueError("Имя слишком длинное (макс. 100 символов)")
        return value

    @field_validator("description")
    @classmethod
    def validate_description(cls, value):
        value = (value or "").strip()
        if len(value) > 200: raise ValueError("Максимальная длина комментария 200 символов")
        return value

    @field_validator("quantity")
    @classmethod
    def validate_quantity(cls, value):
        if int(value) < 1 or int(value) > 20: raise ValueError("Количество гостей должно быть от 1 до 20")
        return int(value)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value):
        value = (value or "").strip().replace(" ", "").replace("-", "")
        if not re.fullmatch(r"^\+7\d{10}$", value): raise ValueError("Номер должен быть в формате +79991234567")
        return value

app.mount("/css", StaticFiles(directory=BASE_DIR / "css"), name="css")

@app.get("/script.js")
def script(): return FileResponse(BASE_DIR / "script.js", media_type="application/javascript")
@app.get("/")
def index(): return FileResponse(BASE_DIR / "index.html")
@app.get("/menu")
def menu(): return FileResponse(BASE_DIR / "menu.html")
@app.get("/contacts")
def contacts(): return FileResponse(BASE_DIR / "contacts.html")
@app.get("/about")
def about(): return FileResponse(BASE_DIR / "about.html")
@app.get("/booking")
def booking(): return FileResponse(BASE_DIR / "booking.html")
@app.get("/admin")
def admin_page(): return FileResponse(BASE_DIR / "admin.html")

@app.post("/booking")
def add_booking(booking: CreateBooking):
    today = date.today()
    if booking.booking_date < today or (booking.booking_date == today and booking.booking_time < datetime.now().time().replace(second=0, microsecond=0)):
        raise HTTPException(400, "Вы не можете выбрать прошлую дату или время")
    with JSON_LOCK:
        data = read_json(BOOKINGS_FILE)
        booking_id = next_id(data)
        data.append({"id": booking_id, "name": booking.name, "phone": booking.phone, "booking_date": booking.booking_date.isoformat(), "booking_time": booking.booking_time.isoformat(), "quantity": booking.quantity, "description": booking.description})
        write_json(BOOKINGS_FILE, data)
    return {"message": "Бронирование успешно создано", "booking_id": booking_id}

def product(data, product_id):
    return {"id": product_id, "name": data.name, "description": data.description, "price": float(data.price), "image_url": data.image_url, "category": data.category, "stock": data.stock}

@app.get("/api/menu")
def get_menu():
    with JSON_LOCK: data = read_json(PRODUCTS_FILE)
    return sorted(data, key=lambda x: (x.get("category", ""), x.get("id", 0)))

@app.get("/api/menu/{product_id}")
def get_menu_item(product_id: int):
    with JSON_LOCK: item = next((x for x in read_json(PRODUCTS_FILE) if x.get("id") == product_id), None)
    if item is None: raise HTTPException(404, "Товар не найден")
    return item

@app.post("/api/menu")
def add_menu(menu: CreateMenu):
    with JSON_LOCK:
        data = read_json(PRODUCTS_FILE); item = product(menu, next_id(data)); data.append(item); write_json(PRODUCTS_FILE, data)
    return {"message": "Товар успешно добавлен", "product": item}

@app.put("/api/menu/{product_id}")
def update_menu(product_id: int, menu: CreateMenu):
    with JSON_LOCK:
        data = read_json(PRODUCTS_FILE); index = next((i for i, x in enumerate(data) if x.get("id") == product_id), None)
        if index is None: raise HTTPException(404, "Товар не найден")
        item = product(menu, product_id); data[index] = item; write_json(PRODUCTS_FILE, data)
    return {"message": "Товар обновлён", "product": item}

@app.delete("/api/menu/{product_id}")
def delete_menu(product_id: int):
    with JSON_LOCK:
        data = read_json(PRODUCTS_FILE); new_data = [x for x in data if x.get("id") != product_id]
        if len(new_data) == len(data): raise HTTPException(404, "Товар не найден")
        write_json(PRODUCTS_FILE, new_data)
    return {"message": "Товар удалён"}

@app.get("/api/content")
def get_content():
    with JSON_LOCK: return read_content()

@app.get("/api/content/{page}")
def get_page_content(page: str):
    with JSON_LOCK: data = read_content()
    if page not in data: raise HTTPException(404, "Страница не найдена")
    return data[page]

@app.put("/api/content/{page}")
def update_page_content(page: str, payload: Dict[str, Any]):
    with JSON_LOCK:
        data = read_content()
        if page not in data: raise HTTPException(404, "Страница не найдена")
        if not isinstance(payload, dict): raise HTTPException(400, "Некорректный формат")
        current = data[page] if isinstance(data[page], dict) else {}
        for k, v in payload.items():
            if not isinstance(k, str) or k not in current: continue
            if v is None: current[k] = ""
            elif isinstance(v, (str, int, float, bool)): current[k] = str(v) if not isinstance(v, str) else v
            else: raise HTTPException(400, f"Некорректное значение для {k}")
        data[page] = current
        write_content(data)
    return {"message": "Контент страницы обновлён", "page": page, "content": data[page]}

if __name__ == "__main__": uvicorn.run("main:app", port=8088, reload=True)
