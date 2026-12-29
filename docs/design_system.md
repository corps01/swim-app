---
name: 'Deep Goal'
description: 'Deep Goal shared visual tokens and component guidance.'
title: 'Deep Goal'
version: 1.0.0
generated: true
colors:
  primary: '#0B2545'
  on-primary: '#FFFFFF'
  primary-hover: '#133663'
  secondary: '#0284C7'
  accent: '#0284C7'
  action: '#075985'
  control-border: '#CBD5E1'
  warning: '#92400E'
  neutral: '#F8FAFC'
  surface: '#ffffff'
  on-surface: '#131B2E'
  on-surface-variant: '#475569'
  surface-dim: '#f8fafc'
  surface-container: '#f1f5f9'
  background: '#F8FAFC'
  text-primary: '#131B2E'
  text-secondary: '#475569'
  text-muted: '#64748B'
  border: '#e2e8f0'
  outline: '#6E797E'
  border-subtle: '#f1f5f9'
  error: '#B91C1C'
  success: '#047857'
typography:
  display:
    fontFamily: 'Plus Jakarta Sans'
    fontSize: 30px
    fontWeight: 700
    lineHeight: 36px
  page-subject:
    fontFamily: 'Plus Jakarta Sans'
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
  section-title:
    fontFamily: 'Plus Jakarta Sans'
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
  card-title:
    fontFamily: 'Plus Jakarta Sans'
    fontSize: 17px
    fontWeight: 600
    lineHeight: 24px
  body:
    fontFamily: 'Plus Jakarta Sans'
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
  caption:
    fontFamily: 'Plus Jakarta Sans'
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
rounded:
  sm: 2px
  DEFAULT: 4px
  md: 6px
  lg: 8px
  xl: 12px
  full: 9999px
spacing:
  unit: 8px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
motion:
  fast:
    duration: 150ms
    timingFunction: ease-out
  standard:
    duration: 250ms
    timingFunction: ease-in-out
---

# Design System Specification

## Overview
Deep Goal uses the palette and typography below on the web and in the Android app.

## Colors

The palette lives in `tailwind.config.js`. Cladd and the app use those same semantic colors. The values above summarize the palette.

- **Strong color means action.** Navy `primary` is for primary controls. Use `text-action` for links and quiet actions. Use cool gray for the canvas and white for working surfaces.
- **Status color goes on the icon or a small badge.** Amber needs attention, emerald is positive, red is danger.
- **Never pair a colored outline with a pale tint of the same color.** Notices, errors and health notes use `rounded-xl bg-slate-100` with a colored icon and no border. Items that need an action are plain rows with a colored icon. *Why: the outlined tint is a generic template look, and several on one page compete with the real action.*
- **Course color is a small marker.** `CompactCourseHeader` shows a 12px square beside the name. One course page may use the full-color hero.
- **People are soft tints.** Avatars use a 100 shade with dark initials, so they do not compete with buttons.
- **No colored side stripes, gradient washes or colored glows.** *Why: they add emphasis to everything, so nothing stands out.*

### Shared controls

**MUST** use the app’s Cladd-backed `Button` for labeled actions and `Input` for standard text fields. `ActionButton` is a compact layout wrapper around `Button`. Update button variants in `Button.tsx` so all callers inherit the change.

**PREFER** a visible, labeled action on an editable record, with the same action available from its desktop context menu. Keep the main Open target and its Edit action as separate controls so each works by touch and keyboard.

### Palette roles

| Role | Token | Use |
| --- | --- | --- |
| Primary | `primary`, `primary-hover`, `on-primary` | Filled actions and selected controls |
| Quiet action | `action` | Links and secondary text actions |
| Canvas and surfaces | `background`, `surface`, `surface-container` | Viewport, cards and recessed controls |
| Text | `on-surface`, `on-surface-variant` | Main content and supporting text |
| Borders | `border`, `control-border` | Dividers and input outlines |
| Status | `success`, `warning`, `error` | Semantic badges and validation |

## Typography

One font, Plus Jakarta Sans, and one scale. Older class names such as `text-body-md` map to the same steps.

| Size | Tailwind Class | Usage |
| :--- | :--- | :--- |
| 30px | `text-3xl` | One large figure, such as a payment total |
| 24px | `text-2xl` | Page subject, such as a student or course name |
| 20px | `text-lg` | Section titles |
| 17px | `text-base` | Card titles, text typed into fields, main button text |
| 15px | `text-sm` | Body text, labels, buttons |
| 13px | `text-xs` | Captions, badges, timestamps |

- `text-[11px]` is only for the phone tab bar and calendar cells. *Why: seven columns do not fit larger text on a 320px phone.*
- Use sentence case. **Never** set labels in capitals; course codes are the exception. *Why: capitals are slower to read and make every label look urgent.*
- Do not add a size between steps. *Why: the app had eleven sizes, many one pixel apart, so headings and body text looked alike.*

## Layout & Spacing
- **Base Grid**: 8px
- **Canvas Shelf Spacing**: 80px
- **Screen Margins**: 24px

### Spacing & Geometry
- **Base Grid**: 8px baseline (`xs: 4px`, `sm: 8px`, `md: 16px`, `lg: 24px`, `xl: 32px`).
- **Border Radius**: 2px (`rounded-sm`), 4px (`rounded`), 6px (`rounded-md`), 8px (`rounded-lg`), 12px (`rounded-xl`), 9999px (`rounded-full`).

## Elevation & Depth
- **Resting (`shadow-sm`)**: Small raised controls such as the selected tab. Never sections or rows.
- **Hover (`shadow-md`)**: Not used on rows; they change fill instead.
- **Floating (`shadow-lg`, `shadow-xl`)**: Menus, panels and messages above the page.

## Shapes
- **Border Radius**: rounded-full (9999px)
- **Soft panel radius**: rounded-2xl (16px)

## Motion & Micro-interaction
- **Fast (`150ms ease-out`)**: Button hover states, focus rings, and toggle switches.
- **Standard (`250ms ease-in-out`)**: Drawer transitions, modal entrances, and tab switches.

- **Page load**: Page content fades in over 180ms. The sign-in page rises 8px in three short steps.
- **Press**: Buttons shrink to 98%.
- All of it is off when the device asks for reduced motion.

## Voice & Content Strategy
- **Clarity First**: Use concise, action-oriented labels for interactive controls and navigation.
- **Consistent Hierarchy**: Pair clear section headings with scannable supporting copy.

## Do's and Don'ts
- **Do**: Use semantic color and spacing tokens from `DESIGN.md` and `tailwind.config.js`.
- **Don't**: Introduce ad-hoc hardcoded hex values or off-grid spacing when a design system token exists.

## Component Guidelines
- **Buttons**: Primary buttons use `bg-primary hover:bg-primary-hover text-white rounded font-medium px-4 py-2`. Secondary buttons use `bg-surface-container hover:bg-surface-dim text-text-primary border border-border rounded px-4 py-2`.
- **Sections and lists**: Use `flat-section`, `flat-list` and `flat-grid` on the page. One soft panel per screen can use `rounded-2xl bg-surface-container-low p-card-padding`. Outlines stay on controls, pop-ups and document previews. See [DESIGN_PRINCIPLES.md](DESIGN_PRINCIPLES.md).
- **Inputs**: Form fields use `bg-surface border border-border focus:border-primary text-text-primary rounded px-3 py-2`.
