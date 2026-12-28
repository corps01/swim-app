---
name: 'SplashPass Aquatic Companion'
description: 'SplashPass shared visual tokens and component guidance.'
title: 'SplashPass Aquatic Companion'
version: 1.0.0
generated: true
colors:
  primary: '#0B2545'
  on-primary: '#FFFFFF'
  primary-hover: '#133663'
  secondary: '#0284C7'
  accent: '#0284C7'
  neutral: '#FFFDF9'
  surface: '#ffffff'
  on-surface: '#0f172a'
  on-surface-variant: '#475569'
  surface-dim: '#f8fafc'
  surface-container: '#f1f5f9'
  background: '#FFFDF9'
  text-primary: '#0f172a'
  text-secondary: '#475569'
  text-muted: '#94a3b8'
  border: '#e2e8f0'
  outline: '#e2e8f0'
  border-subtle: '#f1f5f9'
  error: '#ef4444'
  success: '#10b981'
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
Migrated visual design tokens and aesthetic guidelines deterministically extracted from legacy Hatter project.

## Colors

The front matter above and `tailwind.config.js` hold the values. Use them this way:

- **Strong color means action.** Navy `primary` is for the main button, the selected day, unread counts and selected answers. Blue text (`text-sky-800`) means the text can be tapped.
- **Status color goes on the icon or a small badge.** Amber needs attention, emerald is positive, red is danger.
- **Never pair a colored outline with a pale tint of the same color.** Notices, errors and health notes use `rounded-xl bg-slate-100` with a colored icon and no border. Cards that need an action are ordinary white cards. *Why: the outlined tint is a generic template look, and several on one page compete with the real action.*
- **Course color is a small marker.** `CompactCourseHeader` shows a 12px square beside the name. One course page may use the full-color hero.
- **People are soft tints.** Avatars use a 100 shade with dark initials, so they do not compete with buttons.
- **No colored side stripes, gradient washes or colored glows.** *Why: they add emphasis to everything, so nothing stands out.*

### Color Palette
| Role | Token | Hex | Swatch | Luminance | Usage |
| :--- | :--- | :--- | :---: | :---: | :--- |
| Primary | `colors.primary` | #0B2545 | ■ | 0.02 | Main action buttons and selected states |
| Primary Hover | `colors.primary-hover` | #133663 | ■ | 0.04 | Hover state for primary controls |
| Secondary | `colors.secondary` | #0284C7 | ■ | 0.20 | Focus rings and small accents |
| Surface | `colors.surface` | #ffffff | ■ | 1.00 | Card containers, modal backgrounds |
| Surface Dim | `colors.surface-dim` | #f8fafc | ■ | 0.95 | Table headers, secondary card backgrounds |
| Surface Container | `colors.surface-container` | #f1f5f9 | ■ | 0.91 | Recessed containers, form input backgrounds |
| Page Background | `colors.background` | #ffffff | ■ | 1.00 | Main viewport canvas background |
| Primary Text | `colors.text-primary` | #0f172a | ■ | 0.01 | Headings, primary readable content |
| Secondary Text | `colors.text-secondary` | #475569 | ■ | 0.09 | Subtitles, helper text |
| Muted Text | `colors.text-muted` | #94a3b8 | ■ | 0.36 | Placeholder text, disabled labels |
| Border | `colors.border` | #e2e8f0 | ■ | 0.80 | Dividers, card borders |
| Border Subtle | `colors.border-subtle` | #f1f5f9 | ■ | 0.91 | Subtle container borders |
| Error | `colors.error` | #ef4444 | ■ | 0.23 | Destructive actions, validation errors |
| Success | `colors.success` | #10b981 | ■ | 0.36 | Positive status confirmation |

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
- **Resting (`shadow-sm`)**: Cards. Barely visible; the border does the work.
- **Hover (`shadow-md`)**: Tappable cards under a pointer.
- **Floating (`shadow-lg`, `shadow-xl`)**: Menus, panels and messages above the page.

## Shapes
- **Border Radius**: rounded-full (9999px)
- **Card Radius**: rounded-xl (12px)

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
- **Cards**: Surface containers use `bg-surface border border-border rounded-lg p-6`.
- **Inputs**: Form fields use `bg-surface border border-border focus:border-primary text-text-primary rounded px-3 py-2`.
