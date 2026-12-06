from pathlib import Path
from fastapi import FastAPI, HTTPException
import uvicorn
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from datetime import date, time
import re

app = FastAPI()

BASE_DIR = Path(__file__).resolve().parent
app.mount("/css",StaticFiles(directory= BASE_DIR/"css"), name="css")

class CreateMenu(BaseModel): # класс создан чтобы была возможность работать с ручкой пост
    name:str
    description:str
    price:int
    category:str

class CreateBooking(BaseModel):
    name: str
    phone: str
    booking_date: date
    booking_time: time
    quantity: int
    description: str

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

    return {"message": (f"спасибо что выбрали нас, {booking.name}", f"ваша бронь на {booking.booking_date} в {booking.booking_time}")}


@app.post("/menu", tags=["post"])# ручка которая позваляет обновлять меню добавляя новые данные
def add_menu(menu: CreateMenu):
    return {"message": "Меню обновлено", "item": menu}


#конструкция для запуска напрямую можно и через цмд запускать
if __name__ == ("__main__"):
    uvicorn.run("main:app", port= 8088, reload=True)