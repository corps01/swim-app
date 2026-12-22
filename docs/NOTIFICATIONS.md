# Notifications · 2026-12-16

[Registry](../supabase/functions/_shared/notificationEvents.ts) defines eligible recipient roles, safe copy, category, severity, routes and channels. Routine events use inbox and push. Transactional events add email. Time-sensitive events can also use SMS. Both email and SMS start off. Messages and reviews use Account until their own routes exist.

## Producer inventory

P means affected linked parents. I means owning instructor. Each recipient gets one row. The first two rows feed migration 47. Migration 49 adds the in-app sources described below. This inventory also includes future events.

| Source and transition | Recipient | Stable occurrence |
|---|---|---|
| Booking request → review, approval, decline or competing request closure (41–43, 46) | I request, P + I accepted, P closed | Existing booking ID and transition |
| PayPal order capture and verified webhooks (41, 44–45) | P receipt or failure, I paid, both refund | Existing payment and transition, refund event and role with refund ID uniqueness |
| Code, invite, direct roster or slot enrollment pending, active, retired, parent cancellation | P + I | Enrollment ID and committed transition revision. Suppress confirmation when booking approval already covers it |
| Waitlist join, spot offer, expiry, accept, decline, removal (33) | P entry and offer, I response, both expiry | Entry and offer revision or durable outbox ID |
| [Instructor opening](INSTRUCTOR_WAITLIST.md) approved (57) | Subscribed parent | Subscription, rule, season and start time. Inbox only, opens booking review |
| Course edit, closure, cancellation, facility change, recurring assignment or removal, date exception changed, cancelled or restored (33–34) | P affected by change, I for parent slot claim | Outbox or schedule notice ID per affected recipient |
| Session reminder, daily agenda, BUDS due (09, 27, local alarms) | P check-in, P or I agenda | Course, student, Session instant, reminder kind or recipient-local digest date |
| Form assignment, seasonal signature, daily submission or correction (07, 10, 21, 36) | P required, P + I signed, I check-in | Assignment version or submission revision. Use pool date for BUDS |
| Attendance, progress/photos and cheers (05–06, 11, 20) | P record or progress, I cheer | Attendance revision, published log ID or cheer ID |
| Enrollment price override, Session plan, invoice, due or overdue, manual record, provider reconciliation, document attached (25–26, 32) | P changes and documents, I unpaid follow-up | Billing history ID, obligation and due-date threshold, record or receipt ID. Installment previews do not create debt |
| Seller connected, restricted or disconnected (45) | I | Seller status transition revision |
| Contact, credentials, security change | Account owner | Confirmed Auth change ID. Auth owns signup verification and recovery emails |
| Direct message, parent review | Recipient, reviewed I | Message or review ID. No persisted producer found |

Browsing discovery, map searches, code lookups, QR sharing, draft edits, branding, student/profile photo edits, notification settings, report views, exports, PDF previews, read receipts and checkout opens have no independent alert. Notify on resulting committed changes only. No BUDS answers, signatures, signed URLs or payment details belong in external copy.

## In-app review

The shared header polls unread totals every 30 seconds while visible and refreshes on return. Opening the bell loads five recent items for All, Unread or Action needed. Action needed includes action-severity events, requests, waitlist joins, account changes, failed payments and overdue balances. It filters historical notices, so reading an item does not resolve it. The instructor booking count separately reflects current pending_review rows and opens Calendar for review. The center at `/notifications` shares the dropdown design and filters, adds Bookings, Payments, Schedule/BUDS and Account filters, and shows full messages with timestamps in pages of 25. Filter and page are URL parameters. Mark all applies to the entire signed-in inbox across categories. Settings → Notifications controls future visibility. Public previews have no bell.

Existing booking and PayPal rows work with migration 41. Apply 47 for opt-out and delivery logging, then 49 for additional in-app events. No worker, external credentials or device registration are needed for the inbox. Migration 49 is independent of 48. New sources start at installation without a historical import.

- Course-code enrollment, waitlist and course outbox updates, schedule changes and recurring time assignments. Schedule read acknowledgments sync both ways.
- Mandatory seasonal forms at assignment or enrollment, signed forms, daily BUDS submissions and reminders when the existing job creates a reminder log.
- Progress, cheers, attendance marks, plan and price updates, manual records, receipt attachments and profile name or phone changes.

Migration 49 stores course context with a registry event type. The client supplies the headline and action text. It writes only the in-app delivery log for these sources. The existing job still determines BUDS reminder eligibility. Independent timed reminders, billing deadlines, security events, seller changes, messages, reviews and native device integration remain open.

## Integration

Call [notifyUser](../supabase/functions/_shared/notifications.ts) from trusted code with a service client, event name, stable occurrence and server-resolved recipient. Retry false results with the same occurrence. Do not use timestamps generated on retry. Keep existing SQL booking and settlement writers as the only producers for their events. The new insert triggers apply visibility immediately and enqueue channels in the same transaction. The worker rechecks consent. For historical or unprocessed rows with null category, severity or route, use resolveEvent(type, role) in the client. Filter hidden rows via RLS. Existing is_read updates and Realtime remain available.

Keep send-form-reminders and native alarms running independently until replacing each source. Switch off its old push path when connecting that source. Never double-publish a schedule or waitlist outbox event.

## Optional external worker setup

1. Apply 47 after 46. Deploy notification-worker with a strong private NOTIFICATION_WORKER_SECRET. Schedule a trusted POST to /functions/v1/notification-worker with x-worker-secret every minute. Each invocation claims up to 12 channel rows. Increase invocation frequency for backlog. Never expose scheduler or provider keys to the SPA.
2. Supabase supplies SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Optional HTTPS PUBLIC_APP_URL adds external links. Configure RESEND_API_KEY and NOTIFICATION_FROM for email, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM for SMS, ONESIGNAL_APP_ID and ONESIGNAL_REST_KEY for OneSignal. Missing credentials record skipped_unconfigured without sending. Use a sandbox before enabling real delivery.
3. Set owner preferences in notification_preferences. SMS requires sms_enabled, sms_phone matching a verified Supabase Auth phone in international E.164 format and sms_timezone (IANA). Quiet hours default to 21:00–08:00 local and suppress delivery. Equal boundaries block all day. Provider STOP handling and app consent synchronization need verification before rollout.
4. Native clients call register_notification_device(p_platform,p_provider,p_token) after consent and unregister_notification_device(p_provider,p_token) before sign-out or rotation. Use android or ios and onesignal, fcm or apns. Refresh tokens on ownership conflict. The legacy profile player ID is separate. Only OneSignal sends today. Add providers in PushChannelAdapter for FCM/APNs.
5. Inspect notification_deliveries as service role. Sent means provider acceptance or inbox insertion. Push status aggregates devices. Failed and skipped rows are terminal. Claims interrupted for ten minutes become failed on the next run. Reconcile uncertain submissions before any manual resend. Queue-trigger exceptions emit database warnings and preserve the business write. Monitor for missing rows.
