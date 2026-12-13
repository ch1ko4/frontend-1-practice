"""Схемы JSON-ответов категорий и мастеров."""

from pydantic import BaseModel, ConfigDict, Field


class Category(BaseModel):
    id: int
    name: str
    # В Python — snake_case, в ответах API — строго servicesCount.
    services_count: int = Field(
        ge=0,
        strict=True,
        serialization_alias="servicesCount",
    )


class MasterResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    specialization: str
