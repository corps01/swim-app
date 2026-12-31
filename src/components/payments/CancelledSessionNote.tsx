import { useAuth } from '../../hooks/useAuth'
import type { SessionOutcome } from '../../lib/api/schedule'
import { amountLabel } from '../../lib/scheduleText'
import { outcomeReason } from '../../lib/sessionBilling'
import { StatusBadge } from '../ui'

/** Shown on a plan whose Session was cancelled. The amounts stay as the instructor saved them. */
export function CancelledSessionNote({ outcome, billed }: { outcome: SessionOutcome; /** The plan still charges for the Session itself. */ billed: boolean }) {
  const { isInstructor } = useAuth(), bill = outcome.billing
  const credit = bill?.kind === 'credit' && bill.state === 'recorded' && ` A ${amountLabel(bill.amount, bill.currency)} credit was recorded for it.`
  return <div className="mt-2 grid gap-1 text-sm">
    <StatusBadge tone="attention">Session cancelled</StatusBadge>
    <p className="text-slate-600">{outcomeReason(outcome)}.{credit}{billed && !isInstructor && ' Check with your instructor before you pay for it.'}</p>
  </div>
}
