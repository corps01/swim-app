# Design Principles

How SplashPass screens should look and behave. The reference implementation is the instructor swimmer view:

- `src/pages/instructor/SwimmerDetail.tsx` — page shell (top bar, hero, context grid, tabs)
- `src/pages/instructor/swimmer/ActivityTab.tsx` — timeline
- `src/pages/instructor/swimmer/BudsHealthTab.tsx` — status banner, data rows
- `src/pages/instructor/swimmer/WaiversTab.tsx` — status list, progress bar
- `src/components/instructor/BudsReportExportCard.tsx` — segmented control, inline form
- `src/components/common/HealthNotesCard.tsx` — highlighted summary card
- `src/components/home/ParentHomeSwimmerCard.tsx` — list card (parent **Your swimmers** page)
- `src/pages/instructor/CourseDetail.tsx` — colorful course hero, tools row, two section cards
- `src/components/ui/StatusBadge.tsx`, `EmptyState.tsx`, `AlertMessage.tsx` — shared building blocks

When building or redesigning a view, copy the patterns below rather than inventing new ones.

---

## Principles

1. **Context first, then work.** Every detail screen reads top to bottom as: *who/what this is* (hero) → *the key facts at a glance* (context cards) → *the workspace* (tabs). The user should never lose sight of whose record they're in.
2. **Workspaces are routes, not pop-ups.** `Popup` is only for extra lists, filters, QR codes and small forms. Each tab or sub-view has its own URL (e.g. `/instructor/swimmers/:id/buds`), so back/forward, refresh, and shared links all work. Switching tabs keeps the header and doesn't refetch.
3. **One primary action per screen.** Keep it in the workspace header on desktop and allow a full-width action beside the task on mobile. Everything else is secondary, ghost, or a row tap. Repeated roster rows may repeat the same operational action.
4. **The app tabs never disappear.** Every screen, including detail screens, renders inside its role shell (`InstructorShell` / `ParentShell`) so the Today / Courses / Students / Payments / Account tabs stay visible, with the section the screen belongs to highlighted.
5. **Flat and calm.** Separate sections with spacing and surface color. Reserve borders for controls, meaningful boundaries, and subtle row dividers. Use color for status, highlights, and primary actions.
6. **Shape tells you what something is.** Big cards are `rounded-2xl`, blocks inside them `rounded-xl`, anything you press or type into `rounded-lg`. Fully round (`rounded-full`) is only for avatars, dots, and tiny pills — never cards, inputs, or rows.
7. **Status is color + word + icon.** Never color alone. Today's status gets a bold solid banner; history gets small soft badges.
8. **Be honest about state.** Unknown is not "fine": show a neutral state ("No check-in due") instead of a reassuring one ("Cleared"). Don't show buttons that don't work or that go somewhere unexpected — show plain text instead (e.g. "No phone on file").
9. **Every empty state says what to do next.** "No progress logged yet — Use Log progress after a session…", not just "Nothing here".
10. **Confirm in place.** Destructive actions turn into an inline **Keep / Remove** pair on the same card. No confirmation dialogs.
11. **Mobile first, then widen.** Single column on phones; grids and table columns appear from `sm`/`md` up. Hide affordances that are redundant on small screens (e.g. a "View" label when the whole row is tappable).
12. **Keep the brand moments.** Progress photos use `WavyImageFrame`, and one course's own page uses the colorful `CourseContextBanner` (accent gradient, drift waves, course-code badge) as their hero. Those stay playful; everything around them stays calm.

---

## Instructor profile pattern

Use the [Discover instructor profile](../src/pages/parent/discover/DiscoverProfile.tsx) as the reference for detail screens that combine information and an action, such as a Course overview or student profile.

### Surface and corner scale

| Level | Treatment | When to use it |
| --- | --- | --- |
| Page content | Inherit the shell surface | Keep headings, descriptions, and related lists on the page. |
| Main context | `rounded-3xl bg-surface-container-low p-card-padding` | Give the identity or summary header the largest shape. |
| Action group | `rounded-2xl bg-surface-container-low p-card-padding` | Group the primary task and its instructions, such as joining with a course code. |
| Nested surface | `rounded-xl` | Use when content needs its own background or clipping. Most related rows can sit directly on the parent surface. |
| Controls | Shared Button and Input styles, typically `rounded-lg` | Keep input boundaries, focus indicators, and at least 44px touch targets. |
| Small labels | `rounded-full` on a soft surface | Use for short tags such as specialties. Keep their appearance distinct from buttons. |

### Spacing and type scale

| Token | Size | Use |
| --- | --- | --- |
| `gap-stack-tight` | 8px | Related text, icons, chips, and fields within one group. |
| `gap-stack-base` | 16px | Items within a section. |
| `p-card-padding` | 20px | Inset for a tinted surface. |
| `gap-stack-loose`, `gap-gutter-desktop` | 24px | Separate major sections and desktop columns. |
| Text sizes | See [design_system.md](design_system.md#typography) | One scale for the whole app. |

### Applying it to another screen

1. Lead with identity and one line of context. Put the page's main task in a single tinted panel. Give supporting sections their own headings and breathing room.
2. Keep rows flat. For a dense list, use a light divider between rows, such as `divide-outline-variant/40`. Keep control borders where they help people recognize an input or see focus.
3. Start with one column. Split into a wider information column and a narrower action column at `lg` when the content has room. Keep the reading and tab order meaningful when stacked.
4. Use real actions and honestly label sample content. On the profile, Continue opens the existing enrollment flow and carries the selected student and course code.
5. Review the narrow layout, long names, keyboard focus, and empty and error states. The hierarchy should still read clearly at larger text sizes.

## Foundations

### Radius (stock Tailwind scale)

| Token | Size | Use for |
| --- | --- | --- |
| `rounded-2xl` | 16px | Major cards, banners, empty states, list containers |
| `rounded-xl` | 12px | Blocks inside a card (rows, notes, contact block), segmented-control tracks, alerts |
| `rounded-lg` | 8px | Buttons, inputs, date pickers, selects, segmented-control items, icon chips |
| `rounded-md` | 6px | Status badges |
| `rounded` | 4px | Progress bar track, tiny tags |
| `rounded-full` | — | Avatars, timeline dots, small pills only |

**Course containers are one step tighter:** course cards, course header banners, agenda session cards, and course cards inside other pages use `rounded-xl`; course rows and icon tiles inside them use `rounded-lg`.

### Color

| Role | Classes |
| --- | --- |
| Page background | `bg-surface text-slate-900` (#faf8ff, the app's original background, shared by every screen). Don't set `bg-slate-50` on page roots; `bg-slate-50` is for blocks inside cards. |
| Card surface | `bg-white border border-slate-100 shadow-sm` |
| Inner block / row | `bg-slate-50` (hover `bg-slate-100`) |
| Primary action | `bg-primary hover:bg-primary-hover text-white`, `rounded-lg`, at least 44px tall |
| Text field | `controlClass` from `src/components/ui/styles.ts` (white, outlined) |
| Links, active tab, accent text | `text-sky-800` (icons `text-slate-500`, icon chips `bg-sky-50`) |
| Body / secondary / tertiary text | `text-slate-900` / `text-slate-600` / `text-slate-500` |
| Positive | `emerald` (banner `bg-emerald-600`, badge `bg-emerald-100 text-emerald-800`) |
| Needs attention | `amber` (banner `bg-amber-400 text-amber-950`, badge `bg-amber-100 text-amber-900`) |
| Danger | `red` (banner `bg-red-600`, destructive button `bg-red-600 hover:bg-red-700`, alert: see `AlertMessage`) |
| Neutral / unknown | `bg-slate-700 text-white` (banner) |

> The rest of the app still uses the Material 3 tokens in `tailwind.config.js` (`surface-container-*`, `on-surface-variant`, `primary`, …). When a view is redesigned, move it to the palette above; don't mix both systems inside one screen.

### Typography

| Element | Classes |
| --- | --- |
| Page subject (hero name) | `text-2xl font-bold tracking-tight text-slate-900` |
| Section / tab heading | `text-lg font-bold text-slate-900` |
| Card heading | `font-bold text-slate-900` with a 20px icon |
| Row title | `font-semibold text-slate-900` (or `text-sky-800` when it links) |
| Body | `text-sm text-slate-600` |
| Meta / timestamps | `text-xs text-slate-500` |

**Product terms:** a course is the enrolled offering; its scheduled meetings are sessions. Use “session” / “sessions” for meeting times, duration, attendance, daily check-ins, reminders and makeup sessions. Keep “course” for enrollment, codes, pricing and course-level settings.

Copy is sentence case ("Recent intake logs", "Export BUDS report"). Uppercase is only for eyebrows and status badges.

### Spacing and layout

- Page width: `mx-auto max-w-5xl px-margin-screen`; top padding `pt-5`, bottom `pb-10` inside the content stack.
- Vertical rhythm: sections stack with `gap-4`.
- Card padding: hero `p-6`, regular cards `p-5`, inner blocks `p-4` or `px-4 py-3`.
- Two-up context cards: `grid grid-cols-1 gap-4 md:grid-cols-2`.

### Icons

`MaterialIcon` everywhere. Sizes: 16–18 inside buttons and badges, 20 in card headings and icon chips, 32 in status banners.

---

## Page anatomy

```text
┌──────────────────────────────────────────────────────────────┐
│ ◎ Today  Courses  [Swimmers]  Account                    (AB)│  role shell header (tabs)
├──────────────────────────────────────────────────────────────┤
│ ‹  Student details                                           │  AppPageHeading
│ ┌──────────────────────── Hero card ───────────────────────┐ │
│ │ (AB)  Ava Martínez                    ┌ Parent contact ┐ │ │
│ │       6 years old · Born Mar 4, 2020  │ Call │ Text    │ │ │
│ └──────────────────────────────────────────────────────────┘ │
│ ┌──── Active courses ────┐  ┌──── Health notes ───────────┐  │  context grid
│ │ ▢ Tadpoles  Mon 4 PM › │  │ ▌Peanut allergy…            │  │
│ └────────────────────────┘  └─────────────────────────────┘  │
│ [ Activity | BUDS & Health | Waivers ]                        │  segmented tabs
│                                                              │
│  Tab workspace (its own route)                               │
└──────────────────────────────────────────────────────────────┘
```

---

## Patterns

### Shell and page top bar

Only the full-width sticky header containing the title and back button uses `glass-bar` styling: a translucent surface, background blur, soft reflective edges, and opaque fallbacks. Title text and the separate plain back button have no glass capsule. Main navigation and selected tabs retain their original styling, with shadows removed from desktop/mobile navigation and the title header.

Role shells render the shared `AppPageHeading`: one compact row with a 44px circular back control and a left-aligned page title (20px on phones, 24px from `sm`). The heading shares the content column’s width and gutters; long titles wrap rather than truncate. No decorative stripe or separate back-link row.

```tsx
<InstructorShell activeTab="courses" onNavigate={onNavigate} instructorName={name}
  screenTitle="Course details" onBack={onBack} wideContent>
  <div className="flex flex-col px-margin-screen">
    {/* primary action, hero, context cards, workspace */}
  </div>
</InstructorShell>
```

- `activeTab` is the section the screen belongs to (course detail → `courses`, swimmer → `swimmers`, deck → `agenda`).
- **MUST** use the shell’s `screenTitle` / `onBack` instead of adding another back/title row. *Why: a single shared heading keeps navigation consistent and avoids duplicate controls.*
- Use `wideContent` when the screen has two-column grids.
- Use `goBack(fallback)` from `useAppPath` for the back action so it returns to the real previous screen.
- Fixed toasts sit at `bottom-24 md:bottom-8` so they clear the phone tab bar.

### Tools row (secondary actions)

Keep task navigation (Schedule, Forms, Share) in its existing URL-backed tabs. Show occasional commands such as Edit and settings as plain buttons, with destructive ones last and an inline Keep/Remove confirmation. *Why: every "…" menu held a single hidden action.*

**NEVER** use expand/collapse arrows. Show short content directly. **PREFER** the shared `Popup` for filters, long lists, QR codes and small forms: a bottom sheet on phones, centered from 640px. A control that opens filters shows when they are active. Pass a function as children when an action inside should close it. *Why: the user found that dropdown sections break the flow (2026-12-28).*

### Motion

- **MUST** animate only `transform`, `translate`, `scale` and `opacity`, inside the `prefers-reduced-motion: no-preference` block in `src/index.css`. *Why: the compositor can run these at 60fps, and people who turn motion off get none.*
- Add `stagger` to the element whose direct children are the cards. Each rises 16px over 240ms, 60ms apart, and later cards share the sixth delay so a list settles within 540ms.
- Buttons and `interactive-card` press to 0.97 and settle without overshoot. Do not add `active:scale-*`.
- `usePageMotion` slides deeper pages from the right and back from the left. Tabs are peers and fade. A page with a bar fixed inside `main` must fade, because moving `main` would drag the bar.
- Use `scrollBehavior()` for scripted scrolling.

### Touch and keyboard controls

**MUST** keep button targets at least 44 by 44 CSS pixels, give icon-only commands an accessible name, and preserve visible keyboard focus. `Popup` closes with Escape or a tap outside and returns focus to its trigger. *Why: the same controls must work with touch, keyboard and assistive technology, including when a visual icon is small.*

**MUST** show fetch errors with recovery rather than empty onboarding, and keep unknown readiness distinct from a positive status. *Why: unavailable data must not suggest that no students, Courses or obligations exist.*

### Hero card

`rounded-2xl border border-slate-100 bg-white p-6 shadow-sm`, `flex-col` on phones and `md:flex-row md:items-center md:justify-between` on wide screens. Left: `ProfileAvatar size="xl"`, name, one meta line. Right: a related block in `rounded-xl bg-slate-50 p-4` (eyebrow label, value, then actions in a `grid grid-cols-2 gap-2`).

### Card with header

Use `<SectionCard title icon count description action>`. It renders:

```tsx
<section aria-labelledby="x-title" className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
  <div className="flex items-center justify-between gap-2">
    <h2 id="x-title" className="flex items-center gap-1.5 font-bold text-slate-900">
      <MaterialIcon name="pool" size={20} className="text-slate-500" /> Active courses
    </h2>
    <span className="text-sm text-slate-500">{count}</span>
  </div>
  {/* content with mt-3 */}
</section>
```

### List card (one item in a grid of records)

The parent swimmer card is the model for any "list of things" screen (swimmers, courses, forms):

- Card shell without inner dividers: `flex h-full flex-col rounded-2xl border border-slate-100 bg-white shadow-sm`.
- Header (`p-5 pb-4`): avatar or icon, `text-lg font-bold` name, one `text-sm text-slate-600` meta line; a `StatusBadge` on the right.
- Body (`px-5 pb-5`): one eyebrow for the whole group (`Courses · 2`), never one per item; then navigational rows (course rows are `rounded-lg`).
- Each row shows at most three lines: name (`font-semibold text-sky-800`), the key detail (`text-sm text-slate-700`), and one combined meta line (`text-xs text-slate-500`, joined with ` · `). Secondary facts (season dates, IDs) live on the detail page.
- Footer: a full-width text link (`border-t border-slate-100 px-5 py-3.5 text-sm font-semibold text-sky-800`, trailing `arrow_forward`) instead of a big filled button — the screen's primary action stays in the top bar.
- Grid: `grid grid-cols-1 gap-4 lg:grid-cols-2`.

### Navigational rows

A full-width button inside the card: `flex w-full items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-left hover:bg-slate-100` (`rounded-lg` when the row is a course), with up to three lines (title `font-semibold text-sky-800`, detail `text-sm text-slate-600`, meta `text-xs text-slate-500`) and a trailing `chevron_right` in `text-slate-400`.

### Highlighted card

For information that needs attention but isn't an error (health notes): add `border-amber-200 border-l-4 border-l-amber-400` to the card and put the content in `rounded-xl bg-amber-50 px-4 py-3`. Use the plain card when there's nothing to highlight. On the parent swimmer profile, Health notes sits inside the main swimmer card using `HealthNotesCard variant="embedded"`, with a top divider and the same highlighted note block.

### Segmented control (tabs, filters, period pickers)

```tsx
<div role="tablist" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
  <button role="tab" aria-selected={active}
    className={cn('flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold',
      active ? 'bg-white text-sky-800 shadow-sm' : 'text-slate-600 hover:text-slate-900')}>
    Activity
  </button>
</div>
```

- Page tabs: `h-10`, `role="tablist"`/`"tab"`, each tab navigates to its own route with `replace(...)`.
- Filters: `h-8`, `role="group"` + `aria-pressed`, counts in `font-normal text-slate-500`.
- Pickers (Day/Week/Month): `h-9`, `role="radiogroup"`/`"radio"` + `aria-checked`.

### Status banner (today / right now)

Solid color, white or dark text, icon + eyebrow + big label + one-line reason:

```tsx
<section className="flex items-start gap-4 rounded-2xl bg-emerald-600 p-5 text-white shadow-sm">
  <MaterialIcon name="verified" size={32} />
  <div>
    <p className="text-xs font-semibold opacity-80">Today</p>
    <p className="text-xl font-bold">Cleared</p>
    <p className="mt-1 text-sm opacity-90">Checks passed for today.</p>
  </div>
</section>
```

Green = good, red = blocked, amber = needs action, slate = nothing applies / unknown.

### Status badge (history, lists)

Use `<StatusBadge tone="positive | attention | danger | neutral">`. Rectangular, not a pill: `inline-flex h-6 items-center rounded-md px-2 text-[11px] font-bold` with `bg-emerald-100 text-emerald-800` (Cleared / Signed) or `bg-amber-100 text-amber-900` (Flagged / Pending). Put the reason next to it in `text-xs` of the same hue.

### Data rows (table on wide screens, stacked on phones)

- Container: card with `divide-y divide-slate-100`; header row `hidden sm:grid … bg-slate-50 border-y border-slate-100 text-xs font-semibold text-slate-500`.
- Each row is one `button` with `grid grid-cols-2 sm:grid-cols-[…]`, `px-5 py-3 hover:bg-slate-50`, opening the full record.
- On phones, prefix values with small inline labels (`<span className="text-xs text-slate-500 sm:hidden">Sleep </span>`).
- Missing values show `—`, never blank.

### Timeline

Use `<ProgressTimeline>` (`src/components/progress/`), shared by the instructor and parent swimmer views; pass `footerFor` for role-specific actions (cheer, remove) and `contextFor` / `badgeFor` for extra header details. Group by day with an eyebrow header (`Today · Monday, Nov 1`, `Yesterday · …`, then dates). Items sit on a rail: `ol.ml-2.border-l-2.border-slate-200.pl-4` with a `size-3 rounded-full bg-teal-600` dot per card. Each card: icon chip (`size-8 rounded-lg bg-sky-50 text-slate-500`) + author + time in the header, content, then a footer separated by `border-t border-slate-100 pt-2`. The feed is capped at `max-w-xl`; cards use `p-3 sm:p-4`. Single photos cap at `max-w-xs`, and multi-photo posts use a two-column gallery capped at `max-w-md`.

### Status card (one person, one status, quick actions)

The deck swimmer card (`src/components/instructor/DeckSwimmerCard.tsx`) is the model for cards that must be read at a glance:

- Status shown three ways: a colored left edge (`border-l-4` emerald / red / amber), a `StatusBadge` next to the name, and a one-line reason with the status icon in the matching text color. No large colored blocks.
- Log progress is a prominent teal action (`min-h-11`, full width on phones); Signed form and Call parent use outlined 44px buttons. Existing health notes are always visible in a labelled amber block above the actions.
- Only show actions that work (e.g. **Call parent** only when a phone exists; otherwise say "No phone on file" in the meta line).

### Choice control (e.g. attendance)

On the pool deck (bright sun, wet hands) choices stay **bold and colored at all times** — this is the one place we keep large solid buttons:

- Two separate `h-14 rounded-lg` buttons, solid meaning colors with white text: `bg-emerald-600` Present, `bg-red-600` Absent.
- Before a choice, both are full color. After a choice, the selected one gets `ring-4` (light tint of its color), a filled `check_circle`, and a "Marked present / absent" label; the other fades to `opacity-40` but stays tappable.
- Use `aria-pressed` for the selected state.

Elsewhere in the app, prefer the calm segmented control (`rounded-xl bg-slate-100 p-1` track, white selected item).

### Inline form row

Label above (`text-xs font-semibold text-slate-500`), controls on one line from `sm` up:

- Input: `h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 aria-invalid:border-red-400`
- Button next to it: same height, primary styling.
- A one-line summary below (`Covers: June 8th - June 12th`) confirming what will happen.

### Progress bar

`h-2 overflow-hidden rounded bg-slate-100` with an inner bar `bg-teal-600` (or `bg-emerald-500` at 100%), plus `role="progressbar"` and `aria-valuenow`. Pair it with the count in text ("3 of 4 signed").

### Inline confirmation

Replace the trigger with two buttons on the same line: a ghost **Keep** (`text-slate-600 hover:bg-slate-100`) and a solid destructive action (`bg-red-600 hover:bg-red-700 text-white`) whose label repeats the action ("Remove log").

### Page states

| State | Pattern |
| --- | --- |
| Loading | Centered `text-sm text-slate-500` sentence ("Loading swimmer…") |
| Empty | `<EmptyState title description action />` (dashed `rounded-2xl` card, title, next step, optional button) |
| Error | `<AlertMessage>` (`role="alert"`, neutral block with a red icon) |
| Not found / no access | Plain card with one sentence explaining why |

---

## Accessibility checklist

- Headings: one `h1` (the page subject), `h2` for cards and tab headings; cards use `aria-labelledby`.
- Tabs: `role="tablist"` / `"tab"` / `"tabpanel"` with `aria-selected`, `aria-controls`, `aria-labelledby`.
- Toggles use `aria-pressed`; single-choice pickers use `radiogroup` / `aria-checked`.
- Errors use `role="alert"`; progress uses `role="progressbar"`.
- Touch targets at least 40px tall (`h-10`; `h-8` only for compact secondary controls).
- Never rely on color alone — every status has a word.

---

## Converting an existing view

1. List what the screen is about (hero), the 2–4 facts users need first (context cards), and the jobs they do there (tabs or sections).
2. Render the screen inside its role shell with the shared `AppPageHeading`; give each tab its own route and add redirects for any old URLs.
3. Replace Material 3 surface tokens with the slate/white/teal palette above.
4. Apply the radius scale; remove `rounded-full` from anything bigger than a pill.
5. Move the single primary action to the top bar; demote the rest.
6. Replace expand/collapse sections with visible content, `Popup` or a route.
7. Write empty, loading, and error states using the patterns above; check that unknown data never reads as "all good".
8. Remove or replace buttons that don't work yet with plain text.
9. Check it at phone width and at `md` and up.

## Shared components

Already in `src/components/ui/` (exported from the barrel): `StatusBadge`, `EmptyState`, `AlertMessage`, `SectionCard`, `PageTopBar`. Use them instead of copying classes.

Still written inline; extract when the next view needs them:

- `SegmentedControl` (tabs / filters / pickers variants)
- `StatusBanner`
