# Notifications and messages

Updated December 30, 2026. Migrations 69 and 70 are local only until applied. Migrations 47, 49 and 57 are live.

[notificationEvents.ts](../supabase/functions/_shared/notificationEvents.ts) lists every kind, who gets it, its default text, channels and link. `private.message_kinds` holds the same list in the database, and `messages.mjs` checks that the two agree.

## Rules

- Each recipient gets one inbox row per event. The `dedupe` key stops repeats.
- `notification_deliveries` holds one row per channel: waiting, sent, delivered, failed, skipped or cancelled, with a reason. Sent means the provider accepted it. Delivered needs the provider's confirmation.
- Service notices about bookings, schedules and payments always stay in the inbox. Every other channel can be turned off per kind.
- Email needs a confirmed address and recorded consent. Texts need a confirmed phone and recorded consent. Changing the address or phone clears the consent. A STOP reply turns texts off.
- Quiet hours hold push, email and texts. A cancelled or moved Session, or a cancelled Course whose next Session starts before quiet hours end, still sends push and email at once.
- Notices older than 48 hours are not sent outside the app.
- The worker checks the notice again just before sending. A moved, cancelled or replaced Session drops its waiting notice.
- Entry details never leave the app. A message can say they are ready, never what they are. Saving wording, notes or announcements that contain a gate code is refused.
- Reminder, alarm and check-in times come from `get_family_sessions` or `get_instructor_sessions`, never from weekly rules.

## What instructors control

- Wording per kind and channel, with placeholders and a preview.
- 7-day and 24-hour reminders, separately.
- Announcements to all families, courses, one Session, a location or chosen families. Preview, a test to themself, then one confirmed send. Ten sends a day.
- Delivery history for their own messages.

## Setup

1. Apply 69 and 70, then deploy `notification-worker` and `send-form-reminders` together. Until one of them runs, no push goes out.
2. Migration 69 adds the cron job `deepgoal-reminders`, which writes due notices every five minutes. It sends nothing.
3. Call `notification-worker` every minute with `x-worker-secret` equal to `NOTIFICATION_WORKER_SECRET`.
4. Set these function secrets for the channels you use. A missing one records "not set up" and sends nothing.
   - Email: `RESEND_API_KEY`, `NOTIFICATION_FROM`
   - Text: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`
   - Push: `ONESIGNAL_APP_ID`, `ONESIGNAL_REST_KEY`
   - Links: `PUBLIC_APP_URL`
5. Turn on a phone provider in Supabase Auth before anyone can confirm a number.
6. Use provider test accounts first. Never replay 09, 33, 47 or 49 after 69.

## Limits

- No provider has been contacted. Checks use stand-in replies.
- A change made in the moment between the last check and the provider call can still go out.
- Several listed kinds have no sender yet. `messageLabels.ts` names them.
- Instructors' own wording has no separate Spanish version.
- The phone alarm is separate from push. Someone who sets it to 24 hours can get both.
