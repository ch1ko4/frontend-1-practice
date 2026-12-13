"""Учебная модель записей в барбершоп без внешних зависимостей."""

from datetime import datetime, time as datetime_time


class Master:
    def __init__(self, master_id: int, name: str) -> None:
        self.master_id = master_id
        self.name = name


class Service:
    def __init__(self, service_id: int, name: str) -> None:
        self.service_id = service_id
        self.name = name


class Appointment:
    def __init__(
        self,
        id: int,
        client_name: str,
        master_id: int,
        service_id: int,
        time: str,
    ) -> None:
        self.id = id
        self.client_name = client_name
        self.master_id = master_id
        self.service_id = service_id
        self.time = time


masters: list[Master] = [Master(1, "Алексей")]
services: list[Service] = [Service(1, "Стрижка")]
appointments: list[Appointment] = []

OPENING_TIME = datetime_time(8, 0)
CLOSING_TIME = datetime_time(20, 0)


def get_master(master_id: int) -> Master | None:
    for master in masters:
        if master.master_id == master_id:
            return master
    return None


def get_service(service_id: int) -> Service | None:
    for service in services:
        if service.service_id == service_id:
            return service
    return None


def create_appointment(
    client_name: str,
    master_id: int,
    service_id: int,
    time: str,
) -> Appointment | None:
    # Проверяем типы до обращения к строковым методам и поиска объектов.
    if not isinstance(client_name, str) or not client_name.strip():
        return None
    if type(master_id) is not int or type(service_id) is not int:
        return None
    if not isinstance(time, str) or not time:
        return None

    master = get_master(master_id)
    service = get_service(service_id)
    if master is None or service is None:
        return None

    try:
        appointment_time = datetime.strptime(time, "%H:%M").time()
    except ValueError:
        return None

    # strptime допускает 8:00; обратное форматирование требует ровно HH:MM.
    if appointment_time.strftime("%H:%M") != time:
        return None
    if not OPENING_TIME <= appointment_time <= CLOSING_TIME:
        return None

    # Одно время нельзя занимать повторно даже у разных мастеров.
    if any(appointment.time == time for appointment in appointments):
        return None

    appointment = Appointment(
        id=len(appointments) + 1,
        client_name=client_name,
        master_id=master.master_id,
        service_id=service.service_id,
        time=time,
    )
    appointments.append(appointment)
    return appointment


if __name__ == "__main__":
    import sys

    # UTF-8 нужен в том числе при перенаправлении вывода в терминале Windows.
    sys.stdout.reconfigure(encoding="utf-8")

    for title in (
        "Задание №1. Две корректные записи",
        "Задание №2. Записи в рабочее время",
    ):
        appointments.clear()
        print(title)
        create_appointment("Иванова А.А.", 1, 1, "10:00")
        create_appointment("Петрова А.А.", 1, 1, "11:00")
        print("Список записей:")
        for appointment in appointments:
            print(appointment.client_name, appointment.time)
        print()

    appointments.clear()
    print("Задание №1. Пустое имя")
    no_correct_appointment = create_appointment("", 1, 1, "12:00")
    print("Результат:", no_correct_appointment)
    print("Количество записей:", len(appointments))
    print()

    appointments.clear()
    print("Задание №2. Время вне рабочего диапазона")
    no_correct_appointment = create_appointment("Сидорова А.А.", 1, 1, "00:00")
    print("Результат:", no_correct_appointment)
    print("Количество записей:", len(appointments))
