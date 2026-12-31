import { useRef, useState } from 'react'
import { useLoaded } from '../../../hooks/useLoaded'
import { cancelSessionBooking, previewCancellation, type FamilySession, type SessionOutcome } from '../../../lib/api/schedule'
import { scheduleError } from '../../../lib/familySchedule'
import { instantLabel, outcomeLabel } from '../../../lib/scheduleText'
import { AlertMessage } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonLine } from '../../ui/LoadingSkeleton'
import { TextArea } from '../../ui/TextArea'

/** The consequence first, then the choice. */
export function CancelSession({ session, onKeep, onCancelled }: { session: FamilySession; onKeep: () => void; onCancelled: (outcome: SessionOutcome) => void }) {
  const key = { classId: session.class_id, baseDate: session.base_date, baseStart: session.base_start }
  const { data, error, loading, reload } = useLoaded([session.class_id, session.child_id, session.base_date, session.base_start].join(), () => previewCancellation(key, session.child_id))
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const lock = useRef(false)
  async function cancel() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setProblem('')
    try { onCancelled(await cancelSessionBooking(key, session.child_id, reason.trim() || undefined)) } catch (err) {
      setProblem(scheduleError(err))
      lock.current = false
      setBusy(false)
      reload()
    }
  }
  return <div role="group" aria-label="Cancel this Session" className="grid gap-4 rounded-2xl bg-surface-container-low p-card-padding">
    <h2 className="text-lg font-bold">Cancel {session.student}’s Session?</h2>
    {error && !data ? <><AlertMessage>{scheduleError(error)}</AlertMessage>
      <div className="flex flex-wrap gap-2"><ActionButton variant="secondary" onClick={reload}>Try again</ActionButton><ActionButton variant="ghost" onClick={onKeep}>Keep Session</ActionButton></div></>
      : !data ? <SkeletonLine label="Checking the cancellation policy" />
        : <>
          <div className="grid gap-1 text-sm">
            <p><strong>{outcomeLabel(data.outcome, data.amount, data.currency)}</strong></p>
            <p>{data.timing === 'late' ? `The deadline was ${instantLabel(data.deadline, session.timezone)}.` : `This is before the deadline, ${instantLabel(data.deadline, session.timezone)}.`}</p>
            {data.outcome === 'refund' && <p>The instructor sends the refund. This does not move money by itself.</p>}
            <p>The place opens for other families. Other Sessions stay booked.{session.pending_request ? ' Your request to change this Session is withdrawn.' : ''}</p>
          </div>
          <TextArea label="Reason (optional)" rows={2} maxLength={500} value={reason} disabled={busy} onChange={event => setReason(event.target.value)} />
          {problem && <AlertMessage>{problem}</AlertMessage>}
          <div className="flex flex-wrap gap-2">
            <ActionButton variant="ghost" disabled={busy} onClick={onKeep}>Keep Session</ActionButton>
            <ActionButton className="!bg-red-600 hover:!bg-red-700" disabled={busy || loading} onClick={() => void cancel()}>{busy ? 'Cancelling…' : 'Cancel Session'}</ActionButton>
          </div>
        </>}
  </div>
}
