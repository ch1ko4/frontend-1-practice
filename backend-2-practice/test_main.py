"""Независимые проверки HTTP-контракта через FastAPI TestClient."""

import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from pydantic import ValidationError

import database
from main import app
from models import Category


class CategoryAPITests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)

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
            set(schema["paths"]), {"/categories", "/categories/{category_id}"}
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


if __name__ == "__main__":
    unittest.main()
