import { parseDate } from './utils/calendar.js';

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Ошибка HTTP: ${response.status}`);
  }
  // Сетевые ошибки и ошибки JSON также попадут в catch вызывающего эффекта.
  return response.json();
}

export async function fetchToday() {
  const data = await fetchJson('/api/today');
  parseDate(data.today);
  return data.today;
}

export async function fetchSlots(date) {
  parseDate(date);
  const data = await fetchJson(`/api/slots?date=${encodeURIComponent(date)}`);
  parseDate(data.date);
  if (!Array.isArray(data.slots) || data.slots.some((slot) => (
    !slot || typeof slot.time !== 'string'
    || !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time)
    || typeof slot.available !== 'boolean'
  )) || new Set(data.slots.map((slot) => slot.time)).size !== data.slots.length) {
    throw new Error('Сервер вернул некорректные слоты');
  }
  return data;
}
