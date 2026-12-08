from pathlib import Path
from fastapi import FastAPI, HTTPException
import uvicorn
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import psycopg2
import re
from decimal import Decimal
from typing import Optional
from datetime import date, time, datetime
from pydantic import BaseModel, field_validator, model_validator

app = FastAPI()

conn = psycopg2.connect(dbname="Cofee_base", user="postgres", password="1234", host="localhost", port="5432")
print("Подключено")

BASE_DIR = Path(__file__).resolve().parent
app.mount("/css", StaticFiles(directory=BASE_DIR / "css"), name="css")
app.mount("/js", StaticFiles(directory=BASE_DIR), name="js")



class CreateMenu(BaseModel):  # класс создан чтобы была возможность работать с ручкой пост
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
    def parse_booking_time(cls, value):
        if value is None:
            raise ValueError("Укажите время")
        if isinstance(value, str):
            v = value.strip()
            try:
                # Accept "HH:MM" by normalizing to "HH:MM:00"
                if re.fullmatch(r"^\d{2}:\d{2}$", v):
                    v = v + ":00"
                t = time.fromisoformat(v.replace("Z", "+00:00"))
            except ValueError:
                raise ValueError("Некорректный формат времени. Используйте HH:MM")
            return t.replace(tzinfo=None, microsecond=0) if hasattr(t, "replace") else t
        if isinstance(value, time):
            return value.replace(microsecond=0)
        raise ValueError("Некорректный формат времени")

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str):
        v2 = (v or "").strip()
        if len(v2) < 2:
            raise ValueError("Имя должно содержать минимум 2 символа")
        if len(v2) > 100:
            raise ValueError("Имя слишком длинное (макс. 100 символов)")
        return v2

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str):
        v2 = (v or "").strip()
        if len(v2) > 200:
            raise ValueError("Максимальная длина комментария 200 символов")
        return v2

    @field_validator("quantity")
    @classmethod
    def validate_quantity(cls, v: int):
        try:
            iv = int(v)
        except Exception:
            raise ValueError("Количество гостей должно быть числом")
        if iv < 1:
            raise ValueError("Количество гостей должно быть не меньше 1")
        if iv > 20:
            raise ValueError("Количество гостей не может быть больше 20")
        return iv

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str):
        v2 = (v or "").strip().replace(" ", "").replace("-", "")
        if not re.fullmatch(r"^\+7\d{10}$", v2):
            raise ValueError("Номер должен быть в формате +79991234567")
        return v2

@app.get("/script.js")
def get_script():
    return FileResponse(BASE_DIR / "script.js", media_type="application/javascript")
#ручка для открытия главной строки
@app.get("/", tags=["start list"])
def index():
    return FileResponse(BASE_DIR/"index.html")

#дальше идут ручки для открытия всех других ссылок
@app.get("/menu", tags=["get"])
def menu():
    return FileResponse(BASE_DIR/"menu.html") #функция для получение файла хтмл встроенна в фастапи
@app.get("/contacts",tags=["get"])
def contacts():
    return FileResponse(BASE_DIR/"contacts.html")
@app.get("/about",tags=["get"])
def about():
    return FileResponse(BASE_DIR/"about.html")
@app.get("/booking", tags=["get"])
def booking():
    return FileResponse(BASE_DIR/"booking.html")


@app.post("/booking", tags=["post"])
def add_booking(booking: CreateBooking):
    today = date.today()
    if booking.booking_date < today:
        raise HTTPException(status_code=400, detail="Вы не можете выбрать прошлую дату")

    if booking.booking_date == today:
        now_time = datetime.now().time().replace(second=0, microsecond=0)
        if booking.booking_time < now_time:
            raise HTTPException(status_code=400, detail="Вы не можете выбрать прошлое время")

    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            INSERT INTO bookings
            (name, phone, booking_date, booking_time, quantity, description)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                booking.name,
                booking.phone,
                booking.booking_date,
                booking.booking_time,
                booking.quantity,
                booking.description,
            ),
        )

        booking_id = cursor.fetchone()[0]
        conn.commit()

        return {
            "message": "Бронирование успешно создано",
            "booking_id": booking_id,
        }

    except Exception as error:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Ошибка базы данных: {error}")

    finally:
        cursor.close()


@app.get("/api/menu", tags=["menu"])
def get_menu():
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            SELECT id, name, description, price, image_url, category, stock
            FROM products
            ORDER BY category, id
            """
        )
        rows = cursor.fetchall()
        products = []
        for row in rows:
            products.append(
                {
                    "id": row[0],
                    "name": row[1],
                    "description": row[2],
                    "price": float(row[3]),
                    "image_url": row[4],
                    "category": row[5],
                    "stock": row[6],
                }
            )
        return products
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Ошибка базы данных: {error}")
    finally:
        cursor.close()


@app.get("/api/menu/{product_id}", tags=["menu"])
def get_menu_item(product_id: int):
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            SELECT id, name, description, price, image_url, category, stock
            FROM products
            WHERE id = %s
            """,
            (product_id,),
        )
        row = cursor.fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Товар не найден")
        return {
            "id": row[0],
            "name": row[1],
            "description": row[2],
            "price": float(row[3]),
            "image_url": row[4],
            "category": row[5],
            "stock": row[6],
        }
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Ошибка базы данных: {error}")
    finally:
        cursor.close()


@app.post("/api/menu", tags=["menu"])
def add_menu(menu: CreateMenu):
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            INSERT INTO products (name, description, price, image_url, category, stock)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id, name, description, price, image_url, category, stock
            """,
            (
                menu.name,
                menu.description,
                menu.price,
                menu.image_url,
                menu.category,
                menu.stock,
            ),
        )

        product = cursor.fetchone()
        conn.commit()

        return {
            "message": "Товар успешно добавлен",
            "product": {
                "id": product[0],
                "name": product[1],
                "description": product[2],
                "price": float(product[3]),
                "image_url": product[4],
                "category": product[5],
                "stock": product[6],
            },
        }

    except Exception as error:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Ошибка базы данных: {error}")

    finally:
        cursor.close()


@app.put("/api/menu/{product_id}", tags=["menu"])
def update_menu(product_id: int, menu: CreateMenu):
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            UPDATE products
            SET name=%s, description=%s, price=%s, image_url=%s, category=%s, stock=%s
            WHERE id=%s
            RETURNING id, name, description, price, image_url, category, stock
            """,
            (
                menu.name,
                menu.description,
                menu.price,
                menu.image_url,
                menu.category,
                menu.stock,
                product_id,
            ),
        )
        product = cursor.fetchone()
        if product is None:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Товар не найден")
        conn.commit()
        return {
            "message": "Товар обновлён",
            "product": {
                "id": product[0],
                "name": product[1],
                "description": product[2],
                "price": float(product[3]),
                "image_url": product[4],
                "category": product[5],
                "stock": product[6],
            },
        }
    except HTTPException:
        conn.rollback()
        raise
    except Exception as error:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Ошибка базы данных: {error}")
    finally:
        cursor.close()


@app.delete("/api/menu/{product_id}", tags=["menu"])
def delete_menu(product_id: int):
    cursor = conn.cursor()
    try:
        cursor.execute("DELETE FROM products WHERE id=%s RETURNING id", (product_id,))
        deleted = cursor.fetchone()
        if deleted is None:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Товар не найден")
        conn.commit()
        return {"message": "Товар удалён"}
    except HTTPException:
        conn.rollback()
        raise
    except Exception as error:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Ошибка базы данных: {error}")
    finally:
        cursor.close()


@app.get("/admin", tags=["admin"])
def admin_page():
    return FileResponse(BASE_DIR / "admin.html")


#конструкция для запуска напрямую можно и через цмд запускать
if __name__ == "__main__":
    uvicorn.run("main:app", port=8088, reload=True)