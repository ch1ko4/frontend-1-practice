import React from 'react';

function Header() {
  return (
    <header className="site-header">
      <div className="header-inner container">
        <a className="logo" href="#" aria-label="На главную">LOGO</a>
        <nav className="main-nav" aria-label="Основная навигация">
          <a aria-disabled="true">Услуги</a>
          <a aria-disabled="true">Галерея</a>
          <a aria-disabled="true">Команда</a>
          <a aria-disabled="true">Отзывы</a>
          <a href="#contacts">Контакты</a>
        </nav>
      </div>
    </header>
  );
}

export default Header;
