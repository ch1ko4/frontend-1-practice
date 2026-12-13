"""Единый набор категорий в памяти приложения."""

from models import Category


# Связей с услугами в исходном проекте нет: используем значения из задания.
categories: list[Category] = [
    Category(id=1, name="Стрижки и укладки", services_count=5),
    Category(id=2, name="Маникюр и педикюр", services_count=5),
    Category(id=3, name="Брови и ресницы", services_count=4),
    Category(id=4, name="Спа-процедуры", services_count=4),
]
