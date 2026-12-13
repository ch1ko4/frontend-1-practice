import React from 'react';

function TimeSlots({ slots, selectedTime, onTimeClick }) {
  return (
    <section className="card time-card" aria-labelledby="time-title">
      <h2 id="time-title">Доступное время</h2>
      <div className="time-grid" data-time-grid aria-live="polite">
        {slots.map((slot) => {
          const selected = slot.time === selectedTime;

          return (
            <button
              type="button"
              className={selected ? 'time-slot is-selected' : 'time-slot'}
              data-time={slot.time}
              disabled={slot.isOccupied}
              aria-pressed={selected}
              onClick={() => onTimeClick(slot.time)}
              key={slot.time}
            >
              {slot.isOccupied ? (
                <>
                  <span>{slot.time}</span>
                  <small>Занято</small>
                </>
              ) : slot.time}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default TimeSlots;
