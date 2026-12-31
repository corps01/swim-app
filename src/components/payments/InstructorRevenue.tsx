import { useStudentWords } from '../../contexts/useStudentWords'
import { useState, type ReactNode } from 'react'
import type { Booking, Payment } from '../../lib/api/paypal'
import { providerName } from '../../lib/api/checkout'
import { money } from '../../lib/billing'
import { formatTime12h, weekdayShort } from '../../lib/courseSchedule'
import { ActionButton as Button } from '../ui/ActionButton'
import { EmptyState, MaterialIcon } from '../ui'

const amount = (value: number | null) => value == null ? '—' : money(Number(value), 'USD')
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })
const tones: Record<string, string> = {
  completed: 'bg-emerald-50 text-emerald-800', failed: 'bg-rose-50 text-rose-800',
  pending: 'bg-amber-50 text-amber-900', refunded: 'bg-sky-50 text-sky-800',
}

const partly = (p: Payment) => p.status === 'completed' && p.refunded_amount > 0 && p.refunded_amount < p.gross_amount

interface Props {
  payments: Payment[]
  bookings: Booking[]
  open: (id: string) => void
  plans?: ReactNode
  refresh: () => void
  updated?: Date
  refreshing: boolean
}

export function InstructorRevenue({ payments, bookings, open, plans, refresh, updated, refreshing }: Props) {
  const words = useStudentWords()
  const [query, search] = useState('')
  const [status, filter] = useState('')
  const captured = payments.filter(p => p.receipt_number)
  const cents = (key: 'gross_amount' | 'paypal_fee' | 'net_amount' | 'refunded_amount') =>
    captured.reduce((total, p) => total + Math.round(Number(p[key]) * 100), 0)
  const refunds = cents('refunded_amount')
  const fees = captured.some(p => p.paypal_fee == null) ? 'Awaiting provider' : amount(cents('paypal_fee') / 100)
  const net = captured.some(p => p.net_amount == null) ? 'Awaiting provider' : amount((cents('net_amount') - refunds) / 100)
  const pending = bookings.filter(b => b.status === 'pending_review').length
  const unpaid = bookings.filter(b => ['approved','enrolled'].includes(b.status) && b.details.price > 0 &&
    !['paid','refunded'].includes(b.payment_status) &&
    // The provider already has this money and is still confirming it.
    !payments.some(p => p.booking_request_id === b.id && p.status === 'pending' && p.paypal_capture_id)).length
  const term = query.trim().toLowerCase()
  const rows = payments.filter(p => (!status || p.status === status || (status === 'refunded' && p.refunded_amount > 0)) &&
    [p.receipt_number,providerName(p.provider),p.snapshot.parent,p.snapshot.swimmer,p.snapshot.course,p.paypal_capture_id,p.paypal_order_id]
      .join(' ').toLowerCase().includes(term))

  return <div className="grid min-w-0 grid-cols-1 gap-8 sm:gap-10">
    <div className={plans ? 'grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}>
      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0"><h2 className="text-xl font-bold tracking-tight sm:text-2xl">Revenue &amp; payouts (USD)</h2>
            <p className="text-sm text-slate-600">All bookings across your courses</p></div>
          <button disabled={refreshing} onClick={refresh} className="-mr-2 flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2 text-sm font-bold text-sky-800 hover:bg-sky-50">
            <MaterialIcon name="refresh" size={18}/>{refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          {[
            ['Net earnings', net, 'After fees and refunds', 'col-span-2 bg-primary text-white'],
            ['Total gross volume', amount(cents('gross_amount') / 100), captured.length + (captured.length === 1 ? ' payment' : ' payments'), 'bg-surface-dim'],
            ['Pending / unpaid', pending + unpaid, pending + ' in review · ' + unpaid + ' unpaid', 'bg-surface-dim'],
            ['Provider fees', fees, null, 'bg-surface-dim'],
            ['Refunded', amount(refunds / 100), null, 'bg-surface-dim'],
          ].map(([label,value,hint,style], index) => <div key={label} className={'flex min-w-0 flex-col gap-1 rounded-xl p-3 sm:p-4 ' + style}>
            <dt className="text-sm font-semibold">{label}</dt>
            <dd className={'[overflow-wrap:anywhere] font-bold tabular-nums tracking-tight ' + (index === 0 ? 'text-3xl sm:text-4xl' : 'text-lg sm:text-xl')}>{value}</dd>
            {hint && <dd className="text-xs opacity-80">{hint}</dd>}
          </div>)}
        </dl>
        <p className="text-xs text-slate-600" role="status">{updated && 'Updated ' + updated.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
      </section>
      {plans}
    </div>
    <section className="min-w-0 border-t border-border pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-bold tracking-tight sm:text-2xl">Transaction ledger</h2>
          <p className="text-sm text-slate-600">Select a receipt to view, print or save a PDF.</p></div>
        <div className="flex w-full min-w-0 flex-wrap gap-2 md:w-auto">
          <label className="relative min-w-0 flex-auto">
            <MaterialIcon name="search" size={18} className="absolute left-3 top-3 text-slate-500"/>
            <input type="search" aria-label="Search transactions" className="min-h-11 w-full min-w-0 pl-10 pr-2 text-sm" placeholder="Search transactions" value={query} onChange={e=>search(e.target.value)}/>
          </label>
          <select className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm" aria-label="Transaction status" value={status} onChange={e=>filter(e.target.value)}>
            <option value="">All statuses</option>{Object.keys(tones).map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}
          </select>
        </div>
      </div>
      <div className="min-w-0 max-w-full overflow-x-auto rounded-xl">
        <table className="block w-full text-left text-sm md:table md:min-w-[48rem] md:text-xs xl:text-sm">
          <thead className="hidden bg-aqua-mist text-xs text-slate-600 md:table-header-group">
            <tr>{['Receipt #','Date & time',`Parent / ${words.one}`,'Course & time','Gross','Fee','Net','Refunded','Paid with','Status'].map(h=><th className="whitespace-nowrap px-2 py-3" scope="col" key={h}>{h}</th>)}</tr>
          </thead>
          <tbody className="block divide-y divide-slate-200 md:table-row-group">
            {rows.map(p => <tr key={p.id} className="grid grid-cols-2 items-start gap-3 border-slate-200 py-4 [overflow-wrap:anywhere] md:table-row md:[overflow-wrap:normal] md:[&>td]:px-2 md:[&>td]:py-4">
              <td>{p.receipt_number ? <button className="inline-flex min-h-11 items-center text-left font-bold text-secondary underline underline-offset-2" onClick={()=>open(p.id)}>{p.receipt_number}</button> : <span className="text-slate-500">No receipt</span>}</td>
              <td className="text-xs text-slate-600">{date.format(new Date(p.paid_at || p.created_at))}</td>
              <td><strong>{p.snapshot.parent}</strong><p className="text-xs text-slate-600">{p.snapshot.swimmer}</p></td>
              <td>{p.snapshot.course}<p className="text-xs text-slate-600">{weekdayShort(p.snapshot.day)} · {formatTime12h(p.snapshot.time)}</p></td>
              {(['gross_amount','paypal_fee','net_amount','refunded_amount'] as const).map((key,i)=>
                <td key={key} className={'whitespace-nowrap tabular-nums ' + (i===2?'font-bold text-emerald-800':'')}>
                  <span className="mr-1 text-xs text-slate-600 md:hidden">{['Gross','Fee','Net','Refunded'][i]}</span>{amount(p[key])}
                </td>)}
              <td className="text-xs"><p className="text-sm font-semibold">{providerName(p.provider)}</p><p className="break-all font-mono md:min-w-24">{p.paypal_capture_id || '—'}</p>
                <span className={'mt-1 inline-block rounded-full px-2 py-1 font-medium '+(p.webhook_verified?'bg-emerald-50 text-emerald-800':'bg-surface-container text-slate-600')}>{p.webhook_verified?'Confirmed by '+providerName(p.provider):'Not confirmed'}</span></td>
              <td><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold first-letter:uppercase '+(tones[partly(p) ? 'refunded' : p.status] || 'bg-slate-100')}>{partly(p) ? 'Partially refunded' : p.status}</span></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {!rows.length && <EmptyState icon="receipt_long"
        title={payments.length ? 'No matching transactions' : 'No transactions yet'}
        description={payments.length ? 'Try another search or status.' : 'Captured payments and refunds will appear here.'}
        action={payments.length
          ? <Button onClick={() => { search(''); filter('') }}>Clear filters</Button>
          : <Button disabled={refreshing} onClick={refresh}>Refresh transactions</Button>} />}
    </section>
  </div>
}
