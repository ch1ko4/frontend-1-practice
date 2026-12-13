import React from 'react';

function TimeSlots({ slots, selectedTime, onTimeClick, loading, error }) {
  return (
    <section className="card time-card" aria-labelledby="time-title">
      <h2 id="time-title">Доступное время</h2>
      <div className="time-grid" data-time-grid aria-live="polite" aria-busy={loading}>
        {loading && <p className="request-message">Загрузка слотов...</p>}
        {!loading && error && <p className="request-message" role="alert">{error}</p>}
        {!loading && !error && slots.length === 0 && (
          <p className="request-message">Нет доступного времени.</p>
        )}
        {!loading && !error && slots.map((slot) => (
          <button
            type="button"
            className={slot.time === selectedTime ? 'time-slot is-selected' : 'time-slot'}
            data-time={slot.time}
            disabled={!slot.available}
            aria-pressed={slot.time === selectedTime}
            onClick={() => onTimeClick(slot.time)}
            key={slot.time}
          >
            {!slot.available ? (
              <>
                <span>{slot.time}</span>
                <small>Занято</small>
              </>
            ) : slot.time}
          </button>
        ))}
      </div>
    </section>
  );
}

export default TimeSlots;
