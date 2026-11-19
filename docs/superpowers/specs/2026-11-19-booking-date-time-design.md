# Booking date and time page design

## Intent

Reproduce the supplied barbershop booking mockup as a responsive, semantic page. The user must immediately understand that this is step three, choose June 6, 2025 and an available time, then continue.

## Constraints

- Use `index.html`, `styles.css`, and a small dependency-free `script.js`.
- Match the screenshot's restrained grayscale palette, spacing, card geometry, and hierarchy.
- Use Flexbox and CSS Grid; do not use tables for layout.
- Keep 11:00 and 13:00 disabled; initialize 12:00 as selected.
- Support keyboard focus, hover states, and a stacked mobile layout.

## Approach

Use semantic static HTML for the full booking UI, data attributes for interactive dates and time slots, CSS Grid for the calendar and slot layout, and a tiny state reducer plus DOM bindings for selection. This is preferable to a framework or generated calendar because the target is one fixed exercise screen and exact visual control matters more than extensibility.

