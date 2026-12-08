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
from pydantic import BaseModel, field_validator

app = FastAPI()

conn = psycopg2.connect(dbname="Cofee_base", user="postgres", password="1234", host="localhost", port="5432")
print("Подключено")

BASE_DIR = Path(__file__).resolve().parent
app.mount("/css",StaticFiles(directory= BASE_DIR/"css"), name="css")



class CreateMenu(BaseModel): # класс создан чтобы была возможность работать с ручкой пост
    name:str
    description:Optional[str]
    price:Decimal
    image_url:Optional[str]
    category: str
    stock:int = 0


class CreateBooking(BaseModel):
    name:str
    phone:str
    booking_date: date
    booking_time: time
    quantity: int
    description:str

    @field_validator("booking_time", mode="before")
    @classmethod
    def parse_booking_time(cls, value):
        if isinstance(value, str):
            return time.fromisoformat(
                value.replace("Z", "+00:00")
            ).replace(tzinfo=None, microsecond=0)
        return value.replace(microsecond=0)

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


@app.post("/booking", tags=["post"]) # пост ручка для заявок + валидация
def add_booking(booking: CreateBooking):
    if booking.booking_date < date.today():
        raise HTTPException(status_code=400, detail="Вы не можете выбрать прошлую дату")

    if len(booking.name) == 0:
        raise HTTPException(status_code=400, detail="Имя не может быть пустым")

    if len(booking.description) > 200:
        raise HTTPException(status_code=400, detail="Максимальная длина комментария 200 символов")

    if booking.booking_time < time():
        raise HTTPException(status_code=400, detail="Вы не можете выбрать прошлое время")

    pattern = r"^\+7\d{10}$"

    if not re.fullmatch(pattern, booking.phone):
        raise HTTPException(status_code=400, detail="Номер должен быть в формате +79991234567")

    cursor = conn.cursor()

    try:
        cursor.execute("""
               INSERT INTO bookings
               (name, phone, booking_date, booking_time, quantity, description)
               VALUES (%s, %s, %s, %s, %s, %s)
               RETURNING id
           """, (
            booking.name,
            booking.phone,
            booking.booking_date,
            booking.booking_time,
            booking.quantity,
            booking.description
        ))

        booking_id = cursor.fetchone()[0]
        conn.commit()

        return {
            "message": "Бронирование успешно создано",
            "booking_id": booking_id
        }

    except Exception as error:
        conn.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Ошибка базы данных: {error}"
        )

    finally:
        cursor.close()


@app.post("/api/menu", tags=["post"])
def add_menu(menu: CreateMenu):
    cursor = conn.cursor()

    try:
        cursor.execute("""
            INSERT INTO products (name, description, price, image_url,category,stock)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id, name, description, price, image_url, category, stock
        """, (
            menu.name,
            menu.description,
            menu.price,
            menu.image_url,
            menu.category,
            menu.stock
        ))

        product = cursor.fetchone()
        conn.commit()

        return {
            "message": "Товар успешно добавлен",
            "product": {
                "id": product[0],
                "name": product[1],
                "description": product[2],
                "price": product[3],
                "image_url": product[4],
                "category": product[5],
                "stock": product[6]
            }
        }

    except Exception as error:
        conn.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Ошибка базы данных: {error}"
        )

    finally:
        cursor.close()


#конструкция для запуска напрямую можно и через цмд запускать
if __name__ == ("__main__"):
    uvicorn.run("main:app", port= 8088, reload=True)