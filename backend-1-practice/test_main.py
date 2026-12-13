"""Независимые проверки модели, валидации и бизнес-правил."""

import contextlib
import io
import runpy
import unittest
from unittest.mock import patch

import main
from main import (
    Appointment,
    Master,
    appointments,
    create_appointment,
    get_master,
    get_service,
    masters,
)


class AppointmentTests(unittest.TestCase):
    def setUp(self) -> None:
        appointments.clear()
        self.addCleanup(appointments.clear)

    def assert_rejected(self, **changes: object) -> None:
        arguments = {
            "client_name": "Иванова А.А.",
            "master_id": 1,
            "service_id": 1,
            "time": "12:30",
        }
        arguments.update(changes)
        existing = appointments.copy()
        attributes = [vars(item).copy() for item in existing]

        # Невалидная попытка не должна даже конструировать Appointment.
        with patch.object(main, "Appointment") as constructor:
            result = create_appointment(**arguments)
            constructor.assert_not_called()

        self.assertIsNone(result)
        self.assertEqual(appointments, existing)
        self.assertEqual([vars(item) for item in appointments], attributes)

    def test_appointment_constructor_and_attributes(self) -> None:
        appointment = Appointment(1, "Иванова А.А.", 1, 1, "10:00")

        self.assertIsInstance(appointment, Appointment)
        self.assertNotIsInstance(appointment, dict)
        self.assertEqual(appointment.id, 1)
        self.assertEqual(appointment.client_name, "Иванова А.А.")
        self.assertEqual(appointment.master_id, 1)
        self.assertEqual(appointment.service_id, 1)
        self.assertEqual(appointment.time, "10:00")

    def test_two_valid_appointments_and_output(self) -> None:
        first = create_appointment("Иванова А.А.", 1, 1, "10:00")
        second = create_appointment("Петрова А.А.", 1, 1, "11:00")

        self.assertIsInstance(first, Appointment)
        self.assertIsInstance(second, Appointment)
        self.assertEqual(len(appointments), 2)
        self.assertIs(appointments[0], first)
        self.assertIs(appointments[1], second)
        self.assertEqual([item.id for item in appointments], [1, 2])
        self.assertEqual(first.client_name, "Иванова А.А.")
        self.assertEqual(second.client_name, "Петрова А.А.")
        for item, expected_time in zip(appointments, ["10:00", "11:00"]):
            self.assertEqual(item.master_id, 1)
            self.assertEqual(item.service_id, 1)
            self.assertEqual(item.time, expected_time)

        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            print("Список записей:")
            for appointment in appointments:
                print(appointment.client_name, appointment.time)
        self.assertEqual(
            output.getvalue(),
            "Список записей:\nИванова А.А. 10:00\nПетрова А.А. 11:00\n",
        )

    def test_empty_name(self) -> None:
        self.assert_rejected(client_name="")

    def test_whitespace_name(self) -> None:
        for name in (" ", "   ", "\t\n"):
            with self.subTest(name=name):
                self.assert_rejected(client_name=name)

    def test_missing_name(self) -> None:
        self.assert_rejected(client_name=None)

    def test_names_from_teacher_examples(self) -> None:
        for name in ("Иванова А.А.", "Петрова А.А.", "Сидорова А.А."):
            with self.subTest(name=name):
                appointments.clear()
                result = create_appointment(name, 1, 1, "10:00")
                self.assertIsInstance(result, Appointment)
                self.assertEqual(result.client_name, name)

    def test_missing_master_id(self) -> None:
        self.assert_rejected(master_id=None)

    def test_missing_service_id(self) -> None:
        self.assert_rejected(service_id=None)

    def test_unknown_master(self) -> None:
        self.assert_rejected(master_id=999)

    def test_unknown_service(self) -> None:
        self.assert_rejected(service_id=999)

    def test_lookup_functions(self) -> None:
        self.assertIs(get_master(1), masters[0])
        self.assertEqual(get_service(1).service_id, 1)
        self.assertIsNone(get_master(999))
        self.assertIsNone(get_service(999))

    def test_empty_time(self) -> None:
        self.assert_rejected(time="")

    def test_missing_time(self) -> None:
        self.assert_rejected(time=None)

    def test_invalid_time_format(self) -> None:
        for value in (
            "abc", "8:00", "08:0", "08", "08.00", "08:00:00",
            " 08:00", "08:00 ", "08:00\n", " ", "٠٨:٠٠",
        ):
            with self.subTest(time=value):
                self.assert_rejected(time=value)

    def test_midnight(self) -> None:
        self.assert_rejected(time="00:00")

    def test_before_opening(self) -> None:
        self.assert_rejected(time="07:59")

    def test_opening_boundary(self) -> None:
        self.assertIsInstance(
            create_appointment("Иванова А.А.", 1, 1, "08:00"),
            Appointment,
        )

    def test_working_hours(self) -> None:
        for value in ("10:00", "11:00", "12:30", "19:59"):
            with self.subTest(time=value):
                result = create_appointment("Иванова А.А.", 1, 1, value)
                self.assertIsInstance(result, Appointment)
                self.assertEqual(result.time, value)

    def test_closing_boundary_is_inclusive(self) -> None:
        self.assertIsInstance(
            create_appointment("Иванова А.А.", 1, 1, "20:00"),
            Appointment,
        )

    def test_after_closing(self) -> None:
        for value in ("20:01", "21:00", "23:59"):
            with self.subTest(time=value):
                self.assert_rejected(time=value)

    def test_invalid_hours_and_minutes(self) -> None:
        for value in ("25:00", "24:00", "12:99", "12:60", "-1:00"):
            with self.subTest(time=value):
                self.assert_rejected(time=value)

    def test_wrong_input_types(self) -> None:
        for field in ("client_name", "master_id", "service_id", "time"):
            for value in (True, False, 1.0, [], {}, object()):
                with self.subTest(field=field, value=value):
                    self.assert_rejected(**{field: value})
        for field in ("master_id", "service_id"):
            for value in ("1", "", 0, -1):
                with self.subTest(field=field, value=value):
                    self.assert_rejected(**{field: value})
        self.assert_rejected(client_name=123)
        self.assert_rejected(time=1000)

    def test_duplicate_time_for_same_master(self) -> None:
        create_appointment("Иванова А.А.", 1, 1, "10:00")
        self.assert_rejected(client_name="Петрова А.А.", time="10:00")

    def test_duplicate_time_for_different_masters(self) -> None:
        other_master = Master(2, "Второй мастер для теста")
        masters.append(other_master)
        self.addCleanup(masters.remove, other_master)

        create_appointment("Иванова А.А.", 1, 1, "10:00")
        self.assert_rejected(master_id=2, time="10:00")

    def test_rejection_preserves_existing_appointments_and_ids(self) -> None:
        first = create_appointment("Иванова А.А.", 1, 1, "10:00")
        for changes in (
            {"client_name": ""}, {"master_id": 999},
            {"service_id": None}, {"time": "00:00"}, {"time": "abc"},
        ):
            with self.subTest(changes=changes):
                self.assert_rejected(**changes)

        self.assertIs(appointments[0], first)
        second = create_appointment("Петрова А.А.", 1, 1, "11:00")
        self.assertEqual([item.id for item in appointments], [1, 2])
        self.assertEqual(second.id, 2)


class ImportTests(unittest.TestCase):
    def setUp(self) -> None:
        appointments.clear()

    def test_import_has_no_demo_output_or_appointments(self) -> None:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            namespace = runpy.run_path(
                main.__file__, run_name="booking_import_test"
            )
        self.assertEqual(output.getvalue(), "")
        self.assertEqual(namespace["appointments"], [])


if __name__ == "__main__":
    unittest.main()
