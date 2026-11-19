const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildCalendarGrid,
  compareDates,
  isDateSelectable,
  getSlotsForDate,
  findFirstAvailableDate,
  changeMonth,
  formatSelection,
  createInitialState,
  selectDay,
  selectTime,
  navigateMonth,
  buildCalendarMarkup,
  buildTimeSlotsMarkup,
  getSelectedDate,
} = require('../script.js');

test('buildCalendarGrid creates a Monday-first grid across month boundaries', () => {
  const grid = buildCalendarGrid(2026, 10);

  assert.equal(grid.length, 42);
  assert.deepEqual(
    grid.slice(0, 7).map(({ year, month, day, isCurrentMonth }) => ({ year, month, day, isCurrentMonth })),
    [
      { year: 2026, month: 9, day: 26, isCurrentMonth: false },
      { year: 2026, month: 9, day: 27, isCurrentMonth: false },
      { year: 2026, month: 9, day: 28, isCurrentMonth: false },
      { year: 2026, month: 9, day: 29, isCurrentMonth: false },
      { year: 2026, month: 9, day: 30, isCurrentMonth: false },
      { year: 2026, month: 9, day: 31, isCurrentMonth: false },
      { year: 2026, month: 10, day: 1, isCurrentMonth: true },
    ],
  );
});

test('buildCalendarGrid includes February 29 in a leap year', () => {
  const februaryDays = buildCalendarGrid(2028, 1)
    .filter((cell) => cell.isCurrentMonth)
    .map((cell) => cell.day);

  assert.equal(februaryDays.length, 29);
  assert.equal(februaryDays.at(-1), 29);
});

test('compareDates ignores time and compares local calendar dates', () => {
  assert.equal(compareDates(new Date(2026, 10, 19, 23), new Date(2026, 10, 19, 1)), 0);
  assert.equal(compareDates(new Date(2026, 10, 18), new Date(2026, 10, 19)), -1);
  assert.equal(compareDates(new Date(2027, 0, 1), new Date(2026, 11, 31)), 1);
});

test('isDateSelectable rejects past dates and dates with no free slots', () => {
  const today = new Date(2026, 10, 19);
  const freeSlots = [{ time: '10:00', isOccupied: false }];
  const occupiedSlots = [{ time: '10:00', isOccupied: true }];

  assert.equal(isDateSelectable(new Date(2026, 10, 18), today, freeSlots), false);
  assert.equal(isDateSelectable(new Date(2026, 10, 19), today, occupiedSlots), false);
  assert.equal(isDateSelectable(new Date(2026, 10, 19), today, freeSlots), true);
});

test('getSlotsForDate returns deterministic date-specific occupied slots', () => {
  const oddDate = getSlotsForDate(new Date(2026, 10, 19));
  const evenDate = getSlotsForDate(new Date(2026, 10, 20));

  assert.deepEqual(oddDate.filter((slot) => slot.isOccupied).map((slot) => slot.time), ['11:00', '14:00']);
  assert.deepEqual(evenDate.filter((slot) => slot.isOccupied).map((slot) => slot.time), ['12:00', '15:00']);
  assert.notDeepEqual(oddDate, evenDate);
});

test('findFirstAvailableDate skips a fully occupied starting date', () => {
  const start = new Date(2026, 10, 19);
  const result = findFirstAvailableDate(start, (date) => (
    date.getDate() === 19
      ? [{ time: '10:00', isOccupied: true }]
      : [{ time: '10:00', isOccupied: false }]
  ));

  assert.deepEqual(
    [result.getFullYear(), result.getMonth(), result.getDate()],
    [2026, 10, 20],
  );
});

test('changeMonth crosses December and January with the correct year', () => {
  assert.deepEqual(changeMonth(2026, 11, 1), { year: 2027, month: 0 });
  assert.deepEqual(changeMonth(2027, 0, -1), { year: 2026, month: 11 });
});

test('formatSelection contains weekday, date, month, year, and selected time', () => {
  assert.equal(
    formatSelection(new Date(2026, 10, 19), '16:00'),
    'Четверг, 19 ноября 2026 года — 16:00',
  );
  assert.equal(
    formatSelection(new Date(2026, 10, 19), null),
    'Четверг, 19 ноября 2026 года — время не выбрано',
  );
});

test('createInitialState automatically selects the first available date and loads its slots', () => {
  const initialState = createInitialState(new Date(2026, 10, 19));

  assert.equal(initialState.currentMonth, 10);
  assert.equal(initialState.currentYear, 2026);
  assert.equal(initialState.selectedDay, 19);
  assert.equal(initialState.selectedTime, null);
  assert.deepEqual(
    initialState.slots.filter((slot) => slot.isOccupied).map((slot) => slot.time),
    ['11:00', '14:00'],
  );
});

test('selectDay changes the date, refreshes slots, and resets selected time', () => {
  const previousState = {
    ...createInitialState(new Date(2026, 10, 19)),
    selectedTime: '16:00',
  };
  const nextState = selectDay(previousState, 20, new Date(2026, 10, 19));

  assert.equal(nextState.selectedDay, 20);
  assert.equal(nextState.selectedTime, null);
  assert.deepEqual(
    nextState.slots.filter((slot) => slot.isOccupied).map((slot) => slot.time),
    ['12:00', '15:00'],
  );
});

test('selectDay leaves state unchanged for a past date', () => {
  const previousState = createInitialState(new Date(2026, 10, 19));

  assert.strictEqual(selectDay(previousState, 18, new Date(2026, 10, 19)), previousState);
});

test('selectDay preserves time when the already selected date is clicked again', () => {
  const previousState = {
    ...createInitialState(new Date(2026, 10, 19)),
    selectedTime: '16:00',
  };

  assert.strictEqual(selectDay(previousState, 19, new Date(2026, 10, 19)), previousState);
  assert.equal(previousState.selectedTime, '16:00');
});

test('selectTime accepts a free slot and rejects an occupied slot', () => {
  const initialState = createInitialState(new Date(2026, 10, 19));
  const selected = selectTime(initialState, '16:00');
  const rejected = selectTime(selected, '11:00');

  assert.equal(selected.selectedTime, '16:00');
  assert.strictEqual(rejected, selected);
});

test('navigateMonth changes the visible month without losing the booking selection', () => {
  const decemberState = {
    ...createInitialState(new Date(2026, 11, 31)),
    selectedTime: '16:00',
  };
  const januaryState = navigateMonth(decemberState, 1);

  assert.equal(januaryState.currentMonth, 0);
  assert.equal(januaryState.currentYear, 2027);
  assert.equal(januaryState.selectedDay, 31);
  assert.equal(januaryState.selectedTime, '16:00');
});

test('buildCalendarMarkup marks past days disabled and the current selection pressed', () => {
  const viewState = createInitialState(new Date(2026, 10, 19));
  const markup = buildCalendarMarkup(viewState, new Date(2026, 10, 19));

  assert.match(markup, /data-day="18"[^>]*disabled/);
  assert.match(markup, /data-day="19"[^>]*class="day is-selected"[^>]*aria-pressed="true"/);
  assert.match(markup, /data-day="20"[^>]*aria-pressed="false"/);
});

test('buildTimeSlotsMarkup exposes occupied and selected slot states', () => {
  const slots = getSlotsForDate(new Date(2026, 10, 19));
  const markup = buildTimeSlotsMarkup(slots, '16:00');

  assert.match(markup, /data-time="11:00"[^>]*disabled/);
  assert.match(markup, /data-time="11:00"[^>]*>\s*<span>11:00<\/span><small>Занято<\/small>/);
  assert.match(markup, /data-time="16:00"[^>]*class="time-slot is-selected"[^>]*aria-pressed="true"/);
});

test('getSelectedDate keeps the booking date independent from the visible month', () => {
  const bookingState = {
    ...createInitialState(new Date(2026, 11, 31)),
    currentMonth: 0,
    currentYear: 2027,
  };
  const selectedDate = getSelectedDate(bookingState);

  assert.deepEqual(
    [selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate()],
    [2026, 11, 31],
  );
});
