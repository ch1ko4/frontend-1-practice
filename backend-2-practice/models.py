"""Модель категории для хранения данных и описания JSON-ответов."""

from pydantic import BaseModel, Field


class Category(BaseModel):
    id: int
    name: str
    # В Python — snake_case, в ответах API — строго servicesCount.
    services_count: int = Field(
        ge=0,
        strict=True,
        serialization_alias="servicesCount",
    )
