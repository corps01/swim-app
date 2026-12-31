import type { StatusTone } from '../components/ui'
import type { BillingState, SessionOutcome } from './api/schedule'

export const billingStates: Record<BillingState, [tone: StatusTone, label: string]> = {
  recorded: ['neutral', 'Recorded'], needs_review: ['attention', 'Needs review'], ready: ['attention', 'Refund not sent'], sending: ['neutral', 'Waiting for provider'],
  refunded: ['positive', 'Refunded'], failed: ['danger', 'Refund failed'], voided: ['neutral', 'Removed'], settled: ['neutral', 'Handled'],
}
export const outcomeReason = (o: SessionOutcome) => o.kind === 'no_show' ? 'Missed Session'
  : o.by === 'instructor' ? 'Cancelled by the instructor' : o.timing === 'late' ? 'Cancelled after the deadline' : 'Cancelled on time'
