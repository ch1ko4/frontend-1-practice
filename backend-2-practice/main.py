"""API получения категорий услуг барбершопа."""

from fastapi import FastAPI, Path
from fastapi.responses import PlainTextResponse

import database
from models import Category


app = FastAPI(
    title="Категории услуг барбершопа",
    description="Учебное API списка категорий и поиска категории по ID.",
)


@app.get(
    "/categories",
    response_model=list[Category],
    summary="Получить все категории",
    description="Возвращает JSON-массив категорий с количеством услуг.",
)
def get_categories() -> list[Category]:
    return database.categories


@app.get(
    "/categories/{category_id}",
    response_model=Category,
    summary="Получить категорию по идентификатору",
    description="Возвращает категорию либо текстовую ошибку 404.",
    responses={
        404: {
            "description": "Категория не найдена",
            "content": {
                "text/plain": {
                    "schema": {"type": "string"},
                    "example": "Category not found",
                },
            },
        },
    },
)
def get_category(
    category_id: int = Path(description="Целочисленный ID категории"),
) -> Category | PlainTextResponse:
    for category in database.categories:
        if category.id == category_id:
            return category

    # Ошибка по условию — обычный текст, без JSON-обёртки detail.
    return PlainTextResponse("Category not found", status_code=404)
