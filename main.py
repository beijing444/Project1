from fastapi import FastAPI, HTTPException
import uvicorn
from fastapi.responses import FileResponse
app = FastAPI()

#ручка для открытия главной строки
@app.get("/", tags=["start list"])
def index():
    return FileResponse("index.html")

#дальше идут ручки для открытия всех других ссылок
@app.get("/menu", tags=["get"])
def menu():
    return FileResponse("menu.html") #функция для получение файла хтмл встроенна в фастапи
@app.get("/contacts",tags=["get"])
def contacts():
    return FileResponse("contacts.html")
@app.get("/about",tags=["get"])
def about():
    return FileResponse("about.html")
@app.get("/booking") # позже надо будет поменять эту ручку на метод post + добавь валидацию
def booking():
    return FileResponse("booking.html")

#конструкция для запуска напрямую можно и через цмд запускать
if __name__ == ("__main__"):
    uvicorn.run("main:app", port= 8081, reload=True)