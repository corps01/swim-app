import type { StatusTone } from '../components/ui'
import type { BillingState, SessionOutcome } from './api/schedule'

export const billingStates: Record<BillingState, [tone: StatusTone, label: string]> = {
  recorded: ['neutral', 'Recorded'], needs_review: ['attention', 'Needs review'], ready: ['attention', 'Refund not sent'], sending: ['neutral', 'Waiting for provider'],
  refunded: ['positive', 'Refunded'], failed: ['danger', 'Refund failed'], voided: ['neutral', 'Removed'], settled: ['neutral', 'Handled'],
}
export const outcomeReason = (o: SessionOutcome) => o.kind === 'no_show' ? 'Missed Session'
  : o.by === 'instructor' ? 'Cancelled by the instructor' : o.timing === 'late' ? 'Cancelled after the deadline' : 'Cancelled on time'
export const isUnusedCredit = (o: SessionOutcome) => o.billing?.kind === 'credit' && o.billing.state === 'recorded'
/** The cancellation behind a plan for one Session, unless the student booked it again. */
export const cancelledSession = (outcomes: SessionOutcome[], courseId: string, date: string) =>
  outcomes.find(o => o.kind === 'cancelled' && !o.rebooked_at && o.class_id === courseId && o.date === date)
