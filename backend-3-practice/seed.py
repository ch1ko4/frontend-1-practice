"""Безопасное создание таблицы и первоначальное заполнение мастеров."""

from sqlalchemy import Engine
from sqlalchemy.orm import Session

from database import Base, engine
from models import Master


# Алексей перенесён из backend-1; специализация добавлена по услуге «Стрижка».
# Мария — минимальный пример второй специализации из текста задания.
INITIAL_MASTERS = (
    (1, "Алексей", "Парикмахер"),
    (2, "Мария", "Визажист"),
)


def initialize_database(db_engine: Engine = engine) -> None:
    Base.metadata.create_all(db_engine)
    with Session(db_engine) as session:
        # begin фиксирует транзакцию при успехе и откатывает при исключении.
        with session.begin():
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
