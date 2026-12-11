# Account and Settings audit — 2026-12-11

## Scope and source context

Reviewed both Account pages, Settings, the instructor/parent shells and avatar menu, `src/App.tsx`, `src/lib/appNavigation.ts`, related payment and public-page screens, API helpers for profiles, notification preferences, branding, locations, Course types, public pages and billing, plus their types. Checked the local Dec 10 walkthrough transcripts and `docs/reference/prototype-app-map.md`; no Google Drive source was opened. The reference app separates personal account controls from business configuration, but its finance/automation options are not SplashPass requirements. The local invoice discussion concerns document design, and saved locations concern Course setup.

## Before: visible items and overlap

| Surface | Item | Actual control or destination | Overlap |
| --- | --- | --- | --- |
| Instructor Account header | Settings, Payment center, Branding, Public instructor page | Links to general configuration, billing, business identity and publication | Payment center has its own tab; Branding also appeared in Settings; public page was detached from Branding |
| Instructor Account body | Phone, password, current-device status, sign out | `profiles.phone`, Auth password route, static session indicator, Auth sign-out | Phone/password/sign-out duplicated under Settings → Account & Security; current-device status implied session management that did not exist |
| Parent Account header/body | Payment center, Settings, phone, password, current-device status, sign out, static Family/About cards | Payments tab, notifications entry, `profiles.phone`, Auth password/sign-out | Payment center duplicated the tab; phone/password/sign-out duplicated Settings; static cards did not expose controls |
| Settings | Notifications | `notification_preferences` reminder timing and push flag | Distinct configuration |
| Settings | Business & Operations | `instructor_branding`, saved `instructor_locations`, `course_types` | Mixed family-facing identity with teaching setup; public profile was missing |
| Settings | Payments & Documents | External payment methods in `profiles.payment_methods`; payment document settings | Payment center also linked to billing setup and document design |
| Payment center | Billing setup, invoice design, reports | External link setup preview, payment PDF configuration and reports | Invoice design was linked twice on the same screen |

Course forms and the form builder remain in the Course Forms workflow, because templates are assigned and reviewed in Course context. Course base price and installment guidance remain in Course create/edit; student Session plans and records remain in Payment center. Neither is an Account setting.

## After: one home for each concern

| Home | Items |
| --- | --- |
| Account, both roles | Phone, password change, sign out, and a Settings entry |
| Settings → Notifications, both roles | Session reminder timing and push preference |
| Settings → Teaching setup, instructor | Saved locations and Course types |
| Settings → Business presence, instructor | Branding/terminology and public instructor profile/share link |
| Payments → Payment setup, instructor | External payment links, invoice/receipt design link, and clearly labelled provider preview |
| Payments → Payment center | Reports and student/Course payment records; direct invoice design shortcut retained for its established workflow |

## Routes and implementation

Existing detail URLs remain unchanged: `/instructor/account/{branding,locations,course-types,public-page}`, `/instructor/payments/settings`, and `/instructor/payments/documents/settings`. New `/settings?tab=teaching` groups locations and Course types. `/settings?tab=business` now groups branding and public-page setup. Old `/settings?tab=general` replaces to the role's Account page; old `/settings?tab=payments` replaces to instructor Payment setup or parent Payment center. Their exported path constants remain for saved-link compatibility. Back fallbacks from location, Course type, public-page and document settings point to their new homes.

The profile avatar opens an Account/Settings menu with an accurate label. No schema, API contract, or type shape changed. Existing phone, notification, payment-method, branding and public-page forms remain in use; the external payment form was moved from Settings to Payment setup.

## Verification

`npm run build` compiled the route/component changes; `npm run lint` exited successfully with warnings elsewhere. In the local loopback-only synthetic browser fixture, instructor Account, Settings groups, Teaching setup, Business presence, Payment center and Payment setup loaded. Parent Account and Notifications-only Settings loaded. Legacy General and Payments URLs replaced to the correct destination for both roles. Desktop and 375px mobile screenshots showed the navigation and cards without clipping. No real accounts or hosted data were changed by browser verification.
