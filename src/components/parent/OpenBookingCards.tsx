import { useEffect, useState } from 'react'
import { fetchOpenBookings, type OpenBooking } from '../../lib/api/bookingRequests'
import { bookingPaymentPath } from '../../lib/appNavigation'
import { formatTime12h, weekdayLong } from '../../lib/courseSchedule'
import { PAYMENTS_DEMO } from '../../lib/paymentMode'
import { MaterialIcon } from '../ui'

/** Requests a family is waiting on, so a booked time never looks lost before approval. */
export function OpenBookingCards({ parentId, childId, version, onNavigate }: {
  parentId: string
  childId?: string | null
  /** Changes when the surrounding page reloads its own data. */
  version?: unknown
  onNavigate: (path: string) => void
}) {
  const [rows, setRows] = useState<OpenBooking[]>([])
  useEffect(() => {
    let active = true
    // Payments and My bookings report load failures; here the cards are only a shortcut.
    void fetchOpenBookings(parentId).then(next => { if (active) setRows(next) }).catch(() => { if (active) setRows([]) })
    return () => { active = false }
  }, [parentId, version])
  const visible = childId ? rows.filter(row => row.swimmer_id === childId) : rows
  if (!visible.length) return null
  return (
    <section aria-label="Booking requests" className="grid gap-2">
      <ul className="stagger grid gap-2 lg:grid-cols-2">
        {visible.map(row => {
          const waiting = row.status === 'pending_review'
          return (
            <li key={row.id}>
              <button type="button" onClick={() => onNavigate(bookingPaymentPath(row.id))}
                className="interactive-card flex w-full items-center gap-3 rounded-2xl border border-border bg-white p-4 text-left shadow-sm">
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${waiting ? 'bg-aqua-mist text-sky-800' : 'bg-amber-50 text-amber-900'}`}>
                  <MaterialIcon name={waiting ? 'hourglass_top' : 'payments'} size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-on-surface">{waiting ? 'Waiting for approval' : PAYMENTS_DEMO ? 'Approved: try a test payment' : 'Approved: payment due'}</span>
                  <span className="block break-words text-sm text-on-surface-variant">{row.swimmer_name} · {row.details.course}</span>
                  <span className="block text-sm text-on-surface-variant">{weekdayLong(row.day_of_week)}s at {formatTime12h(row.slot_start_time)}</span>
                </span>
                <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-outline" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
