# Dynamic Booking Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build assignment 2 as a self-contained, dynamic vanilla-JavaScript booking calendar while preserving assignment 1 unchanged.

**Architecture:** Copy the existing page shell and styles into `frontend-2-practice`, then replace fixed booking markup with render targets. A single browser script owns the required state, pure calendar/date helpers, render functions, and event handlers; Node's built-in test runner verifies the pure logic and DOM behavior.

**Tech Stack:** HTML5, CSS3, vanilla JavaScript, Node.js built-in test runner.

**Spec:** `frontend-2-practice/docs/superpowers/specs/2026-11-19-dynamic-booking-calendar-design.md`

## Global Constraints

- Do not modify assignment 1 files.
- Use no framework or runtime dependency.
- Use the real current date through `new Date()`.
- Preserve the existing visual design and responsive behavior.
- Keep the required state fields and required function names.
- Load `script.js` at the end of `body`.

## Review Focus

- A Sunday-starting or leap-year month must produce the correct Monday-first grid.
- Navigation across December/January must update both month and year.
- A date before today must remain disabled even when it appears in the current month.
- Changing the date must clear the previously chosen time.
- A fully occupied date must not become the automatic initial selection.

---

### Task 1: Pure calendar and availability model

**Files:**
- Create: `frontend-2-practice/tests/calendar.test.js`
- Create: `frontend-2-practice/script.js`
- Create: `frontend-2-practice/package.json`

**Interfaces:**
- Produces: `buildCalendarGrid(year, month)`, `compareDates(a, b)`, `isDateSelectable(date, today, slots)`, `getSlotsForDate(date)`, `findFirstAvailableDate(fromDate)`.

- [ ] Write tests with literal expectations for Monday-first grids, leap years, date comparison, past-date rejection, occupied slots, first available selection, and year-boundary navigation helpers.
- [ ] Run `node --test frontend-2-practice/tests/calendar.test.js` and confirm failure because the module is missing.
- [ ] Implement the minimal pure logic and CommonJS test exports in `frontend-2-practice/script.js`.
- [ ] Run the focused test and confirm all assertions pass.

### Task 2: Dynamic booking UI

**Files:**
- Create: `frontend-2-practice/index.html`
- Create: `frontend-2-practice/styles.css`
- Modify: `frontend-2-practice/script.js`
- Modify: `frontend-2-practice/tests/calendar.test.js`

**Interfaces:**
- Consumes: pure helpers from Task 1.
- Produces: required `state`, `renderCalendar()`, `renderTimeSlots()`, `updateBottomBar()`, `onDayClick()`, `onTimeSlotClick()`, `setupMonthNavigation()`, and `init()`.

- [ ] Add failing DOM tests for initial selection, date selection/time reset, occupied-slot rejection, bottom-bar formatting, continue-button state, and month navigation.
- [ ] Run the focused test and confirm each new test fails for the missing UI behavior.
- [ ] Copy the assignment 1 HTML/CSS, replace fixed controls with render targets, and implement minimal rendering and event handling.
- [ ] Run the full test suite and confirm all tests pass.

### Task 3: Documentation and browser verification

**Files:**
- Create: `frontend-2-practice/README.md`
- Modify: `frontend-2-practice/styles.css` only for behavior-specific disabled/status states or verified responsive defects.

**Interfaces:**
- Consumes: completed static project from Tasks 1-2.
- Produces: launch instructions, feature list, and tested submission artifact.

- [ ] Document direct-file and local-server launch, test command, implemented features, and GitHub publishing steps.
- [ ] Run JavaScript syntax checks and the full Node test suite.
- [ ] Verify desktop and mobile layouts and interactions in a browser, including month/year boundaries and reload behavior.
- [ ] Inspect `git diff`, confirm assignment 1 files are unchanged, and stop before commit/push for user confirmation.
