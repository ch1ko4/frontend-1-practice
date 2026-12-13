"""Подключение к SQLite, сессии и прежние данные категорий."""

from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from schemas import Category


class Base(DeclarativeBase):
    pass


# Абсолютный путь не зависит от директории, из которой запущен Uvicorn.
DATABASE_PATH = Path(__file__).resolve().with_name("salon.db")
engine = create_engine(
    URL.create("sqlite", database=str(DATABASE_PATH)),
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(bind=engine)


def get_db() -> Iterator[Session]:
    # У каждого запроса своя сессия; with закрывает её и при исключении.
    with SessionLocal() as session:
        yield session


# Связей с услугами в исходном проекте нет: используем значения из задания.
categories: list[Category] = [
    Category(id=1, name="Стрижки и укладки", services_count=5),
    Category(id=2, name="Маникюр и педикюр", services_count=5),
    Category(id=3, name="Брови и ресницы", services_count=4),
    Category(id=4, name="Спа-процедуры", services_count=4),
]
