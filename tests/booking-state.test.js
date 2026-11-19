const test = require('node:test');
const assert = require('node:assert/strict');

const {
  bindBookingControls,
  createBookingState,
  selectDate,
  selectTime,
  formatBookingSummary,
} = require('../script.js');

class FakeClassList {
  constructor() {
    this.values = new Set();
  }

  toggle(name, enabled) {
    enabled ? this.values.add(name) : this.values.delete(name);
  }

  contains(name) {
    return this.values.has(name);
  }
}

class FakeElement {
  constructor(dataset = {}, disabled = false) {
    this.dataset = dataset;
    this.disabled = disabled;
    this.classList = new FakeClassList();
    this.attributes = {};
    this.listeners = {};
    this.textContent = '';
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }

  click() {
    if (!this.disabled) this.listeners.click?.();
  }
}

test('creates the default booking for June 6 at 12:00', () => {
  const state = createBookingState();

  assert.deepEqual(state, { date: 6, time: '12:00' });
  assert.equal(formatBookingSummary(state), 'Выбранные дата и время: 6 июня 12:00');
});

test('selects an available date', () => {
  const state = selectDate(createBookingState(), 9);

  assert.deepEqual(state, { date: 9, time: '12:00' });
});

test('selects an available time', () => {
  const state = selectTime(createBookingState(), '15:00', false);

  assert.deepEqual(state, { date: 6, time: '15:00' });
});

test('keeps the current time when a disabled slot is requested', () => {
  const state = selectTime(createBookingState(), '11:00', true);

  assert.deepEqual(state, { date: 6, time: '12:00' });
});

test('binds controls, renders selection, and submits the current booking', () => {
  const summary = new FakeElement();
  const next = new FakeElement();
  const back = new FakeElement();
  const dates = [new FakeElement({ date: '6' }), new FakeElement({ date: '9' })];
  const times = [
    new FakeElement({ time: '11:00' }, true),
    new FakeElement({ time: '12:00' }),
    new FakeElement({ time: '15:00' }),
  ];
  const document = {
    querySelector(selector) {
      if (selector === '[data-booking-summary]') return summary;
      if (selector === '[data-next]') return next;
      return back;
    },
    querySelectorAll(selector) {
      return selector === '[data-date]' ? dates : times;
    },
  };
  let submittedState;
  let wentBack = false;

  bindBookingControls(document, (state) => {
    submittedState = state;
  }, () => {
    wentBack = true;
  });
  times[2].click();
  times[0].click();
  dates[1].click();
  next.click();
  back.click();

  assert.equal(times[2].classList.contains('is-selected'), true);
  assert.equal(times[0].classList.contains('is-selected'), false);
  assert.equal(dates[1].attributes['aria-pressed'], 'true');
  assert.equal(summary.textContent, 'Выбранные дата и время: 9 июня 15:00');
  assert.deepEqual(submittedState, { date: 9, time: '15:00' });
  assert.equal(wentBack, true);
});
