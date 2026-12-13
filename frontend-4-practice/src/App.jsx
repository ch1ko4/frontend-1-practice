import React, { useEffect, useState } from 'react';
import BottomPanel from './components/BottomPanel.jsx';
import Calendar from './components/Calendar.jsx';
import Footer from './components/Footer.jsx';
import Header from './components/Header.jsx';
import StepIndicator from './components/StepIndicator.jsx';
import TimeSlots from './components/TimeSlots.jsx';
import { fetchSlots, fetchToday } from './api.js';
import { changeMonth, formatDate, isDateSelectable, isSameDate, parseDate } from './utils/calendar.js';

function App() {
  const [currentMonth, setCurrentMonth] = useState(null);
  const [currentYear, setCurrentYear] = useState(null);
  // Полная выбранная дата сохраняется при просмотре другого месяца.
  const [selectedDay, setSelectedDay] = useState(null);
  const [selectedTime, setSelectedTime] = useState(null);
  const [slots, setSlots] = useState([]);
  const [today, setToday] = useState(null);
  const [loadingToday, setLoadingToday] = useState(true);
  const [errorToday, setErrorToday] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [errorSlots, setErrorSlots] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadToday() {
      setLoadingToday(true);
      setErrorToday(null);
      try {
        const date = parseDate(await fetchToday());
        if (!active) return;
        setToday(date);
        setCurrentMonth(date.getMonth());
        setCurrentYear(date.getFullYear());
        setSelectedDay(date);
        setLoadingSlots(true);
      } catch {
        if (active) {
          setErrorToday('Не удалось загрузить текущую дату. Попробуйте обновить страницу.');
        }
      } finally {
        if (active) setLoadingToday(false);
      }
    }

    loadToday();
    // В том числе игнорируем результат первого запуска эффекта в StrictMode.
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedDay) return;
    let active = true;
    const requestedDate = formatDate(selectedDay);

    async function loadSlots() {
      setLoadingSlots(true);
      setErrorSlots(null);
      setSlots([]);
      try {
        const data = await fetchSlots(requestedDate);
        if (!active) return;
        if (data.date !== requestedDate) throw new Error('Дата ответа не совпадает с запросом');
        setSlots(data.slots);
      } catch {
        if (active) {
          setErrorSlots('Не удалось загрузить доступное время. Попробуйте выбрать другой день.');
        }
      } finally {
        if (active) setLoadingSlots(false);
      }
    }

    loadSlots();
    // Каждый запуск имеет свой флаг: это защищает и последовательность A → B → A.
    return () => { active = false; };
  }, [selectedDay]);

  function handleDayClick(date) {
    if (!today || !isDateSelectable(date, today) || isSameDate(date, selectedDay)) return;
    setSelectedDay(date);
    setSelectedTime(null);
    // Сразу скрываем старые слоты, сам HTTP-запрос выполняется только в эффекте.
    setSlots([]);
    setLoadingSlots(true);
    setErrorSlots(null);
  }

  function handleTimeClick(time) {
    const selectedSlot = slots.find((slot) => slot.time === time);
    if (!loadingSlots && !errorSlots && selectedSlot?.available) {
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

          {loadingToday ? (
            <p className="request-message" role="status">Загрузка...</p>
          ) : errorToday ? (
            <p className="request-message" role="alert">{errorToday}</p>
          ) : (
            <>
              <div className="booking-grid">
                <Calendar
                  currentMonth={currentMonth}
                  currentYear={currentYear}
                  selectedDay={selectedDay}
                  today={today}
                  onDayClick={handleDayClick}
                  onPreviousMonth={() => handleMonthChange(-1)}
                  onNextMonth={() => handleMonthChange(1)}
                />
                <TimeSlots
                  slots={slots}
                  selectedTime={selectedTime}
                  onTimeClick={handleTimeClick}
                  loading={loadingSlots}
                  error={errorSlots}
                />
              </div>

              <BottomPanel selectedDay={selectedDay} selectedTime={selectedTime} />
            </>
          )}
        </div>
      </main>

      <Footer />
    </>
  );
}

export default App;
