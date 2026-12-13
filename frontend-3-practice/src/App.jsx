import React, { useState } from 'react';
import BottomPanel from './components/BottomPanel.jsx';
import Calendar from './components/Calendar.jsx';
import Footer from './components/Footer.jsx';
import Header from './components/Header.jsx';
import StepIndicator from './components/StepIndicator.jsx';
import TimeSlots from './components/TimeSlots.jsx';
import { changeMonth, getSlotsForDate, normalizeDate } from './utils/calendar.js';

const initialDate = normalizeDate(new Date());

function App() {
  // Пять отдельных состояний соответствуют требованиям практического задания.
  const [currentMonth, setCurrentMonth] = useState(initialDate.getMonth());
  const [currentYear, setCurrentYear] = useState(initialDate.getFullYear());
  const [selectedDay, setSelectedDay] = useState(initialDate);
  const [selectedTime, setSelectedTime] = useState(null);
  const [slots, setSlots] = useState(() => getSlotsForDate(initialDate));

  function handleDayClick(date) {
    setSelectedDay(date);
    setSlots(getSlotsForDate(date));
    setSelectedTime(null);
  }

  function handleTimeClick(time) {
    const selectedSlot = slots.find((slot) => slot.time === time);
    if (selectedSlot && !selectedSlot.isOccupied) {
      setSelectedTime(time);
    }
  }

  function handleMonthChange(offset) {
    const nextMonth = changeMonth(currentYear, currentMonth, offset);
    setCurrentMonth(nextMonth.month);
    setCurrentYear(nextMonth.year);
  }

  function handleBackClick() {
    if (window.history.length > 1) {
      window.history.back();
    }
  }

  return (
    <>
      <Header />
      <StepIndicator />

      <main className="booking-main">
        <div className="container">
          <div className="title-row">
            <button
              className="back-link"
              type="button"
              aria-label="Вернуться на предыдущий этап"
              onClick={handleBackClick}
            >
              ←
            </button>
            <h1>Выберите дату и время</h1>
          </div>

          <div className="booking-grid">
            <Calendar
              currentMonth={currentMonth}
              currentYear={currentYear}
              selectedDay={selectedDay}
              onDayClick={handleDayClick}
              onPreviousMonth={() => handleMonthChange(-1)}
              onNextMonth={() => handleMonthChange(1)}
            />
            <TimeSlots
              slots={slots}
              selectedTime={selectedTime}
              onTimeClick={handleTimeClick}
            />
          </div>

          <BottomPanel selectedDay={selectedDay} selectedTime={selectedTime} />
        </div>
      </main>

      <Footer />
    </>
  );
}

export default App;
