"""Независимые проверки HTTP-контракта через FastAPI TestClient."""

import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import URL, create_engine, delete, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import database
from database import Base, get_db
from main import app
from models import Master
from schemas import Category
from seed import initialize_database


class IsolatedDatabaseTestCase(unittest.TestCase):
    def setUp(self) -> None:
        temporary = tempfile.TemporaryDirectory(prefix="barbershop-test-")
        self.addCleanup(temporary.cleanup)
        self.db_path = Path(temporary.name) / "test.db"
        self.db_url = URL.create("sqlite", database=str(self.db_path))
        self.engine = create_engine(
            self.db_url, connect_args={"check_same_thread": False}
        )
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)

        def get_test_db():
            with Session(self.engine) as session:
                yield session

        overrides = patch.dict(
            app.dependency_overrides, {get_db: get_test_db}
        )
        overrides.start()
        self.addCleanup(overrides.stop)
        # Lifespan тестов не должен создавать или заполнять рабочую salon.db.
        startup = patch("main.initialize_database")
        startup.start()
        self.addCleanup(startup.stop)
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)


class CategoryAPITests(IsolatedDatabaseTestCase):
    def test_list_categories(self) -> None:
        response = self.client.get("/categories")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["content-type"], "application/json")
        data = response.json()
        self.assertIsInstance(data, list)
        self.assertEqual(
            data,
            [
                {"id": 1, "name": "Стрижки и укладки", "servicesCount": 5},
                {"id": 2, "name": "Маникюр и педикюр", "servicesCount": 5},
                {"id": 3, "name": "Брови и ресницы", "servicesCount": 4},
                {"id": 4, "name": "Спа-процедуры", "servicesCount": 4},
            ],
        )

    def test_category_fields_types_and_unique_ids(self) -> None:
        data = self.client.get("/categories").json()

        self.assertEqual(len({item["id"] for item in data}), len(data))
        for item in data:
            with self.subTest(category_id=item["id"]):
                self.assertEqual(set(item), {"id", "name", "servicesCount"})
                self.assertIs(type(item["id"]), int)
                self.assertIsInstance(item["name"], str)
                self.assertIs(type(item["servicesCount"]), int)
                self.assertGreaterEqual(item["servicesCount"], 0)

    def test_existing_category(self) -> None:
        response = self.client.get("/categories/1")

        self.assertEqual(response.status_code, 200)
        self.assertIsInstance(response.json(), dict)
        self.assertEqual(
            response.json(),
            {"id": 1, "name": "Стрижки и укладки", "servicesCount": 5},
        )

    def test_missing_category_plain_text_and_recovery(self) -> None:
        self.assertNotIn(999, [item.id for item in database.categories])
        response = self.client.get("/categories/999")

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.text, "Category not found")
        self.assertEqual(
            response.headers["content-type"], "text/plain; charset=utf-8"
        )
        self.assertEqual(self.client.get("/categories/1").status_code, 200)

    def test_list_matches_individual_categories(self) -> None:
        for category in self.client.get("/categories").json():
            with self.subTest(category_id=category["id"]):
                response = self.client.get(f"/categories/{category['id']}")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), category)

    def test_zero_and_negative_ids(self) -> None:
        for category_id in (0, -1):
            with self.subTest(category_id=category_id):
                response = self.client.get(f"/categories/{category_id}")
                self.assertEqual(response.status_code, 404)
                self.assertEqual(response.text, "Category not found")

    def test_non_integer_id(self) -> None:
        response = self.client.get("/categories/abc")

        self.assertEqual(response.status_code, 422)
        self.assertIn("detail", response.json())
        self.assertEqual(self.client.get("/categories").status_code, 200)

    def test_empty_categories_and_data_restoration(self) -> None:
        original = self.client.get("/categories").json()
        with patch.object(database, "categories", []):
            response = self.client.get("/categories")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), [])
            response = self.client.get("/categories/1")
            self.assertEqual(response.status_code, 404)
            self.assertEqual(response.text, "Category not found")

        self.assertEqual(self.client.get("/categories").json(), original)

    def test_both_endpoints_use_current_database(self) -> None:
        category = Category(id=10, name="Тестовая категория", services_count=0)
        with patch.object(database, "categories", [category]):
            expected = {
                "id": 10, "name": "Тестовая категория", "servicesCount": 0
            }
            self.assertEqual(self.client.get("/categories").json(), [expected])
            self.assertEqual(
                self.client.get("/categories/10").json(), expected
            )
            self.assertEqual(self.client.get("/categories/1").status_code, 404)

    def test_services_count_is_nonnegative_integer(self) -> None:
        for count in (-1, 1.5, True, "5"):
            with self.subTest(count=count):
                with self.assertRaises(ValidationError):
                    Category(id=1, name="Категория", services_count=count)

    def test_swagger_ui(self) -> None:
        response = self.client.get("/docs")

        self.assertEqual(response.status_code, 200)
        self.assertIn("text/html", response.headers["content-type"])
        self.assertIn("SwaggerUIBundle", response.text)

    def test_openapi_contract(self) -> None:
        response = self.client.get("/openapi.json")
        self.assertEqual(response.status_code, 200)
        schema = response.json()
        self.assertEqual(
            set(schema["paths"]),
            {
                "/categories", "/categories/{category_id}",
                "/masters", "/masters/{master_id}",
            },
        )
        listing = schema["paths"]["/categories"]["get"]
        details = schema["paths"]["/categories/{category_id}"]["get"]
        self.assertTrue(listing["description"])
        self.assertTrue(details["description"])
        self.assertEqual(
            listing["responses"]["200"]["content"]["application/json"]
            ["schema"]["type"],
            "array",
        )
        parameter = details["parameters"][0]
        self.assertEqual(parameter["name"], "category_id")
        self.assertEqual(parameter["schema"]["type"], "integer")
        self.assertIn("text/plain", details["responses"]["404"]["content"])
        category_schema = schema["components"]["schemas"]["Category"]
        self.assertEqual(
            set(category_schema["properties"]), {"id", "name", "servicesCount"}
        )
        self.assertEqual(
            category_schema["properties"]["servicesCount"]["minimum"], 0
        )


class MasterAPITests(IsolatedDatabaseTestCase):
    def setUp(self) -> None:
        super().setUp()
        with Session(self.engine) as session, session.begin():
            session.add_all([
                Master(id=1, name="Анна", specialization="Парикмахер"),
                Master(id=2, name="Мария", specialization="Визажист"),
            ])

    def test_all_masters_and_json_fields(self) -> None:
        response = self.client.get("/masters")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data, [
            {"id": 1, "name": "Анна", "specialization": "Парикмахер"},
            {"id": 2, "name": "Мария", "specialization": "Визажист"},
        ])
        for master in data:
            self.assertEqual(set(master), {"id", "name", "specialization"})
            self.assertIs(type(master["id"]), int)
            self.assertIsInstance(master["name"], str)
            self.assertIsInstance(master["specialization"], str)

    def test_filter_by_each_specialization(self) -> None:
        for value, expected_id in (("Парикмахер", 1), ("Визажист", 2)):
            with self.subTest(specialization=value):
                response = self.client.get(
                    "/masters", params={"specialization": value}
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual(len(response.json()), 1)
                self.assertEqual(response.json()[0]["id"], expected_id)
                self.assertEqual(response.json()[0]["specialization"], value)

    def test_unknown_empty_case_and_partial_specializations(self) -> None:
        for value in ("Нет такой профессии", "", "парикмахер", "Парик"):
            with self.subTest(specialization=value):
                response = self.client.get(
                    "/masters", params={"specialization": value}
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), [])

    def test_filter_is_parameterized_sql_where(self) -> None:
        # Проверяем реальный SQL: фильтрация должна происходить внутри БД.
        from sqlalchemy import event

        statements = []

        def capture(conn, cursor, statement, parameters, context, many):
            statements.append((statement, parameters))

        event.listen(self.engine, "before_cursor_execute", capture)
        try:
            self.client.get(
                "/masters", params={"specialization": "Парикмахер"}
            )
        finally:
            event.remove(self.engine, "before_cursor_execute", capture)

        self.assertEqual(len(statements), 1)
        sql, parameters = statements[0]
        self.assertIn("WHERE masters.specialization = ?", sql)
        self.assertEqual(parameters, ("Парикмахер",))

    def test_existing_master(self) -> None:
        response = self.client.get("/masters/1")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            "id": 1, "name": "Анна", "specialization": "Парикмахер"
        })

    def test_missing_master_and_recovery(self) -> None:
        with Session(self.engine) as session:
            self.assertIsNone(session.get(Master, 999))
        response = self.client.get("/masters/999")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.text, "Master not found")
        self.assertEqual(
            response.headers["content-type"], "text/plain; charset=utf-8"
        )
        self.assertEqual(self.client.get("/masters/1").status_code, 200)

    def test_zero_and_negative_ids(self) -> None:
        for master_id in (0, -1):
            with self.subTest(master_id=master_id):
                response = self.client.get(f"/masters/{master_id}")
                self.assertEqual(response.status_code, 404)
                self.assertEqual(response.text, "Master not found")

    def test_string_id(self) -> None:
        response = self.client.get("/masters/abc")
        self.assertEqual(response.status_code, 422)
        self.assertIn("detail", response.json())

    def test_empty_table_has_no_fallback_to_seed_list(self) -> None:
        with Session(self.engine) as session, session.begin():
            session.execute(delete(Master))
        response = self.client.get("/masters")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])
        self.assertEqual(self.client.get("/masters/1").status_code, 404)

    def test_new_database_row_visible_without_restart(self) -> None:
        with Session(self.engine) as session:
            master = Master(name="Олег", specialization="Барбер")
            session.add(master)
            session.commit()
            master_id = master.id
        expected = {
            "id": master_id, "name": "Олег", "specialization": "Барбер"
        }
        self.assertIn(expected, self.client.get("/masters").json())
        self.assertEqual(
            self.client.get(f"/masters/{master_id}").json(), expected
        )
        self.assertEqual(
            self.client.get(
                "/masters", params={"specialization": "Барбер"}
            ).json(),
            [expected],
        )

    def test_openapi_documents_masters(self) -> None:
        schema = self.client.get("/openapi.json").json()
        listing = schema["paths"]["/masters"]["get"]
        filtering = listing["parameters"][0]
        self.assertEqual(filtering["name"], "specialization")
        self.assertEqual(filtering["in"], "query")
        self.assertFalse(filtering["required"])
        details = schema["paths"]["/masters/{master_id}"]["get"]
        parameter = details["parameters"][0]
        self.assertEqual(parameter["name"], "master_id")
        self.assertEqual(parameter["in"], "path")
        self.assertTrue(parameter["required"])
        self.assertIn("404", details["responses"])
        fields = schema["components"]["schemas"]["MasterResponse"]
        self.assertEqual(
            set(fields["properties"]), {"id", "name", "specialization"}
        )


class DatabaseTests(IsolatedDatabaseTestCase):
    def test_sqlite_file_and_actual_table_schema(self) -> None:
        self.assertTrue(self.db_path.is_file())
        inspector = inspect(self.engine)
        self.assertIn("masters", inspector.get_table_names())
        columns = {
            item["name"]: item for item in inspector.get_columns("masters")
        }
        self.assertEqual(set(columns), {"id", "name", "specialization"})
        self.assertEqual(columns["id"]["primary_key"], 1)
        self.assertFalse(columns["name"]["nullable"])
        self.assertFalse(columns["specialization"]["nullable"])

    def test_auto_generated_ids(self) -> None:
        with Session(self.engine) as session:
            first = Master(name="Первый", specialization="Парикмахер")
            second = Master(name="Второй", specialization="Визажист")
            session.add_all([first, second])
            session.commit()
            self.assertIs(type(first.id), int)
            self.assertNotEqual(first.id, second.id)

    def test_database_rejects_null_required_fields(self) -> None:
        for fields in (
            {"name": None, "specialization": "Парикмахер"},
            {"name": "Мастер", "specialization": None},
        ):
            with self.subTest(fields=fields):
                with self.assertRaises(IntegrityError):
                    with Session(self.engine) as session, session.begin():
                        session.add(Master(**fields))

    def test_repeated_seed_preserves_existing_rows(self) -> None:
        initialize_database(self.engine)
        with Session(self.engine) as session, session.begin():
            session.get(Master, 1).name = "Изменённое имя"
            session.add(Master(
                id=3, name="Дополнительный", specialization="Барбер"
            ))
        initialize_database(self.engine)
        initialize_database(self.engine)
        with Session(self.engine) as session:
            masters = session.scalars(select(Master).order_by(Master.id)).all()
            self.assertEqual([master.id for master in masters], [1, 2, 3])
            self.assertEqual(masters[0].name, "Изменённое имя")
            self.assertEqual(masters[1].name, "Мария")
            self.assertEqual(masters[2].name, "Дополнительный")

    def test_original_master_seed(self) -> None:
        initialize_database(self.engine)
        with Session(self.engine) as session:
            master = session.get(Master, 1)
            self.assertEqual(master.name, "Алексей")
            self.assertEqual(master.specialization, "Парикмахер")

    def test_persistence_after_dispose_and_reconnect(self) -> None:
        with Session(self.engine) as session, session.begin():
            session.add(Master(
                id=7, name="Сохранённый", specialization="Барбер"
            ))
        self.engine.dispose()
        reconnected = create_engine(self.db_url)
        try:
            with Session(reconnected) as session:
                master = session.get(Master, 7)
                self.assertEqual(master.name, "Сохранённый")
                self.assertEqual(master.specialization, "Барбер")
        finally:
            reconnected.dispose()


if __name__ == "__main__":
    unittest.main()
