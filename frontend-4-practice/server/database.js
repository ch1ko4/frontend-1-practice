// Дата определяется сервером по московскому календарю, без даты браузера.
export const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Moscow',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

const times = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];

// Те же два набора, что в задании №3, в серверном формате available.
export const oddDaySlots = times.map((time) => ({
  time,
  available: !['11:00', '14:00'].includes(time),
}));

export const evenDaySlots = times.map((time) => ({
  time,
  available: !['12:00', '15:00'].includes(time),
}));
