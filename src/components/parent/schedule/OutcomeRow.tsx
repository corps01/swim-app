import type { SessionOutcome } from '../../../lib/api/schedule'
import { billingStateLabel, instantLabel } from '../../../lib/scheduleText'
import { StatusBadge } from '../../ui'

/** A cancelled or missed Session and what happened to the money. */
export function OutcomeRow({ outcome, heading = true }: { outcome: SessionOutcome; heading?: boolean }) {
  const cancelled = outcome.kind === 'cancelled'
  return <div className="grid min-w-0 gap-1 break-words text-sm">
    {heading && <>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-semibold text-on-surface">{instantLabel(outcome.starts_at, outcome.timezone)}</span>
        <StatusBadge tone={outcome.corrected_at || cancelled ? 'neutral' : 'attention'}>{outcome.corrected_at ? 'Corrected' : cancelled ? 'Cancelled' : 'Missed'}</StatusBadge></p>
      <p>{outcome.student} · {outcome.course}</p>
    </>}
    <p className="text-on-surface-variant">{cancelled
      ? `Cancelled ${outcome.by === 'instructor' ? 'by the instructor' : outcome.timing === 'late' ? 'after the deadline' : 'before the deadline'} on ${instantLabel(outcome.created_at, outcome.timezone)}`
      : outcome.corrected_at ? 'First marked as missed, then corrected by the instructor.' : 'Marked as missed by the instructor.'}</p>
    <p className="font-semibold text-on-surface">{billingStateLabel(outcome)}</p>
    {outcome.reason && <p className="text-on-surface-variant">Reason: {outcome.reason}</p>}
    {outcome.correction_note && <p className="text-on-surface-variant">Correction: {outcome.correction_note}</p>}
    {outcome.rebooked_at && <p className="text-on-surface-variant">Booked again later.</p>}
  </div>
}
