"""API категорий и мастеров барбершопа."""

from contextlib import asynccontextmanager
from collections.abc import AsyncIterator

from fastapi import Depends, FastAPI, Path, Query
from fastapi.responses import PlainTextResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

import database
from database import get_db
from models import Master
from schemas import Category, MasterResponse
from seed import initialize_database


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    initialize_database()
    try:
        yield
    finally:
        database.engine.dispose()


app = FastAPI(
    title="Категории и мастера барбершопа",
    description="Учебное API категорий и мастеров из SQLite.",
    lifespan=lifespan,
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


@app.get(
    "/masters",
    response_model=list[MasterResponse],
    summary="Получить мастеров",
    description="Список из SQLite с точным фильтром по специализации.",
)
def get_masters(
    specialization: str | None = Query(
        default=None, description="Точное название специализации"
    ),
    db: Session = Depends(get_db),
) -> list[Master]:
    statement = select(Master).order_by(Master.id)
    if specialization is not None:
        statement = statement.where(Master.specialization == specialization)
    return list(db.scalars(statement).all())


@app.get(
    "/masters/{master_id}",
    response_model=MasterResponse,
    summary="Получить мастера по ID",
    description="Поиск мастера в SQLite по первичному ключу.",
    responses={
        404: {
            "description": "Мастер не найден",
            "content": {
                "text/plain": {
                    "schema": {"type": "string"},
                    "example": "Master not found",
                },
            },
        },
    },
)
def get_master(
    master_id: int = Path(description="Целочисленный ID мастера"),
    db: Session = Depends(get_db),
) -> Master | PlainTextResponse:
    master = db.get(Master, master_id)
    if master is None:
        # Сохраняем текстовый формат 404 из API категорий.
        return PlainTextResponse("Master not found", status_code=404)
    return master
