import type { CoursePolicy, OutcomeKind, ProblemReason, SessionCard, SessionOutcome, WeeklyCard } from './api/schedule'
import { calendarDateLabel } from './instructorCalendar'

/** Shared wording for dated Sessions, so every screen names a time, a problem and a policy the same way. */
const reasons: Record<ProblemReason, string> = {
  not_found: 'This Session is no longer on the schedule.', past: 'This Session already started.', cancelled: 'This Session is cancelled.',
  closed: 'This course is not taking bookings.', age: 'This student is outside the course age range.', already_booked: 'This student already has a Session in this course that day.',
  overlap: 'This student has another Session at that time.', full: 'No places left.', reserved: 'The last place is held for a waitlist offer.',
  original_changed: 'The original Session changed.', unavailable: 'This time is not available.', deadline: 'The change deadline has passed. You can still cancel, or contact the instructor.',
  already_requested: 'You already asked for this. Open My bookings to see it.', not_listed: 'Ask the instructor for the course code to enroll.',
  midnight: 'A Session has to end on the same day.', occupied: 'Another Session with students is at that time.',
  session_changed: 'The time or place changed after the family asked. Decline it so they can choose again.',
}
export const problemText = (reason: ProblemReason) => reasons[reason] ?? reasons.unavailable

export function clockLabel(clock: string): string {
  const [hour, minute] = clock.split(':').map(Number)
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, hour, minute)))
}
export const zoneLabel = (timezone: string, at: string | Date = new Date()) =>
  new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName: 'short' }).formatToParts(new Date(at)).find(p => p.type === 'timeZoneName')?.value ?? timezone
export const sessionDateLabel = (date: string) => calendarDateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })
export const weekdayLabel = (day: number, style: 'long' | 'short' = 'long') =>
  new Intl.DateTimeFormat(undefined, { weekday: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, day)))
/** "Mon, Jan 4 · 9:00 AM" or "Mondays · 9:00 AM", always in the course's own time. */
export function whenLabel(card: SessionCard | WeeklyCard): string {
  return 'date' in card ? `${sessionDateLabel(card.date)} · ${clockLabel(card.start)}` : `${weekdayLabel(card.day)}s · ${clockLabel(card.start)}`
}
export const instantLabel = (iso: string, timezone: string) =>
  new Intl.DateTimeFormat(undefined, { timeZone: timezone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(iso))

export const amountLabel = (amount: number | null, currency: string) =>
  amount == null ? '' : new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(amount))
export function outcomeLabel(kind: OutcomeKind, amount: number | null, currency: string): string {
  const money = amountLabel(amount, currency)
  return kind === 'none' ? 'No charge or credit' : kind === 'review' ? 'The instructor reviews it' : `${money} ${kind}`
}
export function hoursLabel(hours: number): string {
  return hours >= 48 && hours % 24 === 0 ? `${hours / 24} days` : `${hours} ${hours === 1 ? 'hour' : 'hours'}`
}
/** Three short lines: before the deadline, after it, and a missed Session. */
export function policyLines(policy: CoursePolicy): { label: string; value: string }[] {
  const limit = hoursLabel(policy.cutoff_hours)
  return [
    { label: policy.cutoff_hours ? `Cancel at least ${limit} before` : 'Cancel before it starts', value: outcomeLabel(policy.on_time, policy.on_time_amount, policy.currency) },
    ...(policy.cutoff_hours ? [{ label: `Cancel less than ${limit} before`, value: outcomeLabel(policy.late, policy.late_amount, policy.currency) }] : []),
    { label: 'Missed Session', value: outcomeLabel(policy.no_show, policy.no_show_amount, policy.currency) },
  ]
}
/** What happened to the money, in one line. */
export function billingStateLabel(outcome: SessionOutcome): string {
  const bill = outcome.billing
  if (!bill) return 'No charge or credit'
  const money = amountLabel(bill.amount, bill.currency)
  switch (bill.state) {
    case 'recorded': return bill.kind === 'fee' ? `${money} fee added to the balance` : `${money} credit recorded`
    case 'ready': return `${money} refund waiting for the instructor`
    case 'sending': return `${money} refund sent. Waiting for the provider.`
    case 'refunded': return `${money} refunded`
    case 'failed': return `${money} refund did not go through`
    case 'voided': return 'Removed after a correction'
    case 'settled': return 'Closed by the instructor'
    default: return 'Waiting for the instructor to review'
  }
}
