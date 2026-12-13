"""Создание таблиц и безопасное заполнение мастеров и категорий."""

from sqlalchemy import Engine
from sqlalchemy.orm import Session

from database import Base, engine
from models import Category, Master


# Алексей перенесён из backend-1; специализация добавлена по услуге «Стрижка».
# Мария — минимальный пример второй специализации из текста задания.
INITIAL_MASTERS = (
    (1, "Алексей", "Парикмахер"),
    (2, "Мария", "Визажист"),
)

INITIAL_CATEGORIES = (
    (1, "Стрижки и укладки"),
    (2, "Маникюр и педикюр"),
    (3, "Брови и ресницы"),
    (4, "Спа-процедуры"),
)


def initialize_database(db_engine: Engine = engine) -> None:
    Base.metadata.create_all(db_engine)
    with Session(db_engine) as session:
        # begin фиксирует транзакцию при успехе и откатывает при исключении.
        with session.begin():
            for category_id, name in INITIAL_CATEGORIES:
                if session.get(Category, category_id) is None:
                    session.add(Category(id=category_id, name=name))
            for master_id, name, specialization in INITIAL_MASTERS:
                if session.get(Master, master_id) is None:
                    session.add(Master(
                        id=master_id,
                        name=name,
                        specialization=specialization,
                    ))


if __name__ == "__main__":
    initialize_database()
    engine.dispose()
