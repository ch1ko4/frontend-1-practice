import {
  MONTH_NAMES_GENITIVE,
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

export function formatDate(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Некорректная дата сервера');
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (formatDate(date) !== value) throw new Error('Некорректная дата сервера');
  return date;
}

export function isDateSelectable(date, today) {
  return compareDates(date, today) >= 0;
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
