import React from 'react';

const steps = ['Мастер', 'Услуги', 'Дата и время', 'Контакты', 'Подтверждение'];

function StepIndicator() {
  return (
    <nav className="booking-progress" aria-label="Этапы записи">
      <ol className="progress-list container">
        {steps.map((step, index) => {
          const isActive = index === 2;

          return (
            <li
              className={isActive ? 'is-active' : ''}
              aria-current={isActive ? 'step' : undefined}
              key={step}
            >
              <span className="step-number">{index + 1}</span>
              <span>{step}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default StepIndicator;
