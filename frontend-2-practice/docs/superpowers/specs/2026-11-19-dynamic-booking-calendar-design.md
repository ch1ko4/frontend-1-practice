# Dynamic Booking Calendar Design

## Intent

Create assignment 2 as an independent copy of assignment 1 inside `frontend-2-practice`. Preserve the existing visual design while replacing the fixed June 2025 demo data with a dynamic, accessible booking calendar driven by the user's current local date.

## Goals

- Keep the header, footer, cards, spacing, colors, typography, hover states, and responsive layout from assignment 1.
- Render correct Monday-first calendar grids for any month and year.
- Automatically select the first available date on or after today and show date-specific slots.
- Prevent selection of past dates and occupied time slots.
- Reset the time whenever the selected date changes, then update the bottom bar without reloading.
- Make the continue button available only after both a date and an available time are selected.

## Non-goals

- No backend, persistence, authentication, or real appointment submission.
- No frameworks or third-party runtime dependencies.
- No redesign of assignment 1 and no changes to its files.

## Constraints

- Use native JavaScript, DOM APIs, `querySelector`, `addEventListener`, and `innerHTML`.
- Keep the required `state` fields: `currentMonth`, `currentYear`, `selectedDay`, `selectedTime`, and `slots`.
- Provide the required functions and handlers named in the assignment.
- Load `script.js` at the end of `body`.
- Keep occupied slots deterministic per date so behavior is testable and visibly changes between dates.

## Approach

Use one dependency-free script with pure date helpers at the top and DOM rendering below. Export pure helpers through `module.exports` only when running under Node so the same browser script can be tested with the built-in Node test runner. Keep the copied HTML as the visual shell, replacing only the calendar and time-grid contents with render targets and adding disabled/status behavior to the continue button.

Alternatives considered: retaining the static HTML and attaching listeners would not support arbitrary months; splitting the application into ES modules would complicate opening `index.html` directly and is unnecessary for this exercise. The single-script approach best fits the assignment and the existing project.

