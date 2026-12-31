import { useRef, useState } from 'react'
import { withdrawBookingRequest, type ClosedBooking, type OpenBooking } from '../../../lib/api/bookingRequests'
import { bookingPaymentPath } from '../../../lib/appNavigation'
import { closedBooking } from '../../../lib/billing'
import { scheduleError } from '../../../lib/familySchedule'
import { clockLabel, weekdayLabel } from '../../../lib/scheduleText'
import { AlertMessage, StatusBadge } from '../../ui'
import { ActionButton as Button } from '../../ui/ActionButton'

/** One weekly booking: waiting, ready to pay, or closed with the reason. */
export function BookingRow({ row, onNavigate, onChanged }: { row: OpenBooking | ClosedBooking; onNavigate: (path: string) => void; onChanged: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const pending = row.status === 'pending_review', closed = row.status === 'declined' ? closedBooking(row.instructor_note) : null
  async function withdraw() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await withdrawBookingRequest(row.id); setConfirming(false) } catch (err) { setError(scheduleError(err)) } finally {
      lock.current = false
      setBusy(false)
      onChanged()
    }
  }
  return <div className="grid min-w-0 gap-2">
    <div className="min-w-0 break-words text-sm">
      <p className="flex flex-wrap items-center gap-2 font-semibold">{row.details.course}
        <StatusBadge tone={closed ? 'neutral' : 'attention'}>{closed ? closed.label : pending ? 'Waiting for approval' : 'Payment due'}</StatusBadge></p>
      <p className="text-on-surface-variant">{row.swimmer_name} · {weekdayLabel(row.day_of_week)}s · {clockLabel(row.slot_start_time)}</p>
      {closed && <p className="mt-1">{closed.text}</p>}
    </div>
    {error && <AlertMessage>{error}</AlertMessage>}
    <div className="flex flex-wrap gap-2">
      {confirming && pending ? <>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(false)}>Keep request</Button>
        <Button size="sm" className="!bg-red-600 hover:!bg-red-700" disabled={busy} onClick={() => void withdraw()}>{busy ? 'Withdrawing…' : 'Withdraw request'}</Button>
      </> : <>
        <Button variant={pending || closed ? 'secondary' : 'primary'} size="sm" onClick={() => onNavigate(bookingPaymentPath(row.id))}>{closed ? 'View details' : pending ? 'View request' : 'Pay now'}</Button>
        {pending && <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>Withdraw request</Button>}
      </>}
    </div>
  </div>
}
