"""Независимые проверки HTTP-контракта через FastAPI TestClient."""

import unittest
import tempfile
import json
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import delete, func, inspect, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from database import Base, create_db_engine, get_db
from main import app
from models import Category, Master, Service
from schemas import CategoryResponse, ServiceCreate
from seed import INITIAL_CATEGORIES, initialize_database


class IsolatedDatabaseTestCase(unittest.TestCase):
    def setUp(self) -> None:
        temporary = tempfile.TemporaryDirectory(prefix="barbershop-test-")
        self.addCleanup(temporary.cleanup)
        self.db_path = Path(temporary.name) / "test.db"
        self.engine = create_db_engine(self.db_path)
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as session, session.begin():
            session.add_all([
                Category(id=category_id, name=name)
                for category_id, name in INITIAL_CATEGORIES
            ])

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
                {"id": 1, "name": "Стрижки и укладки", "servicesCount": 0},
                {"id": 2, "name": "Маникюр и педикюр", "servicesCount": 0},
                {"id": 3, "name": "Брови и ресницы", "servicesCount": 0},
                {"id": 4, "name": "Спа-процедуры", "servicesCount": 0},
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
            {"id": 1, "name": "Стрижки и укладки", "servicesCount": 0},
        )

    def test_missing_category_plain_text_and_recovery(self) -> None:
        with Session(self.engine) as session:
            self.assertIsNone(session.get(Category, 999))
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
        with Session(self.engine) as session, session.begin():
            session.execute(delete(Category))
        response = self.client.get("/categories")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])
        response = self.client.get("/categories/1")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.text, "Category not found")
        initialize_database(self.engine)
        self.assertEqual(self.client.get("/categories").json(), original)

    def test_both_endpoints_use_current_database(self) -> None:
        with Session(self.engine) as session, session.begin():
            session.execute(delete(Category))
            session.add(Category(id=10, name="Тестовая категория"))
        expected = {
            "id": 10, "name": "Тестовая категория", "servicesCount": 0
        }
        self.assertEqual(self.client.get("/categories").json(), [expected])
        self.assertEqual(self.client.get("/categories/10").json(), expected)
        self.assertEqual(self.client.get("/categories/1").status_code, 404)

    def test_services_count_is_nonnegative_integer(self) -> None:
        for count in (-1, 1.5, True, "5"):
            with self.subTest(count=count):
                with self.assertRaises(ValidationError):
                    CategoryResponse(
                        id=1, name="Категория", services_count=count
                    )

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
                "/services",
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
        category_schema = schema["components"]["schemas"]["CategoryResponse"]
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
        reconnected = create_db_engine(self.db_path)
        try:
            with Session(reconnected) as session:
                master = session.get(Master, 7)
                self.assertEqual(master.name, "Сохранённый")
                self.assertEqual(master.specialization, "Барбер")
        finally:
            reconnected.dispose()


def service_payload(**changes: object) -> dict:
    payload = {
        "categoryId": 3,
        "title": "Наращивание ресниц",
        "desc": "Огромные ресницы уже через 30 минут",
        "duration": 30,
        "price": 1500.0,
    }
    payload.update(changes)
    return payload


INVALID_FIELDS = {
    "categoryId": (0, -1, None, 1.5, "3", True),
    "title": ("", "   ", "\t\n", "я" * 101, None, 123, True),
    "desc": ("", "   ", "\t\n", "я" * 101, None, 123, True),
    "duration": (
        29, 181, 200, 0, -30, 30.5, 30.0, "полчаса", "30", True, None
    ),
    "price": (0, -1500, "бесплатно", "1500", None, True),
}


class ServiceCreateTests(unittest.TestCase):
    def test_valid_model_and_public_category_alias(self) -> None:
        model = ServiceCreate(**service_payload())
        self.assertEqual(model.category_id, 3)
        self.assertEqual(model.model_dump(by_alias=True), service_payload())
        self.assertIs(type(model.duration), int)
        self.assertIs(type(model.price), float)

    def test_all_fields_required(self) -> None:
        for field in service_payload():
            with self.subTest(field=field):
                payload = service_payload()
                del payload[field]
                with self.assertRaises(ValidationError):
                    ServiceCreate(**payload)

    def test_each_invalid_value(self) -> None:
        for field, values in INVALID_FIELDS.items():
            for value in values:
                with self.subTest(field=field, value=value):
                    with self.assertRaises(ValidationError):
                        ServiceCreate(**service_payload(**{field: value}))

    def test_nonfinite_price_rejected(self) -> None:
        for price in (float("nan"), float("inf"), float("-inf")):
            with self.subTest(price=price):
                with self.assertRaises(ValidationError):
                    ServiceCreate(**service_payload(price=price))

    def test_boundaries_and_whitespace_normalization(self) -> None:
        for length in (1, 100):
            with self.subTest(length=length):
                model = ServiceCreate(**service_payload(
                    title="я" * length, desc="ю" * length
                ))
                self.assertEqual(len(model.title), length)
                self.assertEqual(len(model.desc), length)
        model = ServiceCreate(**service_payload(title="  Стрижка  "))
        self.assertEqual(model.title, "Стрижка")
        for duration in (30, 45, 60, 90, 120, 180):
            self.assertEqual(
                ServiceCreate(**service_payload(duration=duration)).duration,
                duration,
            )
        for price in (500, 1500, 1500.00, 1000.50, 1.234567, 1e200):
            self.assertEqual(
                ServiceCreate(**service_payload(price=price)).price, price
            )


class ServiceAPITests(IsolatedDatabaseTestCase):
    def service_count(self) -> int:
        with Session(self.engine) as session:
            return session.scalar(select(func.count(Service.id)))

    def assert_rejected(
        self, payload: dict, status: int = 422, fields: set | None = None
    ) -> None:
        before = self.service_count()
        response = self.client.post("/services", json=payload)
        self.assertEqual(response.status_code, status)
        self.assertEqual(self.service_count(), before)
        if fields:
            locations = {
                error["loc"][-1] for error in response.json()["detail"]
            }
            self.assertTrue(fields <= locations)

    def test_teacher_success_saved_all_fields_and_category(self) -> None:
        response = self.client.post("/services", json=service_payload())
        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertIs(type(data["id"]), int)
        self.assertEqual(data, {"id": data["id"], **service_payload()})
        with Session(self.engine) as session:
            service = session.get(Service, data["id"])
            self.assertEqual(service.category_id, 3)
            self.assertEqual(service.title, data["title"])
            self.assertEqual(service.desc, data["desc"])
            self.assertEqual(service.duration, 30)
            self.assertEqual(service.price, 1500.0)
            self.assertEqual(session.get(Category, 3).name, "Брови и ресницы")
        self.assertEqual(self.service_count(), 1)

    def test_teacher_wrong_price_type(self) -> None:
        self.assert_rejected(
            service_payload(price="бесплатно"), fields={"price"}
        )

    def test_teacher_three_errors_reported_without_insert(self) -> None:
        self.assert_rejected(
            service_payload(desc="", duration=0, price=-1500.0),
            fields={"desc", "duration", "price"},
        )

    def test_all_invalid_field_values_do_not_change_database(self) -> None:
        self.client.post("/services", json=service_payload())
        for field, values in INVALID_FIELDS.items():
            for value in values:
                with self.subTest(field=field, value=value):
                    self.assert_rejected(
                        service_payload(**{field: value}), fields={field}
                    )

    def test_missing_fields_do_not_change_database(self) -> None:
        for field in service_payload():
            with self.subTest(field=field):
                payload = service_payload()
                del payload[field]
                self.assert_rejected(payload, fields={field})

    def test_nonfinite_json_price_returns_422(self) -> None:
        for price in (float("nan"), float("inf"), float("-inf")):
            with self.subTest(price=price):
                before = self.service_count()
                response = self.client.post(
                    "/services",
                    content=json.dumps(service_payload(price=price)),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(response.status_code, 422)
                self.assertEqual(
                    response.json()["detail"][0]["loc"], ["body", "price"]
                )
                self.assertEqual(self.service_count(), before)

    def test_string_length_boundaries(self) -> None:
        for field in ("title", "desc"):
            for length in (1, 100):
                with self.subTest(field=field, length=length):
                    response = self.client.post(
                        "/services",
                        json=service_payload(**{field: "я" * length}),
                    )
                    self.assertEqual(response.status_code, 201)
                    self.assertEqual(len(response.json()[field]), length)

    def test_valid_duration_boundaries_and_45_minutes(self) -> None:
        for duration in (30, 45, 60, 90, 120, 180):
            with self.subTest(duration=duration):
                response = self.client.post(
                    "/services", json=service_payload(duration=duration)
                )
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["duration"], duration)

    def test_integer_fractional_and_unrestricted_positive_prices(self) -> None:
        for price in (500, 1500, 1500.00, 1000.50, 1.234567, 1e200):
            with self.subTest(price=price):
                response = self.client.post(
                    "/services", json=service_payload(price=price)
                )
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["price"], price)

    def test_missing_category_404_and_recovery(self) -> None:
        self.assert_rejected(service_payload(categoryId=999), status=404)
        missing = self.client.post(
            "/services", json=service_payload(categoryId=999)
        )
        self.assertEqual(missing.text, "Category not found")
        self.assertIn("text/plain", missing.headers["content-type"])
        self.assertEqual(
            self.client.post("/services", json=service_payload()).status_code,
            201,
        )

    def test_validation_failure_then_valid_request(self) -> None:
        self.assert_rejected(service_payload(title=""), fields={"title"})
        response = self.client.post("/services", json=service_payload())
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.service_count(), 1)

    def test_ids_generated_by_database(self) -> None:
        first = self.client.post("/services", json=service_payload()).json()
        second = self.client.post("/services", json=service_payload()).json()
        self.assertNotEqual(first["id"], second["id"])
        self.assertEqual(self.service_count(), 2)

    def test_category_counts_follow_only_successful_inserts(self) -> None:
        before = self.client.get("/categories/3").json()["servicesCount"]
        self.client.post("/services", json=service_payload())
        category = self.client.get("/categories/3").json()
        self.assertEqual(category["servicesCount"], before + 1)
        listing = self.client.get("/categories").json()
        self.assertIn(category, listing)
        self.assertEqual(listing[0]["servicesCount"], 0)
        self.assert_rejected(service_payload(price=0), fields={"price"})
        self.assertEqual(
            self.client.get("/categories/3").json()["servicesCount"],
            before + 1,
        )

    def test_saved_service_survives_reconnection(self) -> None:
        result = self.client.post("/services", json=service_payload()).json()
        self.engine.dispose()
        reconnected = create_db_engine(self.db_path)
        try:
            with Session(reconnected) as session:
                service = session.get(Service, result["id"])
                self.assertEqual(service.title, result["title"])
                self.assertEqual(service.price, result["price"])
                self.assertEqual(service.category_id, result["categoryId"])
        finally:
            reconnected.dispose()

    def test_foreign_key_is_enforced_by_sqlite(self) -> None:
        with self.assertRaises(IntegrityError):
            with Session(self.engine) as session, session.begin():
                data = ServiceCreate(**service_payload(categoryId=999))
                session.add(Service(**data.model_dump()))
        self.assertEqual(self.service_count(), 0)
        self.client.post("/services", json=service_payload())
        with self.assertRaises(IntegrityError):
            with Session(self.engine) as session, session.begin():
                session.execute(delete(Category).where(Category.id == 3))

    def test_service_schema_and_not_null_constraints(self) -> None:
        inspector = inspect(self.engine)
        self.assertTrue({"categories", "services"} <= set(
            inspector.get_table_names()
        ))
        columns = inspector.get_columns("services")
        self.assertEqual(
            {column["name"] for column in columns},
            {"id", "category_id", "title", "desc", "duration", "price"},
        )
        self.assertTrue(all(not column["nullable"] for column in columns))
        for field in ("category_id", "title", "desc", "duration", "price"):
            with self.subTest(field=field):
                with self.assertRaises(IntegrityError):
                    with Session(self.engine) as session, session.begin():
                        data = ServiceCreate(**service_payload()).model_dump()
                        data[field] = None
                        session.add(Service(**data))

    def test_failed_commit_rolls_back_and_next_request_works(self) -> None:
        original_rollback = Session.rollback
        with patch.object(Session, "commit", side_effect=SQLAlchemyError()):
            with patch.object(
                Session, "rollback", autospec=True,
                side_effect=original_rollback,
            ) as rollback:
                response = self.client.post(
                    "/services", json=service_payload()
                )
                self.assertEqual(response.status_code, 500)
                rollback.assert_called_once()
        self.assertEqual(self.service_count(), 0)
        self.assertEqual(
            self.client.post("/services", json=service_payload()).status_code,
            201,
        )

    def test_repeated_seed_preserves_categories_and_services(self) -> None:
        response = self.client.post("/services", json=service_payload()).json()
        with Session(self.engine) as session, session.begin():
            session.get(Category, 3).name = "Сохранённое название"
        initialize_database(self.engine)
        initialize_database(self.engine)
        self.assertEqual(self.service_count(), 1)
        with Session(self.engine) as session:
            self.assertEqual(session.get(Service, response["id"]).price, 1500)
            self.assertEqual(
                session.get(Category, 3).name, "Сохранённое название"
            )
            self.assertEqual(
                session.scalar(select(func.count(Category.id))), 4
            )

    def test_openapi_service_constraints(self) -> None:
        schema = self.client.get("/openapi.json").json()
        operation = schema["paths"]["/services"]["post"]
        self.assertTrue({"201", "422", "404"} <= set(operation["responses"]))
        model = schema["components"]["schemas"]["ServiceCreate"]
        self.assertEqual(set(model["required"]), set(service_payload()))
        fields = model["properties"]
        for field in ("title", "desc"):
            self.assertEqual(fields[field]["minLength"], 1)
            self.assertEqual(fields[field]["maxLength"], 100)
        self.assertEqual(fields["duration"]["minimum"], 30)
        self.assertEqual(fields["duration"]["maximum"], 180)
        self.assertEqual(fields["price"]["exclusiveMinimum"], 0)
        self.assertTrue(model["examples"])


if __name__ == "__main__":
    unittest.main()
