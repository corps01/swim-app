# Cladd Migration Report

Date: 2026-12-15

## Scope

Executed Tasks 1–7 from the pasted Cladd migration plan in order. Ionic UI components were not added. Existing routing, Capacitor integration, API payloads, and scheduling behavior were preserved.

## Dependency decisions

- `@cladd-ui/react`: `0.19.0`
- `tailwindcss`: `4.3.5`
- `@tailwindcss/postcss`: `4.3.5`
- `react-day-picker`: `10.0.3`
- Browser floor supplied during the task: iOS/iPadOS 16.4+, Android WebView 111+ on Android 7/API 24+, and desktop Chrome 111+.

## Completed work

### Task 1 — Version and browser-floor verification

Queried npm metadata for Cladd, Tailwind 4, and the Tailwind PostCSS plugin. The first attempt failed with `ENOTFOUND`; the same commands were retried successfully with network access. Cladd 0.19.0 requires React and React DOM 19+ and optionally accepts `react-day-picker` 10+.

### Task 2 — Tailwind pipeline migration

- Replaced the Tailwind 3 PostCSS setup with `@tailwindcss/postcss`.
- Removed Autoprefixer from the pipeline and dev dependencies because it was only used there.
- Replaced the three Tailwind directives with Tailwind 4 imports and the existing config reference.
- Preserved local styles, safe-area behavior, and the 44px control floor.

### Task 3 — Cladd activation

- Added Cladd CSS after the Tailwind import.
- Wrapped the existing application subtree in `CladdProvider theme="light"` so the current light appearance remains the default.

### Task 4 — Button pilot

On Instructor → Course types, migrated Add/Save, Cancel, and Retry to Cladd Button. Primary actions use `solid-fill`; secondary actions use `solid`. Existing callbacks, disabled states, labels, button types, and busy behavior remain intact. Edit and Remove stayed on the existing primitive for separate review.

### Task 5 — Input pilot

Migrated only the Course type name field to Cladd Input. The field retains its label association, required constraint, placeholder, 80-character limit, controlled state, native blur validation, and inline required feedback.

### Task 6 — Date picker pilot

Replaced the BUDS report date input with the controlled Cladd DatePicker. The existing `YYYY-MM-DD` state and export payload remain unchanged. Date conversion uses local calendar parts rather than UTC ISO conversion. No date bounds were added because the original field had none.

### Task 7 — Session dialog pilot

Replaced the custom session-change overlay with the controlled Cladd Dialog. Preserved the time/cancel radio group, native time inputs, notes, save/restore operations, errors, busy guards, and custom footer actions. Escape and backdrop closing are disabled while busy. The dialog portals to `#root`, while the actual calendar shell is inerted through `body > #root > div:first-child`; cleanup waits for Cladd’s `onClosed` lifecycle.

## Files changed

- `package.json`
- `package-lock.json`
- `postcss.config.js`
- `src/index.css`
- `src/main.tsx`
- `src/pages/instructor/InstructorCourseTypesPage.tsx`
- `src/components/instructor/BudsReportExportCard.tsx`
- `src/components/instructor/calendar/SessionDateChangeDialog.tsx`

## Validation

- `npm run build` completed successfully after Tasks 2, 3, 4, 5, 6, and 7.
- `npm run lint` completed after Tasks 4, 5, 6, and 7 with warnings only.
- `npm view` metadata checks completed after the network retry.
- `react-day-picker` version discovery completed successfully.
- No UI tests, E2E tests, browser automation, screenshot tooling, publishing, or deployment were run.

## Remaining observations

- Builds emit CSS `@import` ordering warnings involving the Tailwind/Cladd stylesheet pipeline.
- Lint emits existing warnings across the repository, including the modified course-types page’s existing effect warning.
- npm reports 9 audit findings; no audit remediation was performed.
- Capacitor CLI retains existing transitive Ionic CLI helper packages in the lockfile. No Ionic UI dependency was added.
- iPhone, desktop Chrome, responsive, keyboard, touch, focus, and native-device visual gates were waived by the user and remain unverified.
