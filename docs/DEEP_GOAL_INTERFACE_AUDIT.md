# Deep Goal interface audit

December 28, 2026. Source review of the family and instructor workspaces, with focused Chromium checks on the revised flows. All 40 improvements are implemented locally across the two passes. Native device and production checks remain open. The items below are findings from this review.

## Shared navigation and controls

| # | Surface | Improvement |
| --- | --- | --- |
| 1 | App palette | **Local.** Use one set of semantic colors for the app and Cladd. Keep Plus Jakarta Sans and the existing type scale. |
| 2 | Primary, secondary and ghost buttons | **Local.** Move visual variants to the Cladd-backed Button. Keep ActionButton as the compact wrapper. |
| 3 | Forms and status | **Local.** Use the palette for shared field borders, focus and status badge tones. |
| 4 | Editable records on desktop | **Local.** Provide contextual Open and Edit on instructor Course cards and family student records, with keyboard access. |
| 5 | Editable records on phones | **Local.** Make Edit course and Edit profile visible by name alongside the main record target. |
| 6 | Profile menu | **Local.** Add Escape, outside dismissal and focus return. Review the menu against the existing notification panel behavior. |
| 7 | Workspace tabs | **Local.** Share the selected style, visible focus and arrow-key behavior for schedule, activity and documents tabs. |
| 8 | List entrance motion | **Local.** Keep keyboard-focused controls visible while staggered lists enter. The current delay can leave a focused row temporarily transparent. |

## Families

| # | Surface | Improvement |
| --- | --- | --- |
| 9 | Today greeting | **Local.** Remove Course and Student totals from the greeting so the date, Sessions and required check-ins lead. |
| 10 | Today student filters | **Local.** Use consistent touch targets and announce the status currently indicated by a colored dot. |
| 11 | Today Session card | **Local.** Use the shared button for Start check-in and keep Edit profile available. Trim the instruction repeated by the action. |
| 12 | Upcoming Sessions | **Local.** Let the Session summary open its Course and Session while student identity opens the student. |
| 13 | Students list | **Local.** Remove the instructional sentence above the roster and show a labeled Edit profile action. |
| 14 | Student details | **Local.** Replace the standalone pencil with the shared labeled Edit profile button. |
| 15 | Students and booking alerts | **Local.** Keep the roster easy to reach when there are several open booking alerts above it. |
| 16 | Courses overview | **Local.** Show per-student enrollment states for siblings in the same Course. The first student's state currently represents the group. |
| 17 | Courses overview links | **Local.** Give each enrolled student a direct Course link. The grouped card currently opens the first student. |
| 18 | Course finder filters | **Local.** Consolidate shortcuts and popup filters. Show the active filters or their count in the trigger. |
| 19 | Course finder invite | **Local.** Use the shared Popup for the Course code, preserving parsing and initial focus. |
| 20 | Course finder heading | **Local.** Remove the subtitle that repeats the purpose of Find a course. |
| 21 | Course finder cards | **Local.** Lead with Course name, then time and price. Use the same secondary action treatment across cards. |
| 22 | Booking review | **Local.** Use shared field and action treatments for the student selector, profile and policy links. |
| 23 | My bookings | **Local.** Give View course visual priority over Cancel enrollment. Keep the existing cancellation confirmation. |

## Instructors

| # | Surface | Improvement |
| --- | --- | --- |
| 24 | Courses list | **Local.** Expose Edit course directly from the cards and remove the instruction above the list. |
| 25 | Courses on student details | **Local.** Expose Edit course on active Course records while respecting the instructor's existing permissions. |
| 26 | Course overview | **Local.** Place the Course name before Attendance and Edit course in the reading and visual order. |
| 27 | Students filtered by Course | **Local.** Show the selected Course once, with a clear filter action and the result count. |
| 28 | Students search | **Local.** Use the shared field and clear control, with visible keyboard focus. |
| 29 | Course roster | **Local.** Put enrolled students and search ahead of booking rules and history. |
| 30 | Roster assignments | **Local.** Give assigned students a labeled Change weekly time action alongside available schedule actions. Keep the removal confirmation. |
| 31 | Calendar dashboard | **Local.** Keep the date and view controls near the top when booking reviews and unassigned Sessions accumulate. |
| 32 | Calendar Week | **Local.** Make Change Session available from Week entries where the same Session can be changed in Day. |
| 33 | Calendar Day | **Local.** Display check-in status once and retain one labeled Review action. Preserve separate waiver and reminder states. |
| 34 | Session roster | **Local.** Apply shared action variants to Log progress, Signed form, Call and Clear attendance. |
| 35 | Public page editor | **Local.** Use shared form fields and prevent a second Save while the first is pending. |

## Settings, account and payments

| # | Surface | Improvement |
| --- | --- | --- |
| 36 | Settings | **Local.** Group direct links to Locations, Course types, Branding and Public instructor page. Open leaf results directly from search. |
| 37 | Settings and account | **Local.** Remove duplicate category headings. Make the account name a section heading and use shared controls for phone and password actions. |
| 38 | Notification settings | **Local.** Keep Notification settings in the bell panel toolbar so it remains visible when the inbox has items. |
| 39 | Payment center | **Local.** Open Edit course price on the Payment tab. |
| 40 | Receipt document editor | **Local.** Use shared form fields and tabs. Place sample download and print controls near the live preview. |
