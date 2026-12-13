"""Подключение к независимой SQLite-базе и сессии HTTP-запросов."""

from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import URL, Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    pass


# Абсолютный путь не зависит от директории, из которой запущен Uvicorn.
DATABASE_PATH = Path(__file__).resolve().with_name("salon.db")


def create_db_engine(path: Path) -> Engine:
    db_engine = create_engine(
        URL.create("sqlite", database=str(path)),
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(db_engine, "connect")
    def enable_foreign_keys(connection, connection_record) -> None:
        # SQLite по умолчанию не проверяет ForeignKey: включаем для соединения.
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return db_engine


engine = create_db_engine(DATABASE_PATH)
SessionLocal = sessionmaker(bind=engine)


def get_db() -> Iterator[Session]:
    # У каждого запроса своя сессия; with закрывает её и при исключении.
    with SessionLocal() as session:
        yield session


