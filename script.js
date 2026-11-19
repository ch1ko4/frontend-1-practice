(function () {
  'use strict';

  function createBookingState() {
    return { date: 6, time: '12:00' };
  }

  function selectDate(state, date) {
    return { ...state, date };
  }

  function selectTime(state, time, disabled) {
    return disabled ? state : { ...state, time };
  }

  function formatBookingSummary(state) {
    return `Выбранные дата и время: ${state.date} июня ${state.time}`;
  }

  function bindBookingControls(doc, onContinue, onBack) {
    let state = createBookingState();
    const summary = doc.querySelector('[data-booking-summary]');
    const nextButton = doc.querySelector('[data-next]');
    const backButton = doc.querySelector('[data-back]');
    const dates = Array.from(doc.querySelectorAll('[data-date]'));
    const times = Array.from(doc.querySelectorAll('[data-time]'));
    const continueBooking = onContinue || ((booking) => {
      window.alert(`Запись выбрана: ${booking.date} июня, ${booking.time}`);
    });
    const returnToPreviousStep = onBack || (() => {
      if (window.history.length > 1) window.history.back();
    });

    function render() {
      dates.forEach((button) => {
        const selected = Number(button.dataset.date) === state.date;
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });

      times.forEach((button) => {
        const selected = button.dataset.time === state.time;
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });

      if (summary) summary.textContent = formatBookingSummary(state);
    }

    dates.forEach((button) => {
      button.addEventListener('click', () => {
        state = selectDate(state, Number(button.dataset.date));
        render();
      });
    });

    times.forEach((button) => {
      button.addEventListener('click', () => {
        state = selectTime(state, button.dataset.time, button.disabled);
        render();
      });
    });

    if (nextButton) {
      nextButton.addEventListener('click', () => continueBooking({ ...state }));
    }

    if (backButton) {
      backButton.addEventListener('click', returnToPreviousStep);
    }

    render();
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      bindBookingControls,
      createBookingState,
      selectDate,
      selectTime,
      formatBookingSummary,
    };
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => bindBookingControls(document));
  }
})();
