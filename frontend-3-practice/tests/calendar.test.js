import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarGrid,
  changeMonth,
  compareDates,
  formatSelection,
  getSlotsForDate,
  isDateSelectable,
} from '../src/utils/calendar.js';

test('календарная сетка начинается с понедельника и содержит 42 ячейки', () => {
  const grid = buildCalendarGrid(2026, 10);

  assert.equal(grid.length, 42);
  assert.deepEqual(grid.slice(0, 7).map((cell) => cell.day), [26, 27, 28, 29, 30, 31, 1]);
});

test('февраль високосного года содержит 29 дней', () => {
  const days = buildCalendarGrid(2028, 1).filter((cell) => cell.isCurrentMonth);

  assert.equal(days.length, 29);
  assert.equal(days.at(-1).day, 29);
});

test('сравнение дат учитывает день, месяц и год, но не время', () => {
  assert.equal(compareDates(new Date(2026, 10, 19, 23), new Date(2026, 10, 19, 1)), 0);
  assert.equal(compareDates(new Date(2026, 10, 18), new Date(2026, 10, 19)), -1);
  assert.equal(compareDates(new Date(2027, 0, 1), new Date(2026, 11, 31)), 1);
});

test('прошедшая дата недоступна, а текущая дата доступна', () => {
  const today = new Date(2026, 10, 19);

  assert.equal(isDateSelectable(new Date(2026, 10, 18), today), false);
  assert.equal(isDateSelectable(new Date(2026, 10, 19), today), true);
});

test('занятые слоты зависят от выбранного дня', () => {
  const oddSlots = getSlotsForDate(new Date(2026, 10, 19));
  const evenSlots = getSlotsForDate(new Date(2026, 10, 20));

  assert.deepEqual(oddSlots.filter((slot) => slot.isOccupied).map((slot) => slot.time), ['11:00', '14:00']);
  assert.deepEqual(evenSlots.filter((slot) => slot.isOccupied).map((slot) => slot.time), ['12:00', '15:00']);
});

test('переключение месяца корректно меняет год', () => {
  assert.deepEqual(changeMonth(2026, 11, 1), { year: 2027, month: 0 });
  assert.deepEqual(changeMonth(2027, 0, -1), { year: 2026, month: 11 });
});

test('нижняя панель содержит полную дату и время', () => {
  assert.equal(
    formatSelection(new Date(2026, 10, 19), '16:00'),
    'Четверг, 19 ноября 2026 года — 16:00',
  );
  assert.equal(
    formatSelection(new Date(2026, 10, 19), null),
    'Четверг, 19 ноября 2026 года — время не выбрано',
  );
});
