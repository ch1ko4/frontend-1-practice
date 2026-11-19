(function () {
  'use strict';

  // Данные и константы
  const MONTH_NAMES = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
  ];
  const MONTH_NAMES_GENITIVE = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
  ];
  const WEEKDAY_NAMES = [
    'Воскресенье', 'Понедельник', 'Вторник', 'Среда',
    'Четверг', 'Пятница', 'Суббота',
  ];
  const TIME_VALUES = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Состояние приложения
  const state = {
    currentMonth: today.getMonth(),
    currentYear: today.getFullYear(),
    selectedDay: null,
    selectedTime: null,
    slots: [],
  };

  // Чистые функции
  function buildCalendarGrid(year, month) {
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
        year: date.getFullYear(),
        month: date.getMonth(),
        day: date.getDate(),
        isCurrentMonth: date.getFullYear() === year && date.getMonth() === month,
      };
    });
  }

  function compareDates(firstDate, secondDate) {
    const first = new Date(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate()).getTime();
    const second = new Date(secondDate.getFullYear(), secondDate.getMonth(), secondDate.getDate()).getTime();
    return first === second ? 0 : first < second ? -1 : 1;
  }

  function isDateSelectable(date, currentDate, slots) {
    return compareDates(date, currentDate) >= 0 && slots.some((slot) => !slot.isOccupied);
  }

  function getSlotsForDate(date) {
    const occupiedTimes = date.getDate() % 2 === 0
      ? new Set(['12:00', '15:00'])
      : new Set(['11:00', '14:00']);

    return TIME_VALUES.map((time) => ({
      time,
      isOccupied: occupiedTimes.has(time),
    }));
  }

  function findFirstAvailableDate(fromDate, slotProvider = getSlotsForDate) {
    const candidate = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());

    for (let offset = 0; offset < 366; offset += 1) {
      const slots = slotProvider(candidate);
      if (isDateSelectable(candidate, fromDate, slots)) return new Date(candidate);
      candidate.setDate(candidate.getDate() + 1);
    }

    return null;
  }

  function changeMonth(year, month, offset) {
    const date = new Date(year, month + offset, 1);
    return { year: date.getFullYear(), month: date.getMonth() };
  }

  function formatSelection(date, time) {
    const dateText = `${WEEKDAY_NAMES[date.getDay()]}, ${date.getDate()} ${MONTH_NAMES_GENITIVE[date.getMonth()]} ${date.getFullYear()} года`;
    return `${dateText} — ${time || 'время не выбрано'}`;
  }

  function createInitialState(currentDate = today) {
    const selectedDate = findFirstAvailableDate(currentDate);
    return {
      currentMonth: selectedDate.getMonth(),
      currentYear: selectedDate.getFullYear(),
      selectedDay: selectedDate.getDate(),
      selectedMonth: selectedDate.getMonth(),
      selectedYear: selectedDate.getFullYear(),
      selectedTime: null,
      slots: getSlotsForDate(selectedDate),
    };
  }

  function selectDay(currentState, day, currentDate = today) {
    const isAlreadySelected = day === currentState.selectedDay
      && currentState.currentMonth === currentState.selectedMonth
      && currentState.currentYear === currentState.selectedYear;
    if (isAlreadySelected) return currentState;

    const date = new Date(currentState.currentYear, currentState.currentMonth, day);
    const slots = getSlotsForDate(date);
    if (!isDateSelectable(date, currentDate, slots)) return currentState;

    return {
      ...currentState,
      selectedDay: day,
      selectedMonth: currentState.currentMonth,
      selectedYear: currentState.currentYear,
      selectedTime: null,
      slots,
    };
  }

  function selectTime(currentState, time) {
    const slot = currentState.slots.find((item) => item.time === time);
    if (!slot || slot.isOccupied) return currentState;
    return { ...currentState, selectedTime: time };
  }

  function navigateMonth(currentState, offset) {
    const nextMonth = changeMonth(currentState.currentYear, currentState.currentMonth, offset);
    return {
      ...currentState,
      currentMonth: nextMonth.month,
      currentYear: nextMonth.year,
    };
  }

  function buildCalendarMarkup(currentState, currentDate = today) {
    return buildCalendarGrid(currentState.currentYear, currentState.currentMonth)
      .map((cell) => {
        if (!cell.isCurrentMonth) {
          return `<span class="day is-muted" aria-hidden="true">${cell.day}</span>`;
        }

        const slots = getSlotsForDate(cell.date);
        const selectable = isDateSelectable(cell.date, currentDate, slots);
        const selected = cell.day === currentState.selectedDay
          && cell.month === currentState.selectedMonth
          && cell.year === currentState.selectedYear;
        const className = selected ? 'day is-selected' : selectable ? 'day' : 'day is-disabled';
        const disabled = selectable ? '' : ' disabled';

        return `<button type="button" data-day="${cell.day}"${disabled} class="${className}" aria-pressed="${selected}">${cell.day}</button>`;
      })
      .join('');
  }

  function buildTimeSlotsMarkup(slots, selectedTime) {
    return slots.map((slot) => {
      const selected = slot.time === selectedTime;
      const className = selected ? 'time-slot is-selected' : 'time-slot';
      const disabled = slot.isOccupied ? ' disabled' : '';
      const content = slot.isOccupied
        ? `<span>${slot.time}</span><small>Занято</small>`
        : slot.time;

      return `<button type="button" data-time="${slot.time}"${disabled} class="${className}" aria-pressed="${selected}">${content}</button>`;
    }).join('');
  }

  function getSelectedDate(currentState = state) {
    return new Date(
      currentState.selectedYear,
      currentState.selectedMonth,
      currentState.selectedDay,
    );
  }

  // Отрисовка календаря
  function renderCalendar() {
    const title = document.querySelector('[data-calendar-title]');
    const calendar = document.querySelector('[data-calendar]');
    if (!title || !calendar) return;

    title.textContent = `${MONTH_NAMES[state.currentMonth]} ${state.currentYear}`;
    calendar.setAttribute('aria-label', `${MONTH_NAMES[state.currentMonth]} ${state.currentYear}`);
    calendar.innerHTML = buildCalendarMarkup(state, today);
    calendar.querySelectorAll('[data-day]').forEach((button) => {
      button.addEventListener('click', onDayClick);
    });
  }

  // Отрисовка временных слотов
  function renderTimeSlots() {
    const timeGrid = document.querySelector('[data-time-grid]');
    if (!timeGrid) return;

    timeGrid.innerHTML = buildTimeSlotsMarkup(state.slots, state.selectedTime);
    timeGrid.querySelectorAll('[data-time]').forEach((button) => {
      button.addEventListener('click', onTimeSlotClick);
    });
  }

  // Обновление нижней панели
  function updateBottomBar(confirmationText = '') {
    const summary = document.querySelector('[data-booking-summary]');
    const nextButton = document.querySelector('[data-next]');
    const selection = formatSelection(getSelectedDate(), state.selectedTime);

    if (summary) {
      summary.textContent = confirmationText || `Выбранные дата и время: ${selection}`;
    }
    if (nextButton) nextButton.disabled = !state.selectedTime;
  }

  // Обработчики событий
  function onDayClick(event) {
    const nextState = selectDay(state, Number(event.currentTarget.dataset.day), today);
    if (nextState === state) return;

    Object.assign(state, nextState);
    renderCalendar();
    renderTimeSlots();
    updateBottomBar();
  }

  function onTimeSlotClick(event) {
    const nextState = selectTime(state, event.currentTarget.dataset.time);
    if (nextState === state) return;

    Object.assign(state, nextState);
    renderTimeSlots();
    updateBottomBar();
  }

  function setupMonthNavigation() {
    const previousButton = document.querySelector('[data-previous-month]');
    const nextButton = document.querySelector('[data-next-month]');

    previousButton?.addEventListener('click', () => {
      Object.assign(state, navigateMonth(state, -1));
      renderCalendar();
    });
    nextButton?.addEventListener('click', () => {
      Object.assign(state, navigateMonth(state, 1));
      renderCalendar();
    });
  }

  function init() {
    Object.assign(state, createInitialState(today));
    renderCalendar();
    renderTimeSlots();
    updateBottomBar();
    setupMonthNavigation();

    document.querySelector('[data-next]')?.addEventListener('click', () => {
      const selection = formatSelection(getSelectedDate(), state.selectedTime);
      updateBottomBar(`Запись готова: ${selection}`);
    });
    document.querySelector('[data-back]')?.addEventListener('click', () => {
      if (window.history.length > 1) window.history.back();
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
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
      renderCalendar,
      renderTimeSlots,
      updateBottomBar,
      onDayClick,
      onTimeSlotClick,
      setupMonthNavigation,
      init,
      state,
    };
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', init);
  }
})();
