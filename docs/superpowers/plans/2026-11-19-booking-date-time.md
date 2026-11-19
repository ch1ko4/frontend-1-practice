# Booking Date and Time Implementation Plan

> **For agentic workers:** Implement this plan task-by-task, keeping the interaction tests green.

**Goal:** Build a faithful, responsive version of the supplied barbershop date-and-time booking screen.

**Architecture:** Static semantic HTML and CSS provide the complete layout. A small dependency-free JavaScript module owns date/time selection state and updates the confirmation text.

**Tech Stack:** HTML5, CSS3 (Grid/Flexbox), vanilla JavaScript, Node.js built-in test runner.

**Spec:** `docs/superpowers/specs/2026-11-19-booking-date-time-design.md`

## Global Constraints

- Use `index.html` and `styles.css` and avoid layout tables.
- Match the screenshot and keep extra visible UI out of the page.
- Disabled slots cannot be selected.
- Use responsive layout and interactive hover/focus states.

## Review Focus

- Clicking a disabled slot must preserve the current selection.
- Clicking an available slot must update the selected time.
- Clicking an available date must update the chosen date.
- Default state must remain June 6 at 12:00.
- Mobile layout must not overflow horizontally.

### Task 1: Selection behavior

**Files:** Create `tests/booking-state.test.js`, `script.js`, and `package.json`.

- [ ] Write tests for default state, available selection, and disabled-slot rejection.
- [ ] Run the tests and confirm they fail because the module is missing.
- [ ] Implement the minimal pure state helpers and DOM bindings.
- [ ] Run the complete test suite and confirm it passes.

### Task 2: Page structure and styling

**Files:** Create `index.html`, `styles.css`, and update `README.md`.

- [ ] Add semantic header, progress steps, booking controls, confirmation panel, and footer.
- [ ] Add desktop and mobile styling matching the supplied screenshot.
- [ ] Validate the page in a browser at desktop and mobile widths.
- [ ] Correct visible differences and verify keyboard/hover/disabled states.

