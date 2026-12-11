# Prototype app reference map

This document records the prototype app as observed from supplied screenshots. It is a reference for feature discovery and navigation, not a claim about the prototype's implementation.

## Emerging product-orientation insight

The references so far suggest that this prototype is management- and administration-focused rather than teaching-focused. This is an interpretation from the captured surfaces and should be revisited as more screens are reviewed.

### Evidence for an administrative center of gravity

- The strongest workflows concern accounts, fees, balances, invoices, payments, credits, charges, automatic invoicing, and prior-year summaries.
- The Students workspace emphasizes contact records, notification dates, account checks, account grouping, archiving, duplicate merging, no-deposit links, mailing labels, and data export.
- The schedule views emphasize availability, student assignment, permissions, schedule expansion/contraction, parent communication, and printable reports.
- The prototype exposes financial and account information directly to the instructor/administrator role.

### Teaching-focused capabilities and likely scope boundary

The captured screens do not show teaching-centered workflows such as lesson plans, skill progression, instructional notes, assessments, swimmer progress history, media, or coach-facing teaching guidance. Combined with the breadth of the money, schedule, location, account, form, communication, and reporting surfaces, the current interpretation is that student evaluation and instructional progress tracking are likely outside this prototype's scope rather than simply undiscovered features.

### Implication for our product reference work

Use this prototype as a strong reference for operational management, scheduling, locations, family accounts, payments, communication, reporting, and administrative efficiency. Treat student evaluation, instructional progress, and teaching records as outside the observed scope of this reference app unless new evidence contradicts that conclusion. The eventual comparison should separate reusable management patterns from teaching-domain capabilities that belong to our product, if we choose to keep them.

## Reference baseline for future TODOs

Use this section as the planning source when creating TODOs from the prototype review.

### Prototype capabilities worth referencing

- Money management: fees, deposits, invoices, balances, payments, credits, charges, discounts, packages, gift certificates, and payment history.
- Schedule management: daily/weekly views, recurring lesson blocks, time intervals, weekdays, lesson assignment, availability, session boundaries, schedule changes, and printable schedules.
- Location management: configured locations used in schedule creation, reporting, fees, and operational records.
- Student and account administration: student records, linked family accounts, siblings, contacts, balances, waitlists, archiving, duplicate cleanup, account checks, and portals.
- Forms and waivers: form submission, legal documents, review status, history, PDFs, bulk downloads, analyzed summaries, and staff forms.
- Communication: email notifications, invoices, reminders, canned emails, text-message history, conversation views, and bulk communication.
- Operational reporting: lesson/student summaries, fees, attendance/status, utilization, payment reports, activity logs, cancellations, account checks, and exports.
- Business configuration: lesson types, payment rules, notification timing, email presentation, customer pages, account settings, and support tools.

### Likely outside this prototype's scope

- Student skill evaluation.
- Teaching assessments.
- Lesson plans or instructional guidance.
- Progress notes or developmental history.
- Coach-facing teaching records.
- Media-based student progress documentation.

### TODO rule

Future TODOs derived from this reference should identify whether they are:

1. A management capability to adapt or improve in our app.
2. A missing operational capability worth considering.
3. A teaching-domain capability that belongs to our product independently of this prototype.
4. An intentional non-goal that should not be copied from the prototype.

Do not treat the prototype's feature list as an automatic product backlog. Use it as evidence for comparing operational patterns against our own product goals.

## Feature-capture standard

For each future screenshot or demonstrated flow, record as much of the following as the evidence supports:

- Screen name, likely role, and how the user reached it.
- Every visible navigation item, link, tab, icon, button, checkbox, filter, and input.
- The purpose of each action and the screen or state it leads to.
- Data displayed, including summaries, counts, dates, balances, statuses, and linked records.
- Role or permission differences and whether an action applies to one record, a day, a week, or the whole account.
- Empty, unassigned, completed, disabled, loading, confirmation, error, and success states.
- Communication, payment, scheduling, reporting, printing, export, and support capabilities.
- Responsive/mobile variants and any differences from the desktop experience.
- Terms, labels, icons, colors, and recurring layout patterns worth carrying into the reference design.
- Questions where the screenshot is ambiguous and behavior that needs confirmation through interaction.

## Evidence archive

- [Home screen — Daily Details](reference/prototype-app/home-screen.png)
- [Home screen — communication actions close-up](reference/prototype-app/home-screen-communication-actions.png)
- [Calendar — date switcher](reference/prototype-app/calendar-date-switcher.png)
- [Printable — week of February 02, 2026](reference/prototype-app/printable-week-of-feb-02-2026.pdf)
- [Schedule Viewer menu](reference/prototype-app/schedule-viewer-menu.png)
- [Weekly Details schedule view](reference/prototype-app/weekly-details-view.png)
- [Weekly Details — action bar](reference/prototype-app/weekly-details-actions.png)
- [Students view](reference/prototype-app/students-view.png)
- [Account Details view](reference/prototype-app/account-details-view.png)
- [Account Details — student context](reference/prototype-app/account-details-student-context.png)
- [Settings menu](reference/prototype-app/settings-menu.png)
- [Fees/Payments settings](reference/prototype-app/fees-payments-settings.png)
- [Emails/Invoices settings](reference/prototype-app/emails-invoices-settings.png)
- [Your Account settings](reference/prototype-app/your-account-settings.png)
- [Reports menu](reference/prototype-app/reports-menu.png)
- [Support menu](reference/prototype-app/support-menu.png)
- [Lesson/Student Reports](reference/prototype-app/lesson-student-reports.png)
- [Forms report](reference/prototype-app/forms-report.png)
- [Individual form review](reference/prototype-app/form-review-view.png)
- [Activity Log](reference/prototype-app/activity-log.png)
- [Text Report — conversation view](reference/prototype-app/text-report-conversation-view.png)
- [Add Lessons to Your Schedule wizard](reference/prototype-app/add-lessons-schedule-wizard.png)

## Structured evidence index

Each reference receives a stable ID so later requirements and implementation notes can point back to a specific artifact.

| ID | Reference | Record type | What it establishes |
| --- | --- | --- | --- |
| `HOME-DAILY-01` | Daily Details home screen | Full screen | Signed-in shell, daily schedule, student records, selection, billing details, communication actions |
| `HOME-COMMS-01` | Communication actions close-up | Feature detail | Send Email, Send Invoice, and Send Text Message action group |
| `CAL-DATE-01` | Calendar date switcher | Navigation detail | Scrollable month grids and clickable dates for changing the active day |
| `PRINT-WEEK-01` | Printable week PDF | Document/output | Two-page weekly schedule report with student/contact, balance, and availability data |
| `SCHEDULE-MENU-01` | Schedule Viewer menu | Navigation detail | Seven schedule-view destinations |
| `WEEKLY-DETAILS-01` | Weekly Details schedule view | Full screen | Week matrix, per-day controls, assignment, availability, communication, and week actions |
| `WEEKLY-ACTIONS-01` | Weekly Details action bar | Feature detail | Visual grouping of communication actions and week-wide lesson-timing actions |
| `STUDENTS-01` | Students view | Full screen | Student/account directory, contact and notification data, account actions, bulk operations, and export |
| `ACCOUNT-DETAILS-01` | Account Details view | Full screen | Account financial summary, linked students, invoicing, payments, fees, forms, portal access, and historical summary |
| `ACCOUNT-DETAILS-02` | Account Details — student context | Confirmation/detail | Clearer account-level view reached from a student context, confirming linked-student, billing, portal, forms, and historical-summary features |
| `SETTINGS-MENU-01` | Settings menu | Navigation detail | Administrative configuration destinations for locations, lesson types, payments, customer pages, messaging, forms, cleanup, and account |
| `SETTINGS-FEES-01` | Fees/Payments settings | Full screen | Pricing, deposits, weekly accrual, upcoming fees, sibling discounts, online payments, signup payments, packages, and gift certificates |
| `SETTINGS-EMAILS-01` | Emails/Invoices settings | Full screen | Sender identity, event notifications, email formatting, timing, automatic/manual messages, canned emails, and attachments |
| `SETTINGS-ACCOUNT-01` | Your Account settings | Full screen | Password reset, account balance/payment access, future-payment authorization, and staff-form records |
| `REPORTS-MENU-01` | Reports menu | Navigation detail | Operational and financial report destinations, including payments, communications, activity, accounts, and cancellations |
| `SUPPORT-MENU-01` | Support menu | Navigation detail | Help, troubleshooting, contact, feedback, testimonial, and update destinations |
| `LESSON-STUDENT-REPORTS-01` | Lesson/Student Reports | Full screen | Date-ranged summary dashboard for lessons, students, attendance/status, fees, discounts, makeup lessons, and utilization |
| `FORMS-REPORT-01` | Forms report | Full screen | Filterable form-submission archive with review, PDF, history, bulk download, and analyzed-summary workflows |
| `FORM-REVIEW-01` | Individual form review | Full screen | Submitted legal form with participant fields, signature/date fields, submission, and review-state control |
| `ACTIVITY-LOG-01` | Activity Log | Full screen | Chronological audit trail for schedule, fee, status, lesson, and student-impact changes |
| `TEXT-REPORT-01` | Text Report | Full screen | Account-level text-message history with chronological and conversation-oriented views |
| `SCHEDULE-ADD-01` | Add Lessons to Your Schedule wizard | Full screen | Seven-step recurring schedule creation workflow with time blocks, weekdays, interval spacing, lesson permissions, location, session boundary, and submission |

## Record format for future references

Every new screenshot, PDF, or demonstrated flow should be added with the following fields:

1. Stable reference ID.
2. Preserved source file and capture type.
3. Screen/workflow name and likely user role.
4. Navigation entry point and destinations reached.
5. Observed features, controls, data, and layout patterns.
6. Actions and their apparent scope: record, day, week, month, or account.
7. States shown: assigned, unassigned, available, selected, disabled, error, confirmation, or success.
8. Relationships to other references and existing features.
9. Inferences, clearly labeled as inferred rather than observed.
10. Open questions and the evidence needed to resolve them.

## Captured screen: Daily Details

The supplied image appears to be a desktop web screen for an instructor or administrator. The visible page is titled **Daily Details — February 05, 2026**.

### Global shell

- A business logo/wordmark is shown at the upper left.
- The signed-in user's name and username are shown at the upper right.
- `Logout` is available beside the user identity.
- Utility navigation with icon labels:
  - `Options`
  - `Calendar`
  - `Legend`
  - `Printable`
  - `Info`
- Primary navigation links:
  - `View Schedule`
  - `Change Schedule`
  - `Students`
  - `Settings`
  - `Reports`
  - `Support`

### Daily schedule workspace

- Page heading includes the selected date.
- Display toggles/commands:
  - Show permissions on unassigned lessons
  - Show payment entries
  - Select all students
- The day header shows the weekday/date and a printable action.
- Weather or day-condition controls appear above the lesson list, with multiple `Check All` actions.
- The main schedule is a scrollable list of time slots.

### Calendar date switcher

The `Calendar` utility opens a calendar view for changing the active schedule day:

- The calendar displays months in a vertically scrollable panel.
- Each month uses a Monday-through-Sunday grid.
- Dates with schedule access appear as underlined clickable links.
- The captured view shows February and March 2026, including dates from both months.
- Selecting a date is expected to return to or refresh `Daily Details` for that day; the exact transition is inferred from the stated behavior and should be confirmed with a follow-up screenshot or interaction.

### Printable reports

The `Printable` utility provides downloadable/printable reports. The user confirms that the available report scopes include weekly, monthly, and additional report types; the preserved PDF provides direct evidence for the weekly format.

Expected navigation:

```text
Printable
└── Report selection
    ├── Weekly report → downloadable PDF
    ├── Monthly report → downloadable PDF
    └── Other report scopes (to identify)
```

The captured **Printable — Week of February 02, 2026** PDF is a two-page, letter-size weekly schedule report with:

- Report title and week range.
- Location heading and additional location note.
- Time-slot rows running through the schedule.
- Student name column.
- Balance column.
- One column for each weekday in the report range, Monday through Friday in this example.
- Student details including weeks remaining, lesson position, age, date of birth, and parent/guardian contact information.
- Visible phone/email contact details and opt-in indicators in the student rows.
- Empty/open schedule rows showing availability such as weeks free.
- A visible day/status marker in at least one schedule cell; its exact meaning needs confirmation.
- Page numbering and a generated printable URL/footer.

The weekly PDF is therefore both a schedule overview and an operational contact/payment reference, not only a visual calendar export.

### Schedule Viewer menu

The `View Schedule` navigation item opens a schedule-viewer menu with these destinations:

- `Weekly Details`
- `Daily Details`
- `At-A-Glance`
- `Entire Schedule`
- `Permissions`
- `Diagnose Issues`
- `Session Start Dates`

`Daily Details` is the captured home screen. `Weekly Details` is also mentioned by the home screen as the place for week-wide lesson expansion and contraction. The remaining destinations are confirmed navigation options, but their screen layouts and workflows still need to be captured.

### Weekly Details schedule view

The captured `Weekly Details` screen shows a week-level schedule matrix headed **Weekly Details — November 09, 2026**.

Visible features include:

- The same signed-in shell, utility navigation, primary navigation, and `Mobile Page` link as Daily Details.
- Controls for:
  - Show permissions on unassigned lessons
  - Show payment entries
  - Select all students
- A scrollable weekly grid with columns for `Time & Location`, `Account Balance`, and visible weekday/date columns.
- Day columns with printable icons.
- Per-day condition/status controls with sun and storm icons, plus repeated `Check All` actions.
- Repeating time-slot rows, shown in ten-minute increments in the captured morning range.
- Location displayed with each time slot, such as `MARYSVILLE`.
- Unassigned cells with a selection checkbox, `Assign Student`, and weeks available.
- Student/account balance space reserved in the weekly matrix.
- Bulk communication actions: `Send Email`, `Send Invoice`, and `Send Text Message`.
- Week-wide schedule actions:
  - `Expand Lessons (Push Lessons Later)`
  - `Contract Lessons (Pull Lessons Earlier)`

The focused action-bar reference confirms the layout grouping: `Send Email`, `Send Invoice`, and `Send Text Message` share the first row, while the two week-wide lesson-timing actions share a second row beneath them.

This confirms that `Weekly Details` is not only a read-only weekly calendar: it supports assignment, selection, communication, and changing the timing of lessons across the week. The exact scope, confirmation step, and effect on assigned students for the expand/contract actions still need verification.

### Students view

The `Students` navigation item opens a **View Students** workspace for managing student records and related accounts.

#### Page-level actions

- `Add a new student.`
- `View students grouped by account.`
- `Run an account check.`
- Search field with search icon and adjacent dropdown/ordering controls.
- Scrollable student table.

#### Student table

Visible columns are:

- Selection checkbox with `Check All`.
- `Student Name`.
- `Contact Info`.
- `Notification Dates`.
- `Account Balance`.
- `Last Lesson`.

Each student row can show:

- Student name.
- `Student Info` action.
- `Add Sibling` action.
- `Archive` action.
- Parent/guardian name, email, phone, and a visible opt-in/notification indicator.
- Multiple dated notification entries with abbreviated labels such as reminders, invoices, or confirmations; the exact abbreviations need confirmation.
- Account balance and `Account Details` action.
- Last-lesson date and additional created/waitlist information where applicable.

Rows use multiple background colors, including yellow, light blue, and white. The screenshot establishes that the rows are visually differentiated, but not what each color means.

#### Bulk student/account actions

The bottom action bar includes:

- `Send Email`
- `Send Text Message`
- `Send Invoice`
- `Archive Students`
- `Merge Duplicate Students`
- `Send "No Deposit" Link`
- `Create Mailing Labels`
- `Export Unformatted Student Data`

This screen therefore combines student records, parent/guardian contact management, notification history, account balances, waitlist/creation history, sibling relationships, bulk communication, account cleanup, payment-related links, mailing output, and data export.

### Account Details view

Selecting `Account Details` from the Students view opens an account-level workspace. The captured example is titled **Achberger Account** and shows an account number.

#### Account summary

The top summary displays:

- `Total Fees/Charges`
- `Total Amount Paid`
- `Amount Due Now`

#### Linked students

The account lists students linked to the account. Each linked-student card includes:

- Student name.
- `Student Info` action.
- `Change Lesson Fee For This Student` action.
- Current lesson-fee rate.

#### Invoicing and account actions

- `Automatic invoice for this account?` checkbox.
- Explanatory rule: automatic invoicing applies only when the auto-invoice option is enabled in Settings and the account balance is greater than zero.
- `Link Another Student To This Account`.
- `View Profile Summary`.
- `Send Invoice`.
- `View Portal Page`.

#### Expandable account sections

The page instructs the user to click a heading to open or close each section:

- `Add a New Payment, Credit or Charge`.
- `View Existing Payments, Credits and Charges`.
- `View Schedule With Lesson Fees`.
- `View Forms`, with outstanding/completed counts shown in the heading.

The page also includes a link to a prior-year account summary, such as `Go to 2025 Account Summary`.

This establishes an account as the shared financial and administrative record for one or more students, with student-specific fees, invoices, payments/credits/charges, schedules, forms, portal access, and historical summaries. The detailed contents of each expandable section still need their own references.

The second Account Details capture confirms the same structure from a student/family context. It should not be treated as the separate `Student Info` screen; that profile remains a separate reference still needed.

### Settings menu

The `Settings` navigation item opens an administrative configuration menu with these destinations:

- `Locations`
- `Lesson Types`
- `Fees/Payments`
- `Customer Pages`
- `Emails/Invoices`
- `Text Messages`
- `Forms`
- `Clean Up & Reset`
- `Your Account`

This menu further supports the emerging interpretation that the prototype is designed as a business-management system. It centralizes operational setup, pricing, customer-facing pages, communication configuration, form administration, data maintenance, and account administration. The individual settings screens still need to be captured before their exact controls and effects can be documented.

### Fees/Payments settings

The Settings → `Fees/Payments` page is a long, collapsible configuration workspace titled **Fees/Payments/Invoices**.

#### 1. Lesson Fees

- Use one fee for all lessons, configured per lesson.
- Or use distinct fees by location or lesson type.
- Link to custom fee definitions/settings.

#### 2. Deposits

- Deposit behavior is configured per lesson type.
- The captured table includes ISR Self-Rescue, Refresher, Maintenance, and ISR Self-Rescue weekly fees.
- Each type exposes a setting that can be opened through Lesson Types.

#### 3. Accrual of Weekly Fees

- Choose the weekday on which customers begin being charged for the following week.
- Monday through Sunday are available.
- Alternative: do not charge until lessons have occurred.

#### 4. Upcoming Fees

- Show upcoming fees on accounting calendars and in the Account Summary.
- Offer the total including upcoming fees as a portal payment option.
- The page explains that upcoming fees are charged later when they enter the weekly-fee window.

#### 5. Sibling Registration and Discounts

- Allow customers to add a sibling to an existing account.
- Enable or disable sibling discounts when a family has more than one lesson per day.
- Configure a custom discount percentage.
- Choose whether the first lesson is full price and later lessons are discounted, or all same-day lessons receive the discount.
- Define how sibling discounts interact with custom student fees: always sibling discount, always custom fee, combine them, or use the higher/better discount.

#### 6. Customer Payments

The page contains several payment configuration areas:

- Online payment providers: PayPal and Square setup links.
- Payment-method comparison tables, including cards, Apple Pay, Google Pay, ACH, PayPal, PayPal Credit, and Venmo.
- Provider transaction-fee and autopay-availability information.
- Enable payment methods for invoices, deposits, gifts, and discount packages.
- Customer-initiated automatic payments/autopay, with provider limitations.
- Optional payment-handling fees, including a legal-compliance warning and acknowledgement.
- Restrict payments to the amount due or allow customers to submit any amount.
- Display online payment options on invoice pages.
- Configure online payment during signup by lesson type, including deposits, registration fees, and other applicable fees.
- Decide whether existing account balances are factored into deposit amounts.
- Provide instructions or deposit policy text before deposit payment.

#### 7. Packages

- Packages allow customers to prepay for a specified number of lessons before an expiration date.
- View, define, or update package information.
- Change package ordering.
- The captured screen states that no packages are currently defined.

#### 8. Gift Certificates

- Enable or disable gift certificates.
- Configure minimum and maximum amounts.
- Configure expiration period.
- Open a gift-certificate report.

This settings screen confirms a highly configurable financial model tied to lesson types, accounts, portals, signup, invoices, deposits, and discounts. It is strong evidence that the prototype is designed for business administration and revenue operations as much as schedule management.

### Emails/Invoices settings

The Settings → `Emails/Invoices` page configures the scheduler's outbound email system and invoice/form/reminder automation.

#### 1. Scheduler email identity

- Notification email address for the business/personal scheduler contact.
- Display name shown with outgoing messages.
- Explanation of the platform sender address used for customer emails.

#### 2. Administrator notifications

Selectable notification emails include:

- Customer lesson signup.
- Customer lesson cancellation.
- Customer waitlist signup.
- Automatic invoice sent.
- Automatic lesson reminder sent.
- Confirmation when a manual single/group email is sent.
- Confirmation when a manual single/group invoice is sent.
- Gift payment submitted.
- Sibling added to an account.

#### 3. Outgoing email format

- Background color on/off, linked to customer-page branding.
- Heading on/off, with heading editor.
- Auto-signature options for manual emails or all outgoing emails, with signature editor.

#### 4. Timing of automatic notifications

- Daily scheduler check for automatic emails/texts.
- Notification weekday.
- Notification time.
- Scheduler time zone.
- Whether lessons are offered in more than one time zone.
- Courtesy-hour guidance for text messages.

#### 5. Outgoing email catalog

The page lists predefined messages with enabled state, delivery type, timing, and `View/edit details` actions:

- Automatic Invoice Email.
- Automatic Invoice Reminder.
- Automatic Late Fees, triggered by invoice behavior rather than being an email itself.
- Manual Invoice Email.
- Automatic Form Reminders.
- Forms/Invoice COMBO Email, combining payment and form reminders into one message when both are due.
- `Complete the Sign Up` initial email.
- `Complete the Sign Up` reminder email.
- `No Deposit Required` email.
- Confirmation of Waitlist Sign Up.
- Confirmation of Lesson Sign Up.
- Reminders for Upcoming Lesson, driven by lesson-type reminder settings.
- Canned Emails, created and edited for manual use from schedule, at-a-glance, or student pages.

The page also exposes manual versus automatic delivery labels, recurring timing rules, suppression/priority behavior for combined reminders, and links to create or edit message details.

#### 6. Email attachments/images

- A collapsible area lists uploaded files available for use in emails.

This screen establishes a notification orchestration layer rather than a simple email template editor: events, timing, channel behavior, message priority, manual/automatic delivery, branding, and attachments are configured together. The `Text Messages` settings tab is visible but not captured here.

### Your Account settings

The Settings → `Your Account` page is an account-administration workspace with four visible areas:

- `Reset Your Password`: enter and confirm a new password, then Submit.
- `Submit Payment / View Your Account Balance`: view remaining form credits, account balance, payment-plan choices, full/custom payment amounts, payment-page navigation, and charge/payment history with full-history access.
- `Pre-authorizing Future Payments`: enable or disable automatic payment authorization for future charges, with instructions for changing the stored payment account.
- `Your WebAccomplice Forms`: submit a new staff acceptable-use form and view previously submitted staff forms.

The supplied screenshot does not show profile-image upload or profile-image editing. That remains a separate missing reference, if the prototype supports it.

### Reports menu

The `Reports` navigation item opens a reporting and operational-history menu with these destinations:

- `Payments`
- `Email History`
- `Lessons, Fees, & More`
- `Forms`
- `Text Messages`
- `Activity Log`
- `Gift Certificates`
- `Account Check`
- `Customer Cancellations`

This menu shows that reporting covers financial activity, communication history, lesson/fee operations, forms, account health, gift certificates, and cancellations. The individual report screens and whether they are read-only, filterable, exportable, or corrective still need to be captured.

### Forms report

The Reports menu item `Forms` opens a **Form Report** workspace containing a long, selectable archive of submitted forms.

#### Page filters and sorting

- Year filters, with multiple years selectable at once.
- `Show deleted forms` filter.
- `Show only reviewed forms` filter.
- `Show only unreviewed forms` filter.
- Sort by date, with most recent first.
- Sort by student name.
- Sort by form title.
- `Submit` button to apply the selected sort order.
- Filter changes take effect immediately; resorting requires the Submit action.

#### Form-row actions and data

The report list includes:

- Selection checkbox and form record number.
- Student name.
- Form name/title.
- Time submitted.
- `Review` action.
- `PDF` action.
- `History` action.
- Reviewed indicator where applicable.

The captured examples include liability, photo/video/digital release, parent commitment/policies agreement, and other form titles.

#### Review and bulk document workflows

The written instructions establish these behaviors:

- Open a form by clicking its title or Review action.
- Mark a form reviewed from the form's review screen.
- Use `Check all` to select every form.
- Select a contiguous range by selecting the first form and Shift-clicking the last form.
- Download selected forms individually or as a ZIP file.
- Use the ZIP option for faster downloads and when downloading more than five forms.
- Select forms and create an analyzed form summary to compare answers across submissions/questions.
- Save the analyzed summary as a PDF through the browser's print/save-to-file workflow.

This is a formal document-review and records-management workflow, with audit/history and batch export capabilities in addition to simple form viewing.

### Individual form review

Selecting a form's `Review` action opens a full document-style review screen. The captured example shows:

- Submitted person name and submission timestamp.
- Branded form/document presentation.
- A legal release and waiver title with explanatory legal text.
- Filled child/minor and parent/legal-guardian fields.
- E-signature/printed-name and date fields.
- `Submit` action for the form.
- Separate `Reviewed` checkbox at the bottom of the document.

This distinguishes two states: the form can be submitted/signed by the family, and it can later be marked reviewed by the administrator. The review screen is therefore both a legal document renderer and an administrative review workflow.

### Text Report and conversation view

The Reports menu item `Text Messages` opens a **Text Report** page for an account.

Visible controls include:

- `View by time sent`: list every text ordered by time sent.
- `View by conversation`: list the latest text from each recipient.
- `Submit` to apply the selected page view.
- Search field with adjacent navigation/filter arrows.

The captured empty state says: `No text messages have been sent or received for this account.` This confirms account-scoped inbound/outbound text history and a conversation-oriented summary mode.

The current evidence supports a messaging history/report feature with a chat-like conversation grouping. It does not yet prove that the page supports composing, replying, or live two-way chat; those should remain separate until a send/reply screen is captured.

### Add Lessons to Your Schedule wizard

The Change Schedule workflow includes an **Add Lessons to Your Schedule** page organized into seven explicit steps:

1. Choose the block's start date, end date, start time, and end time.
2. Select the weekdays that apply, Monday through Sunday.
3. Choose the time interval between lessons, with visible options of 10, 12, 15, 20, 25, 30, 40, 45, and 60 minutes.
4. Select the lesson types permitted during the interval. Visible options include ISR Self-Rescue, Refresher, Maintenance, an ISR Self-Rescue weekly-fee option marked unavailable to parents, credited make-up lessons, and an option preventing parents from signing up for any lessons during the interval. A `Check all` control is provided.
5. Select a location from configured locations. The page links location management to `Settings → Locations`.
6. Identify whether the block starts a new session or continues an existing session.
7. Submit to create the lessons.

This wizard shows that scheduling is built around recurring blocks, parent booking permissions, location configuration, and session boundaries. The interval choice appears to control time between lessons; whether it represents lesson duration, buffer time, or both needs confirmation.

### Activity Log

The Reports menu item `Activity Log` opens a long, vertically scrollable audit history with a search field.

Entries are grouped by timestamp and record operational changes such as:

- Weekly-details status updates showing original and new lesson fees.
- Original and new attendance/status values, including a no-show with charge.
- Added lesson blocks with date range, time range, location, weekdays, and permitted lesson types.
- Deleted lesson blocks with date range and time range.
- Students removed from scheduled lessons, including the affected time and date range.
- Whether any students were impacted by a schedule deletion/change.

This is stronger than a general activity feed: it acts as an administrative audit trail that preserves what changed, the relevant schedule context, and sometimes the before/after state.

### Lesson/Student Reports

The Reports menu item `Lessons, Fees, & More` opens a **Lesson/Student Reports** dashboard. The captured view presents **Summary Reports** for a configurable date range, shown as `01/01/2026 - 12/31/2026`.

#### Report controls

- A control to change the report dates/years.
- A notice that the visible reports are summaries.
- `View Full Report` actions where detailed versions are available.
- `Print`, `Export`, and `Annual Comparison` actions on many report cards.

#### Visible report sections

- `Status Summary for Assigned Lessons`: took place, cancelled, and absent totals, with status breakdowns.
- `Number of Students`: student totals with a distinct-student detail link.
- `Total Number of Lessons`: location totals, overall totals, and multiple full-report formats.
- `Total Per Lesson Fees`: fee totals by location and consolidated totals.
- `Total Late Fees`: count and amount of late fees.
- `Total Registration Fees`: registration-fee total.
- `Makeup Lessons`: used, expired, and unused makeup-lesson breakdown.
- `Total Per-Lesson Discounts`: discount totals by location, with sorting by fee amount or lesson type.
- `Lessons Per Month`: assigned/unassigned monthly utilization bars.
- `Lessons Per Hour`: assigned/unassigned utilization bars by time of day.
- `Lessons Per Week`: assigned/unassigned utilization bars by dated week.

#### Full-report and breakdown options

The `Total Number of Lessons` section exposes these report variants:

- View Full Report by Instructor and Location.
- View Full Consolidated Report.
- Report with Lesson Times, Sorted by Student.
- Report with Lesson Times, Sorted by Time.
- Report with Lesson Times, Sorted by Time, With Balances.
- Grid Report with Lesson Times and Students.

Additional checkboxes expose attendance breakdown types on lesson/fee reports. This dashboard is a strong example of the prototype's administrative and financial orientation: lesson activity is presented primarily as operational volume, attendance/status, utilization, and revenue data.

### Support menu

The `Support` navigation item opens a help and feedback menu with these destinations:

- `User's Guide`
- `Index of Settings`
- `Diagnose Issues`
- `Contact`
- `Make a Suggestion`
- `Submit a Testimonial`
- `Latest Updates`

`Diagnose Issues` overlaps with the same named destination shown under `View Schedule`, so the app may expose a shared diagnostic workflow from multiple navigation contexts. That relationship needs verification.

### Lesson/time-slot cards

Each visible slot includes:

- Day, time, and location in a high-contrast header.
- A selection checkbox.
- Either an assigned-student state or an unassigned state.

Assigned slots show:

- `Remove Student` action.
- Student name link.
- Weeks remaining.
- Lesson count/position overall.
- Age and date of birth.
- Balance link.
- Last-invoice date link.
- Three visible status/action icons beneath the student details.

Unassigned slots show:

- `Assign Student` action.
- Weeks available.

### Bulk communication actions

Actions below the schedule operate on selected students:

- `Send Email`
- `Send Invoice`
- `Send Text Message`

The close-up screenshot confirms these are prominent home-screen actions grouped together beneath the daily schedule. Because the surrounding screen supports selecting students and displays student billing information, the likely workflow is contacting parent/guardian contacts associated with selected students; the exact recipient selection and message/invoice flow still need confirmation.

### Cross-screen guidance

The screen explains that expanding or contracting lessons affects an entire week and directs the user to a separate **Weekly Details** page for those operations.

A `Mobile Page` link is also visible, indicating a separate mobile-oriented screen or layout.

## Navigation map observed so far

```text
Signed-in shell
├── View Schedule
│   ├── Weekly Details (mentioned, not captured)
│   ├── Daily Details (captured)
│   ├── At-A-Glance
│   ├── Entire Schedule
│   ├── Permissions
│   ├── Diagnose Issues
│   └── Session Start Dates
├── Change Schedule
│   └── Add Lessons to Your Schedule
│       ├── Date/time block
│       ├── Weekday selection
│       ├── Lesson interval
│       ├── Lesson-type permissions
│       ├── Location
│       ├── Session start/continuation
│       └── Create lessons
│   └── Weekly Details (mentioned, not captured)
├── Students
│   └── View Students
│       ├── Add a new student
│       ├── Group students by account
│       ├── Run an account check
│       ├── Student Info
│       ├── Add Sibling
│       ├── Archive
│       ├── Account Details
│       ├── Bulk communication and invoice actions
│       ├── Merge duplicate students
│       ├── Send "No Deposit" Link
│       ├── Create Mailing Labels
│       └── Export Unformatted Student Data
│           └── Account Details
│               ├── Account summary
│               ├── Linked students and student-specific lesson fees
│               ├── Automatic invoicing
│               ├── Payments, credits and charges
│               ├── Schedule with lesson fees
│               ├── Forms
│               ├── Profile summary
│               ├── Portal page
│               └── Prior-year account summary
├── Settings
│   ├── Locations
│   ├── Lesson Types
│   ├── Fees/Payments
│   ├── Customer Pages
│   ├── Emails/Invoices
│   ├── Text Messages
│   ├── Forms
│   ├── Clean Up & Reset
│   └── Your Account
├── Reports
│   ├── Payments
│   ├── Email History
│   ├── Lessons, Fees, & More
│   ├── Forms
│   ├── Text Messages
│   ├── Activity Log
│   ├── Gift Certificates
│   ├── Account Check
│   └── Customer Cancellations
└── Support
    ├── User's Guide
    ├── Index of Settings
    ├── Diagnose Issues
    ├── Contact
    ├── Make a Suggestion
    ├── Submit a Testimonial
    └── Latest Updates
├── Reports
├── Support
├── Options
├── Calendar
│   └── Select date → Daily Details for selected day
├── Legend
├── Printable
│   └── Weekly / monthly / other report downloads
├── Info
└── Mobile Page
```

## Behavior to verify with additional screenshots

- Whether `View Schedule` opens Daily Details directly or first opens a date/calendar selector.
- Whether the Calendar panel remains open after selecting a date or navigates directly to Daily Details.
- Whether dates without lessons are disabled, hidden, or simply styled differently.
- Whether the calendar can navigate beyond the visible months or loads a fixed schedule range.
- Which report types are offered under Printable beyond weekly and monthly.
- Whether reports are generated immediately or require date/location/report filters first.
- Whether monthly reports summarize the same student/contact/balance fields or use a different layout.
- The meaning of the visible red day/status marker in the weekly PDF.
- Whether printable reports can be emailed, downloaded only, or sent directly to a printer.
- What each Schedule Viewer destination displays and whether it is read-only or supports schedule changes.
- Whether `At-A-Glance` and `Entire Schedule` differ by date range, detail level, or both.
- Whether the weekly grid includes all weekdays beyond the visible Monday–Thursday area or uses horizontal scrolling.
- Whether selecting `Assign Student` is scoped to one day/time cell or can apply across repeated weekly slots.
- Whether `Expand Lessons` and `Contract Lessons` shift all lessons, only selected lessons, or only unassigned availability.
- Whether the week-level lesson actions require confirmation and whether they create a change history or notification.
- What each Students-view row color represents.
- Whether `View students grouped by account` changes the table structure or only the sort/grouping.
- What an `account check` validates and whether it changes records or only reports issues.
- Whether `Student Info`, `Account Details`, and `Add Sibling` open separate screens or inline workflows.
- Whether an account can contain multiple parent/guardian contacts in addition to multiple linked students.
- Whether changing a student-specific lesson fee affects only future charges or also recalculates existing charges.
- Whether the automatic-invoice checkbox saves immediately or requires an explicit save action.
- What fields and actions appear in each expandable payments, schedule, and forms section.
- What `View Profile Summary` and `View Portal Page` show and which role can access the portal.
- Whether prior-year account summaries are read-only snapshots or editable historical records.
- The meaning of the notification-date abbreviations and the green opt-in indicator.
- Whether bulk actions apply only to checked students and what confirmations are required for archive/merge.
- What the `No Deposit` link contains and when it is available.
- Whether `Export Unformatted Student Data` downloads immediately or opens export options.
- What can be configured under each Settings destination and whether changes affect existing records.
- Whether `Clean Up & Reset` contains reversible maintenance tools or destructive account operations.
- Whether Fees/Payments settings save immediately, require a bottom-level Save action, or use section-level persistence.
- Whether custom fees override lesson-type/location fees and how effective dates are handled.
- Whether deposit and signup-payment settings are enforced consistently across portal, invoice, and staff-created enrollments.
- Whether upcoming-fee display and payment options are account-specific or global.
- Whether sibling discounts apply before or after deposits, packages, credits, and custom fees.
- Which provider integrations are actually active versus merely configurable, and how payment failures/reconciliation are handled.
- Whether packages and gift certificates have separate customer purchase, redemption, expiration, and reporting workflows.
- What controls are available under Settings → Text Messages and whether text templates share the email event/timing model.
- Whether email notification preferences are global, per account, per student, per lesson type, or overridden at send time.
- How combined Forms/Invoice messages choose wording and suppress duplicate notifications.
- Whether outgoing-email edits are versioned or immediately affect already queued messages.
- Whether Your Account includes profile identity, logo/profile image, business details, or only security, billing, and staff compliance.
- Whether password reset is immediate or requires a current-password/re-authentication step.
- Whether form credits, payment plans, and future-payment authorization are account-wide or tied to a specific customer account.
- What each Reports destination displays, filters, exports, or changes.
- Whether the Lessons/Fees reports use one shared date range across every card or allow card-specific ranges.
- What the colored status/fee categories mean and whether their legends are available through the Legend utility.
- What `Annual Comparison` compares and whether it supports arbitrary years.
- What attendance breakdown type 1 and type 2 represent.
- Whether full reports open in the same page, a new page, a print view, or a downloadable file.
- Whether the Forms report is accessible from both Reports → Forms and Settings → Forms with different permissions or purposes.
- Whether opening a submitted form allows editing or only review of its saved answers.
- Whether `Submit` on a reviewed form creates a new version, resubmits the existing form, or only saves administrative changes.
- Whether the `Reviewed` checkbox records reviewer identity and timestamp in History.
- Whether signatures are typed, drawn, uploaded, or captured through a separate signing step.
- What validation is applied to required legal fields before submission.
- Whether reviewed status is reversible and whether the reviewer identity/time is stored in History.
- What the form History view contains and whether it includes prior versions or only review events.
- Whether analyzed summaries preserve selected-form context when printed or downloaded.
- Whether ZIP downloads use generated filenames, include PDFs only, and retain form metadata.
- Whether `Payments`, `Forms`, `Email History`, and `Text Messages` reports share a common history model.
- What `Account Check` validates and whether it duplicates the Students-view account check.
- Whether `Customer Cancellations` is a historical report, an action queue, or both.
- Whether `User's Guide`, `Index of Settings`, and `Latest Updates` are static pages or searchable resources.
- Whether `Contact`, `Make a Suggestion`, and `Submit a Testimonial` send messages inside the app or open external channels.
- Whether Reports and Support `Diagnose Issues` resolve to the same workflow as the Schedule Viewer version.
- Whether Text Report search matches message text, recipient, date, or all three.
- Whether `View by conversation` opens a full thread or only shows the latest message per recipient.
- Where users compose and send new texts, and whether replies can be sent from this view.
- Whether inbound replies are captured automatically and how delivery/failure states are represented.
- Whether Add Lessons creates one recurring series or individual editable lesson records.
- Whether the interval is lesson duration, gap between lessons, or a combined scheduling cadence.
- Whether the selected lesson types control parent visibility, parent self-booking, fee rules, or all three.
- What validation prevents overlapping blocks, invalid dates, or insufficient time for the selected lesson types.
- Whether session start/continuation affects reports, fees, forms, or student progress history.
- Whether Activity Log entries include the acting user, affected account, exact record IDs, or links to the changed record.
- Whether the audit history is immutable and whether entries can be filtered by action type, student, location, or date.
- Whether fee/status changes show who authorized the change and whether notifications were sent.
- Whether `Permissions` and `Diagnose Issues` are operational reports, validation tools, or editable workflows.
- Whether `Session Start Dates` is a report, a filter, or a setup/configuration view.
- Whether the utility icons open pages, print dialogs, or inline panels.
- The meaning of the three status/action icons beneath each student.
- Whether selecting a student checkbox enables or changes the bulk communication actions.
- Whether email, invoice, and text actions target the selected student's parent/guardian, the student, or another configured contact.
- Whether each action opens a compose/review screen, sends immediately, or uses a saved template.
- Whether invoices can be sent independently of email/text and whether the invoice action uses the visible balance or last-invoice data.
- The exact rules behind `weeks remaining`, `weeks available`, balances, and invoice links.
- Whether `Remove Student` requires confirmation and whether it acts on one lesson or a larger schedule range.
- Whether the weather/day-condition checks represent attendance, permissions, or lesson conditions.
- The relationship between the desktop screen and `Mobile Page`.

## Screenshot-capture convention

Future reference images should be saved in `docs/reference/prototype-app/` using descriptive names such as `weekly-details.png` or `student-profile.png`. Add each image to the evidence archive and update the relevant navigation and feature sections in this document.

## Demonstrated walkthrough transcripts — 2026-12-10

Two user-supplied transcripts from walkthrough recordings are preserved verbatim in the evidence archive. Their timestamps are relative to each recording. Spanish speech is transcribed with automatic recognition and some English product terms are phonetic; treat wording as a lead to review in the recording, not a precise specification. Speaker labels are local to transcript segments and are not matched across recordings. The requests below are grouped into task-sized evidence topics; they are not yet approved implementation commitments.

| ID | Reference | Record type | What it establishes |
| --- | --- | --- | --- |
| `WALK-0931-01` | [09:31 walkthrough transcript](reference/prototype-app/2026-12-10-walkthrough-transcript-0931.txt) | Demonstrated product walkthrough / discussion | Scheduler roster speed and open-slot handling, payment provider/design discussion, waitlist and launch/testing context, parent signup data/marketing attribution, calendar visual feedback |
| `WALK-0950-01` | [09:50 walkthrough transcript](reference/prototype-app/2026-12-10-walkthrough-transcript.txt) | Demonstrated product walkthrough / discussion | Course/session setup feedback, payment-plan requirements, session-type and location configuration, legal forms versus daily BUDS, PDF upload/signature/history workflow, branding/profile assets |

### Task index from the 09:31 walkthrough (`WALK-0931-01`)

- **Fast roster changes and vacancy handling** — 00:00:05–00:01:53. While viewing a Course in the calendar/scheduler, add an arbitrary student directly to that Course with minimal navigation. When a parent reports an absence, offer a fast choice to leave the Session open or repurpose/cancel it (the transcript's “maintenance” wording is uncertain). Context should carry through so the teacher does not have to reselect the Course or enrollment type.
- **Payment configuration and external providers** — 00:02:04–00:03:12; 00:09:06–00:09:42. PayPal connection is asked about; invoice design work is discussed as an existing base needing refinement. This is a request/question, not evidence that provider integration is approved or implemented. Preserve the current decision that provider OAuth/checkout/webhooks need explicit scope review.
- **Waitlist status** — 00:03:16–00:03:34. Waitlist work is said to be unfinished; the exact behavior and expected delivery are not specified here.
- **Timeline, preview, and broader instructor testing** — 00:03:40–00:07:40. The client wants to start trying the app, involve three more teachers, and run a realistic end-to-end review; daily one-hour progress meetings are proposed in the conversation. A May-season launch and later student migration are mentioned as a scenario, not a settled release plan. The transcript says the preview was already live at that time; this is historical context, not current environment evidence.
- **Parent registration fields and marketing attribution** — 00:08:03–00:09:00. Request to collect a household address because instructors with multiple locations use geography, plus a “how did you hear about me?” source question. Exact field placement, privacy/retention, optionality, and allowed answer choices remain open.
- **Calendar visual design** — 00:10:00–00:10:27. Calendar layout is described positively, while colors and typography need refinement. No specific palette or type scale is given.
- **Instructor onboarding walkthrough recording** — 00:11:24 onward. They propose recording an instructor's process from a fresh start; the supplied transcript ends before that walkthrough is captured.

### Task index from the 09:50 walkthrough (`WALK-0950-01`)

- **Instructor photo / business identity** — 00:08:20–00:08:27; 00:50:53–00:52:25. Request to show an instructor photo alongside a logo and to make the instructor profile photo editable. Existing branding work may overlap; verify the precise target surface before changing it.
- **Course schedule counts and capacity feedback** — 00:11:27–00:11:54. Show the total scheduled training days/sessions implied by selected weekdays and season length (example: Monday–Thursday for six weeks = 24). Meaning of “slots” in the source is unclear; distinguish total planned Sessions from per-Session capacity and Course enrollment capacity.
- **Course price entry reliability** — 00:12:37–00:13:43. Decimal point entry did not work in a price field; Enter unexpectedly created/saved a Session before the user finished editing. Follow-up asks for payment terms on the Course. This is a walkthrough bug observation; affected field and current status need rechecking.
- **Installment plan options and due-date rules** — 00:13:43–00:15:18; 00:28:27–00:29:19. Request for instructors to choose a number of payments (examples: two or three), define first/subsequent payment percentages or amounts, and set due timing relative to the Session start (example: one week before, with one day before as another possible option). The client says payment handling should remain manual/flexible because teachers use different practices. Exact Course/enrollment/session anchor, equal/unequal installments, overdue behavior, parent visibility and reminder policy remain unresolved; align with `docs/BILLING_AND_GROUP_SESSIONS.md` before implementation.
- **Session type catalog and setup** — 00:23:22–00:29:08; 00:50:53–00:53:42. Wants teachers to define the kinds of offerings they provide (examples include refresh/maintenance, baby, adult; some recognized words are uncertain), durations and working days, then select them when creating schedule entries. Discussion suggests an `Other` choice can route to settings to configure a type. Also mentions branded student terminology, preset locations, and pool/location photo plus map reused in Courses. This intersects existing Course types/branding/location work and needs a screen-level gap check.
- **Empty-session actions and waitlist separation** — 00:21:02–00:23:25; 00:25:53–00:26:42. Questions the purpose of canceling one Session and whether controls should be hidden when no students are enrolled. Waitlist is described as a separate list from all students; requests a clearer waitlist view, but no acceptance behavior is specified.
- **Form builder guidance and validation** — 00:30:01–00:33:51. Questions where forms are found/created, asks for clearer required-field indication, and distinguishes the daily health-check/document flow (“BUDS,” ASR uncertain) from legal/custom forms.
- **Importable legal documents and verifiable signatures** — 00:34:19–00:49:42. Wants instructors to upload their existing PDF forms/waivers, present each to parents enrolling in the relevant Course, require an explicit read/acknowledgment checkbox and signature/submit, and retain confirmation/history showing who signed and when. Each instructor has multiple different forms (examples include liability and photo permission), which should be reusable rather than rebuilt question by question. PDF field detection/editing is floated as a possibility, not a definite requirement. The client distinguishes these legal documents from daily BUDS, which currently works adequately. Prioritize provenance/history and reliable completion evidence; exact legal wording, versioning, upload-to-field mapping and signature methods need discovery. This overlaps existing forms/PDF work and open signing questions in `docs/UX_AUDIT_2026-12-09.md`.
- **Invoice/receipt design flexibility** — 00:50:53–00:51:29. Positive feedback on editing document appearance for cases such as scholarship invoices. This is evidence for editable output presentation, not a new payment integration requirement.
- **Course/location assets** — 00:51:29–00:53:42. Repeats requests for editable instructor photo, configured Course/session types, and location pool photo/map. Confirm what is already implemented in local settings and public/profile surfaces before creating work.

### Cross-transcript handling notes

- Similar payment-plan discussion appears in both recordings. Keep one candidate task and attach both evidence IDs rather than duplicating backlog items.
- The 09:31 transcript's PayPal question does not supersede the dated payment decisions. The 09:50 transcript reinforces manual flexibility in payment terms; provider integrations remain a separate explicit decision.
- Treat “maintenance,” “ISR/ISA,” “BUDS,” “bots/forms,” and some course-type names as uncertain ASR where context does not make the intended term clear. Re-listen to the relevant excerpt before using those exact labels in UI.
- Work task by task: first confirm overlap with local source and existing module TODOs, then turn only the selected topic into an implementation ticket. Keep all other observations as reference context until selected.
