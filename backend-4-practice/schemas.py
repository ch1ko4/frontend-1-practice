"""Pydantic-модели запросов и ответов API."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


class CategoryResponse(BaseModel):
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


NonEmptyText = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=100, strict=True
    ),
]


class ServiceCreate(BaseModel):
    model_config = ConfigDict(json_schema_extra={
        "examples": [{
            "categoryId": 3,
            "title": "Наращивание ресниц",
            "desc": "Огромные ресницы уже через 30 минут",
            "duration": 30,
            "price": 1500.0,
        }],
    })

    category_id: int = Field(alias="categoryId", gt=0, strict=True)
    title: NonEmptyText
    desc: NonEmptyText
    duration: int = Field(ge=30, le=180, strict=True)
    price: float = Field(gt=0, allow_inf_nan=False, strict=True)


class ServiceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: int = Field(serialization_alias="categoryId")
    title: str
    desc: str
    duration: int
    price: float
