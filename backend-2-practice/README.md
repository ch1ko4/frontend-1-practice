# Backend. API-эндпоинты категорий услуг

Учебное API системы записи в барбершоп. Заготовки преподавателя и готового API в репозитории не было: минимальное приложение создано на основании текста задания. Предыдущее консольное задание `backend-1-practice` сохранено отдельно без изменений.

Технологии: Python 3.10+, FastAPI, Uvicorn, Pydantic; тесты — стандартный `unittest` и FastAPI TestClient с HTTPX. В `requirements.txt` зафиксированы проверенные версии, включая совместимый асинхронный движок AnyIO для TestClient.

## Структура

- `main.py` — приложение и два GET-эндпоинта;
- `models.py` — модель категории `Category`;
- `database.py` — единый список четырёх категорий в памяти;
- `test_main.py` — проверки ответов, ошибок и документации;
- `requirements.txt` — зависимости приложения и тестов;
- `.gitignore` — исключение окружения, секретов и временных файлов.

## Данные и эндпоинты

Категория содержит ровно три поля: целочисленный `id`, строковый `name`, целочисленный неотрицательный `servicesCount`. В Python поле называется `services_count`, при сериализации — строго `servicesCount`.

Связей услуг с категориями в исходном проекте нет. Используются категории и готовые количества из примера преподавателя, без искусственного набора услуг. Оба эндпоинта читают один список из `database.py`. Данные существуют только в памяти.

`GET /categories` → HTTP 200 и JSON-массив:

```json
[
  {"id": 1, "name": "Стрижки и укладки", "servicesCount": 5},
  {"id": 2, "name": "Маникюр и педикюр", "servicesCount": 5},
  {"id": 3, "name": "Брови и ресницы", "servicesCount": 4},
  {"id": 4, "name": "Спа-процедуры", "servicesCount": 4}
]
```

При пустом списке — HTTP 200 и `[]`.

`GET /categories/1` → HTTP 200 и JSON-объект:

```json
{"id": 1, "name": "Стрижки и укладки", "servicesCount": 5}
```

`GET /categories/999` → HTTP 404, `Content-Type: text/plain; charset=utf-8`, тело без кавычек и JSON-обёртки:

```text
Category not found
```

Несуществующие целочисленные ID, включая `0` и `-1`, дают тот же 404. Строковый ID (`/categories/abc`) даёт стандартный HTTP 422 FastAPI с JSON-описанием ошибки в `detail`.

## Установка в Windows

Из корня репозитория:

```powershell
cd backend-2-practice
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Если `py` недоступен, используйте `python`. Активировать окружение и менять политику PowerShell не требуется.

## Запуск

В папке задания:

```powershell
.venv\Scripts\python.exe -m uvicorn main:app --reload
```

Если нужное окружение уже активировано: `python -m uvicorn main:app --reload`.

Адреса:

- http://127.0.0.1:8000/categories
- http://127.0.0.1:8000/categories/1
- http://127.0.0.1:8000/categories/999
- http://127.0.0.1:8000/docs — Swagger UI со схемами ответов и описанием 404;
- http://127.0.0.1:8000/openapi.json — схема API.

Для остановки сервера нажмите Ctrl+C. Внешний сервер и база данных не нужны.

## Тесты

В папке задания:

```powershell
.venv\Scripts\python.exe -m unittest -v
```

Либо `python -m unittest -v` в активированном окружении. TestClient проверяет список, поля и типы, уникальность ID, отдельные категории, согласованность ответов, текстовый 404, некорректные ID, пустые данные и OpenAPI. Временная подмена списка автоматически отменяется после теста.
