"""API барбершопа: категории, мастера и создание услуг."""

from contextlib import asynccontextmanager
from collections.abc import AsyncIterator
from math import isfinite

from fastapi import Depends, FastAPI, HTTPException, Path, Query, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, PlainTextResponse
from sqlalchemy import Select, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

import database
from database import get_db
from models import Category, Master, Service
from schemas import (
    CategoryResponse, MasterResponse, ServiceCreate, ServiceResponse,
)
from seed import initialize_database


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    initialize_database()
    try:
        yield
    finally:
        database.engine.dispose()


app = FastAPI(
    title="Услуги барбершопа",
    description="Категории, мастера и создание услуг с Pydantic-валидацией.",
    lifespan=lifespan,
)


@app.exception_handler(RequestValidationError)
async def validation_error_response(
    request: Request, error: RequestValidationError
) -> JSONResponse:
    # Pydantic отклоняет NaN/Inf, но их нельзя повторять числами в JSON ошибки.
    # Меняем только представление input; поля loc/msg/type сохраняются.
    errors = jsonable_encoder(
        error.errors(),
        custom_encoder={
            float: lambda value: value if isfinite(value) else str(value)
        },
    )
    return JSONResponse(status_code=422, content={"detail": errors})


def category_query() -> Select:
    # Счётчик берётся из реальных строк services, включая ноль услуг.
    return (
        select(
            Category.id, Category.name,
            func.count(Service.id).label("services_count"),
        )
        .outerjoin(Service)
        .group_by(Category.id, Category.name)
    )


@app.get(
    "/categories",
    response_model=list[CategoryResponse],
    summary="Получить все категории",
    description="Возвращает JSON-массив категорий с количеством услуг.",
)
def get_categories(db: Session = Depends(get_db)) -> list[CategoryResponse]:
    rows = db.execute(category_query().order_by(Category.id)).mappings()
    return [CategoryResponse(**row) for row in rows]


@app.get(
    "/categories/{category_id}",
    response_model=CategoryResponse,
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
    db: Session = Depends(get_db),
) -> CategoryResponse | PlainTextResponse:
    row = db.execute(
        category_query().where(Category.id == category_id)
    ).mappings().first()
    if row is not None:
        return CategoryResponse(**row)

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


@app.post(
    "/services",
    status_code=201,
    response_model=ServiceResponse,
    summary="Создать услугу",
    description="Проверяет данные и сохраняет услугу существующей категории.",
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
def create_service(
    payload: ServiceCreate,
    db: Session = Depends(get_db),
) -> Service | PlainTextResponse:
    if db.get(Category, payload.category_id) is None:
        return PlainTextResponse("Category not found", status_code=404)

    service = Service(**payload.model_dump())
    db.add(service)
    try:
        db.commit()
        db.refresh(service)
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=500, detail="Failed to save service"
        ) from error
    return service
