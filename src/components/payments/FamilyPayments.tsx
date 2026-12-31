import { useStudentWords } from '../../contexts/useStudentWords'
import { timeZoneLabel } from '../../lib/timeZone/calendar'
import { useState, type ReactNode } from 'react'
import type { Booking, Payment } from '../../lib/api/paypal'
import { parentEnrollPath, PARENT_WAITLIST_PATH } from '../../lib/appNavigation'
import { useAppPath } from '../../hooks/useAppPath'
import { closedBooking, money } from '../../lib/billing'
import { placeLabel } from '../../lib/directions'
import { addMinutesToClock, formatTimeRange12h, weekdayLong } from '../../lib/courseSchedule'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { EmptyState, MaterialIcon, ProfileAvatar } from '../ui'
import { ActionButton as Button } from '../ui/ActionButton'

const usd = (value: number) => money(value, 'USD')
const payLabel = 'Pay now'
const heading = 'text-xl font-bold tracking-tight sm:text-2xl'
const badges = {
  'Ready to pay': 'bg-amber-50 text-amber-950',
  'Retry payment': 'bg-rose-50 text-rose-800',
  Waitlisted: 'bg-aqua-mist text-sky-800',
  'In review': 'bg-aqua-mist text-sky-800',
  Processing: 'bg-aqua-mist text-sky-800',
  Paid: 'bg-emerald-50 text-emerald-800',
  Refunded: 'bg-surface-dim text-slate-700',
  'Partially refunded': 'bg-surface-dim text-slate-700',
  'Not approved': 'bg-surface-dim text-slate-600',
  Withdrawn: 'bg-surface-dim text-slate-600',
  Ended: 'bg-surface-dim text-slate-600',
  Free: 'bg-emerald-50 text-emerald-800',
  'Price unavailable': 'bg-surface-dim text-slate-600',
}

function statusOf(b: Booking, receipt: Payment | undefined, processing: boolean): keyof typeof badges {
  if (b.payment_status === 'refunded' || receipt?.status === 'refunded') return 'Refunded'
  if (receipt && receipt.refunded_amount > 0) return 'Partially refunded'
  if (receipt || b.payment_status === 'paid') return 'Paid'
  // A declined card leaves the booking marked in progress, so only a real capture counts.
  if (processing) return 'Processing'
  if (b.status === 'waitlisted') return 'Waitlisted'
  if (b.status === 'pending_review') return 'In review'
  if (!['approved', 'enrolled'].includes(b.status)) return closedBooking(b.instructor_note).label
  if (b.details.price === 0) return 'Free'
  if (!(b.details.price > 0)) return 'Price unavailable'
  return b.payment_status === 'failed' ? 'Retry payment' : 'Ready to pay'
}

interface Props {
  bookings: Booking[]
  payments: Payment[]
  plans: ReactNode
  refresh: () => void
  refreshing: boolean
  updated?: Date
  open: (key: 'receipt' | 'booking', id: string) => void
}

export function FamilyPayments({ bookings, payments, plans, refresh, refreshing, updated, open }: Props) {
  const words = useStudentWords()
  const { navigate } = useAppPath()
  const [query, search] = useState('')
  const [filter, setFilter] = useState('')
  const receipts = payments.filter(p => p.receipt_number)
  const byBooking = new Map(receipts.map(p => [p.booking_request_id, p]))
  const processing = new Set(payments.filter(p => p.status === 'pending' && p.paypal_capture_id).map(p => p.booking_request_id))
  const rows = bookings.map(booking => {
    const receipt = byBooking.get(booking.id)
    const status = statusOf(booking, receipt, processing.has(booking.id))
    const payable = status === 'Ready to pay' || status === 'Retry payment'
    return { booking, receipt, status, payable }
  }).sort((a,b) => Number(b.payable) - Number(a.payable))
  const due = rows.filter(row => row.payable)
  const outstanding = due.reduce((total,{booking}) => total + Math.round(booking.details.price * 100), 0)
  const paid = receipts.reduce((total,p) => total + Math.round(p.gross_amount * 100), 0)
  const refunded = receipts.reduce((total,p) => total + Math.round(p.refunded_amount * 100), 0)
  const term = query.trim().toLowerCase()
  const statuses = new Set<string>(rows.map(row => row.status))
  if (filter) statuses.add(filter)
  const visible = rows.filter(({booking:b,receipt,status}) => (!filter || status === filter) &&
    [b.swimmer_name,b.details.instructor,b.details.course,b.details.facility,receipt?.receipt_number,receipt?.paypal_capture_id]
      .join(' ').toLowerCase().includes(term))

  return <>
    <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className={heading}>Family payments</h2>
            <p className="text-sm text-slate-600">Amounts in USD</p></div>
          <button disabled={refreshing} onClick={refresh} className="-mr-2 flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2 text-sm font-bold text-sky-800 hover:bg-sky-50">
            <MaterialIcon name="refresh" size={18}/>{refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 tabular-nums">
          <div className="col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary p-4 text-white">
            <div className="min-w-0"><h3 className="text-sm font-semibold">Bookings to pay online</h3>
              <p className="my-1 [overflow-wrap:anywhere] text-3xl font-bold tracking-tight sm:text-4xl">{usd(outstanding / 100)}</p>
              <p className="text-xs opacity-80">{due.length ? due.length + (due.length === 1 ? ' approved booking' : ' approved bookings') : 'No booking payments due'}</p>
            </div>
            {due.length === 1 ? <Button variant="secondary" onClick={()=>open('booking',due[0].booking.id)}>{payLabel}</Button> :
              due.length > 1 && <Button variant="secondary" onClick={()=>{
                setFilter(''); search(''); document.getElementById('family-bookings')?.scrollIntoView()
              }}>Review bookings</Button>}
          </div>
          {[
            ['Total paid',usd(paid / 100),'bg-surface-dim'],
            ['In review',rows.filter(r=>r.status==='In review').length,'bg-surface-dim'],
            ['Refunded',usd(refunded / 100),'bg-surface-dim'],
            ['Processing',rows.filter(r=>r.status==='Processing').length,'bg-surface-dim'],
          ].map(([label,value,style])=><div key={label} className={'flex min-w-0 flex-col gap-1 rounded-xl p-3 sm:p-4 '+style}>
            <p className="text-sm font-semibold">{label}</p>
            <p className="mt-1 text-lg font-bold tracking-tight sm:text-xl">{value}</p>
          </div>)}
        </div>
        <p className="text-xs text-slate-600" role="status">{updated && 'Updated '+updated.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
      </section>
      {plans}
    </div>
    <section id="family-bookings" className="min-w-0 scroll-mt-32 border-t border-border pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className={heading}>Bookings &amp; receipts</h2>
          <p className="text-sm text-slate-600">Open a receipt to print or save a PDF.</p></div>
        <div className="flex w-full min-w-0 flex-wrap gap-2 lg:w-auto">
          <label className="relative min-w-0 flex-auto">
            <MaterialIcon name="search" size={18} className="absolute left-3 top-3 text-slate-500"/>
            <input type="search" className="min-h-11 w-full min-w-0 pl-10 pr-2 text-sm" aria-label="Search bookings and receipts" placeholder={`${words.One}, course or receipt`} value={query} onChange={e=>search(e.target.value)}/>
          </label>
          <select className="min-h-11 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" aria-label="Booking status" value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="">All statuses</option>
            {[...statuses].map(s=><option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div className="stagger divide-y divide-slate-200">
        {visible.map(({booking:b,receipt,status,payable})=>{
          const d=b.details
          return <article key={b.id} className="grid min-w-0 items-center gap-4 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <div className="flex min-w-0 items-start gap-3">
              <ProfileAvatar name={b.swimmer_name}/>
              <div className="min-w-0"><h3 className="font-bold">{d.course}</h3>
                <p className="text-sm">{b.swimmer_name}</p>
                <p className="text-sm text-slate-600">{d.instructor}</p>
              </div>
            </div>
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{weekdayLong(b.day_of_week)} · {formatTimeRange12h(b.slot_start_time,addMinutesToClock(b.slot_start_time,d.minutes)||b.slot_start_time)}</p>
              <p className="text-xs text-slate-600">{timeZoneLabel(d.timezone)}</p>
              <p className="mt-1 text-slate-600">{d.start && formatDateOnlyForDisplay(d.start)} – {d.end ? formatDateOnlyForDisplay(d.end) : 'Ongoing'}</p>
              <p className="text-slate-600">{placeLabel(d.facility,d.address)}</p>
              {status==='In review' && <p className="mt-1">Checkout opens after instructor approval.</p>}
              {status==='Processing' && <p className="mt-1">Refresh to check the payment before trying again.</p>}
              {receipt && <p className="mt-1 text-xs text-slate-600">{receipt.paid_at && 'Paid '+new Date(receipt.paid_at).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})+' · '}{receipt.receipt_number}</p>}
              {receipt && receipt.refunded_amount>0 && <p className="mt-1">Refunded {usd(receipt.refunded_amount)}</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 lg:flex-col lg:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <span className={'rounded-full px-2.5 py-1 text-xs font-bold '+badges[status]}>{status}</span>
                {d.price!=null && <strong className="tabular-nums">{usd(receipt?.gross_amount ?? d.price)}</strong>}
              </div>
              {status==='Waitlisted' && <Button variant="secondary" onClick={()=>navigate(PARENT_WAITLIST_PATH)}>Check for an offer</Button>}
              {receipt ? <Button variant="secondary" onClick={()=>open('receipt',receipt.id)}>View receipt</Button> :
                payable ? <Button onClick={()=>open('booking',b.id)}>{status==='Retry payment' ? status : payLabel}</Button> :
                ['In review','Not approved','Withdrawn','Ended'].includes(status) && <Button variant="secondary" onClick={()=>open('booking',b.id)}>View details</Button>}
            </div>
          </article>
        })}
      </div>
      {!visible.length && <EmptyState icon="event_available"
        title={rows.length ? 'No matching bookings' : 'No bookings yet'}
        description={rows.length ? 'Try another search or booking status.' : 'Your booking requests and payment receipts will appear here.'}
        action={rows.length
          ? <Button onClick={() => { search(''); setFilter('') }}>Clear filters</Button>
          : <Button onClick={() => navigate(parentEnrollPath())}>Find a course</Button>} />}
    </section>
  </>
}
