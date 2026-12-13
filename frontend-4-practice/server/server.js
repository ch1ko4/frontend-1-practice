import { evenDaySlots, oddDaySlots, today } from './database.js';

export const DELAY_MS = 650;

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export default function mockServer() {
  return {
    name: 'booking-mock-server',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url, 'http://localhost');
        if (!url.pathname.startsWith('/api/')) return next();

        setTimeout(() => {
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.setHeader('Cache-Control', 'no-store');

          let status = 200;
          let data;
          if (request.method !== 'GET') {
            status = 405;
            data = { error: 'Метод не поддерживается' };
          } else if (url.pathname === '/api/today') {
            data = { today };
          } else if (url.pathname === '/api/slots') {
            const date = url.searchParams.get('date');
            if (!isValidDate(date)) {
              status = 400;
              data = { error: 'Ожидается дата в формате YYYY-MM-DD' };
            } else {
              data = {
                date,
                slots: Number(date.slice(-2)) % 2 === 0 ? evenDaySlots : oddDaySlots,
              };
            }
          } else {
            status = 404;
            data = { error: 'Эндпоинт не найден' };
          }

          response.statusCode = status;
          response.end(JSON.stringify(data));
        }, DELAY_MS);
      });
    },
  };
}
