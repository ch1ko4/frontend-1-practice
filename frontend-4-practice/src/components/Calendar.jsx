import React from 'react';
import { MONTH_NAMES, WEEKDAY_SHORT_NAMES } from '../data/booking.js';
import {
  buildCalendarGrid,
  isDateSelectable,
  isSameDate,
} from '../utils/calendar.js';

function Calendar({
  currentMonth,
  currentYear,
  selectedDay,
  today,
  onDayClick,
  onPreviousMonth,
  onNextMonth,
}) {
  const calendarDays = buildCalendarGrid(currentYear, currentMonth);
  const calendarTitle = `${MONTH_NAMES[currentMonth]} ${currentYear}`;

  return (
    <section className="card calendar-card" aria-labelledby="calendar-title">
      <div className="card-heading">
        <h2 id="calendar-title" data-calendar-title>{calendarTitle}</h2>
        <div className="month-controls" aria-label="Навигация по месяцам">
          <button type="button" data-previous-month aria-label="Предыдущий месяц" onClick={onPreviousMonth}>‹</button>
          <button type="button" data-next-month aria-label="Следующий месяц" onClick={onNextMonth}>›</button>
        </div>
      </div>

      <div className="calendar" aria-label={calendarTitle}>
        {WEEKDAY_SHORT_NAMES.map((weekday) => (
          <span className="weekday" key={weekday}>{weekday}</span>
        ))}

        <div className="calendar-days">
          {calendarDays.map((cell, index) => {
            if (!cell.isCurrentMonth) {
              return <span className="day is-muted" aria-hidden="true" key={index}>{cell.day}</span>;
            }

            const selectable = isDateSelectable(cell.date, today);
            const selected = isSameDate(cell.date, selectedDay);
            const className = selected
              ? 'day is-selected'
              : selectable ? 'day' : 'day is-disabled';

            return (
              <button
                type="button"
                className={className}
                data-day={cell.day}
                disabled={!selectable}
                aria-pressed={selected}
                onClick={() => onDayClick(cell.date)}
                key={index}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Calendar;
