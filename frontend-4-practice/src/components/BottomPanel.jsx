import React from 'react';
import { formatSelection } from '../utils/calendar.js';

function BottomPanel({ selectedDay, selectedTime }) {
  return (
    <section className="booking-summary" aria-label="Подтверждение выбранного времени">
      <p data-booking-summary aria-live="polite">
        Выбранные дата и время: {formatSelection(selectedDay, selectedTime)}
      </p>
      <button className="next-button" type="button" data-next disabled={!selectedTime}>
        Далее
      </button>
    </section>
  );
}

export default BottomPanel;
