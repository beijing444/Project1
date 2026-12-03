from pathlib import Path
from fastapi import FastAPI, HTTPException
import uvicorn
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

app = FastAPI()

BASE_DIR = Path(__file__).resolve().parent
app.mount("/css",StaticFiles(directory= BASE_DIR/"css"), name="css")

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
@app.get("/booking") # позже надо будет поменять эту ручку на метод post + добавь валидацию
def booking():
    return FileResponse(BASE_DIR/"booking.html")

#конструкция для запуска напрямую можно и через цмд запускать
if __name__ == ("__main__"):
    uvicorn.run("main:app", port= 8081, reload=True)