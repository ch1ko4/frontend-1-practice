import React from 'react';

function Footer() {
  return (
    <footer className="site-footer" id="contacts">
      <div className="footer-inner container">
        <section className="footer-about">
          <a className="logo footer-logo" href="#" aria-label="На главную">LOGO</a>
          <p>Дружелюбное описание услуг</p>
        </section>
        <section className="footer-contacts">
          <h2>КОНТАКТЫ</h2>
          <address>
            <p>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M12 21s6-5.3 6-11a6 6 0 1 0-12 0c0 5.7 6 11 6 11Z" />
                <circle cx="12" cy="10" r="2" />
              </svg>
              ул. Садовая, 15, Москва
            </p>
            <a href="tel:+74951234567">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M7.2 3.8 9.7 7l-1.8 2.1c1 2.1 2.8 3.9 5 5l2.1-1.8 3.2 2.5c.4.3.5.8.3 1.2l-1 2.5c-.2.4-.6.7-1.1.7C9 18.7 5.3 15 4.8 7.6c0-.5.3-.9.7-1.1l2.5-1c.4-.2.9-.1 1.2.3Z" />
              </svg>
              +7 (495) 123-45-67
            </a>
          </address>
        </section>
        <section className="footer-hours">
          <h2>РЕЖИМ РАБОТЫ</h2>
          <p>Пн–Пт: 9:00 – 21:00<br />Сб–Вс: 10:00 – 19:00</p>
        </section>
      </div>
      <div className="footer-bottom container">
        <small>© 2026. Все права защищены.</small>
        <a aria-disabled="true">Политика конфиденциальности</a>
      </div>
    </footer>
  );
}

export default Footer;
