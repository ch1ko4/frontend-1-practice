import {
  MONTH_NAMES_GENITIVE,
  TIME_VALUES,
  WEEKDAY_NAMES,
} from '../data/booking.js';

export function normalizeDate(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function compareDates(firstDate, secondDate) {
  const first = normalizeDate(firstDate).getTime();
  const second = normalizeDate(secondDate).getTime();
  return first === second ? 0 : first < second ? -1 : 1;
}

export function isSameDate(firstDate, secondDate) {
  return Boolean(firstDate && secondDate) && compareDates(firstDate, secondDate) === 0;
}

export function buildCalendarGrid(year, month) {
  const firstDay = new Date(year, month, 1);
  const mondayFirstOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - mondayFirstOffset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + index,
    );

    return {
      date,
      day: date.getDate(),
      isCurrentMonth: date.getFullYear() === year && date.getMonth() === month,
    };
  });
}

export function getSlotsForDate(date) {
  const occupiedTimes = date.getDate() % 2 === 0
    ? new Set(['12:00', '15:00'])
    : new Set(['11:00', '14:00']);

  return TIME_VALUES.map((time) => ({
    time,
    isOccupied: occupiedTimes.has(time),
  }));
}

export function isDateSelectable(date, today = new Date()) {
  return compareDates(date, today) >= 0
    && getSlotsForDate(date).some((slot) => !slot.isOccupied);
}

export function changeMonth(year, month, offset) {
  const nextDate = new Date(year, month + offset, 1);
  return {
    year: nextDate.getFullYear(),
    month: nextDate.getMonth(),
  };
}

export function formatSelection(date, time) {
  const dateText = `${WEEKDAY_NAMES[date.getDay()]}, ${date.getDate()} ${MONTH_NAMES_GENITIVE[date.getMonth()]} ${date.getFullYear()} года`;
  return `${dateText} — ${time || 'время не выбрано'}`;
}
