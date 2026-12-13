import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchSlots, fetchToday } from '../src/api.js';
import { evenDaySlots, oddDaySlots, today } from '../server/database.js';

test('серверная база сохраняет слоты задания №3', () => {
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(oddDaySlots.length, 8);
  assert.equal(evenDaySlots.length, 8);
  assert.deepEqual(oddDaySlots.filter((slot) => !slot.available).map((slot) => slot.time), ['11:00', '14:00']);
  assert.deepEqual(evenDaySlots.filter((slot) => !slot.available).map((slot) => slot.time), ['12:00', '15:00']);
});

test('API проверяет HTTP, JSON, сеть и формат данных', async (context) => {
  const fetchMock = context.mock.method(globalThis, 'fetch');
  fetchMock.mock.mockImplementation(async () => new Response(JSON.stringify({ today: '2028-02-29' })));
  assert.equal(await fetchToday(), '2028-02-29');
  fetchMock.mock.mockImplementation(async () => new Response(JSON.stringify({ date: '2028-02-29', slots: [] })));
  assert.deepEqual(await fetchSlots('2028-02-29'), { date: '2028-02-29', slots: [] });
  fetchMock.mock.mockImplementation(async () => new Response('', { status: 500 }));
  await assert.rejects(fetchToday, /HTTP: 500/);
  await assert.rejects(() => fetchSlots('2028-02-29'), /HTTP: 500/);
  fetchMock.mock.mockImplementation(async () => new Response('broken json'));
  await assert.rejects(fetchToday, SyntaxError);
  fetchMock.mock.mockImplementation(async () => { throw new TypeError('Network error'); });
  await assert.rejects(fetchToday, /Network/);
  fetchMock.mock.mockImplementation(async () => new Response(JSON.stringify({ today: '2027-02-29' })));
  await assert.rejects(fetchToday, /дата/);
  fetchMock.mock.mockImplementation(async () => new Response(JSON.stringify({ date: '2028-02-29', slots: [{ time: '10:00', available: 'yes' }] })));
  await assert.rejects(() => fetchSlots('2028-02-29'), /слоты/);
});
