import { useState, type ReactNode } from 'react'
import type { Booking, Payment } from '../../lib/api/paypal'
import { formatTime12h, weekdayShort } from '../../lib/courseSchedule'
import { MaterialIcon } from '../ui'

const amount = (value: number | null) => value == null ? '—' : '$' + Number(value).toFixed(2)
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })
const card = 'min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5'
const tones: Record<string, string> = {
  completed: 'bg-emerald-50 text-emerald-800', failed: 'bg-rose-50 text-rose-800',
  pending: 'bg-amber-50 text-amber-900', refunded: 'bg-sky-50 text-sky-800',
}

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
  const [query, search] = useState('')
  const [status, filter] = useState('')
  const captured = payments.filter(p => p.receipt_number)
  const cents = (key: 'gross_amount' | 'paypal_fee' | 'net_amount' | 'refunded_amount') =>
    captured.reduce((total, p) => total + Math.round(Number(p[key]) * 100), 0)
  const refunds = cents('refunded_amount')
  const fees = captured.some(p => p.paypal_fee == null) ? 'Awaiting PayPal' : amount(cents('paypal_fee') / 100)
  const net = captured.some(p => p.net_amount == null) ? 'Awaiting PayPal' : amount((cents('net_amount') - refunds) / 100)
  const pending = bookings.filter(b => b.status === 'pending_review').length
  const unpaid = bookings.filter(b => ['approved','enrolled'].includes(b.status) && b.details.price > 0 &&
    !['paid','refunded'].includes(b.payment_status)).length
  const term = query.trim().toLowerCase()
  const rows = payments.filter(p => (!status || p.status === status) &&
    [p.receipt_number,p.snapshot.parent,p.snapshot.swimmer,p.snapshot.course,p.paypal_capture_id,p.paypal_order_id]
      .join(' ').toLowerCase().includes(term))

  return <div className="grid min-w-0 grid-cols-1 gap-5 text-[#0B2545]">
    <div className={plans ? 'grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-3' : ''}>
      <section className={card + ' flex flex-col justify-between gap-5 xl:col-span-2'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-lg font-extrabold">PayPal revenue &amp; payouts (USD)</h2>
            <p className="text-sm text-slate-600">All sandbox bookings across your courses</p></div>
          <button disabled={refreshing} onClick={refresh} className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-bold text-sky-800 hover:bg-sky-50">
            <MaterialIcon name="refresh" size={18}/>{refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ['Net earnings', net, 'After fees and refunds', 'col-span-2 bg-[#0B2545] text-white sm:col-span-1'],
            ['Total gross volume', amount(cents('gross_amount') / 100), captured.length + (captured.length === 1 ? ' capture' : ' captures'), 'bg-[#EFF8FF]'],
            ['Pending / unpaid', pending + unpaid, pending + ' in review · ' + unpaid + ' unpaid', 'bg-amber-50 text-amber-950'],
          ].map(([label,value,hint,style]) => <div key={label} className={'flex min-w-0 flex-col justify-between gap-2 rounded-xl p-3 sm:p-4 ' + style}>
            <dt className="text-sm font-semibold">{label}</dt>
            <dd className="break-words text-2xl font-extrabold tabular-nums tracking-tight sm:text-3xl">{value}</dd>
            <dd className="text-xs opacity-80">{hint}</dd>
          </div>)}
        </dl>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
          <span>PayPal fees <strong className="text-slate-900">{fees}</strong></span>
          <span>Refunded <strong className="text-slate-900">{amount(refunds / 100)}</strong></span>
          <span className="text-xs sm:ml-auto" role="status">{updated && 'Updated ' + updated.toLocaleTimeString()}</span>
        </div>
      </section>
      {plans}
    </div>
    <section className={card}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-extrabold">Transaction ledger</h2>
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
      <div className="overflow-x-auto">
        <table className="block w-full text-left text-sm md:table md:text-xs xl:text-sm">
          <thead className="hidden bg-slate-50 text-xs text-slate-600 md:table-header-group">
            <tr>{['Receipt #','Date & time','Parent / student','Course & time','Gross','Fee','Net','Refunded','PayPal capture','Status'].map(h=><th className="px-2 py-3" key={h}>{h}</th>)}</tr>
          </thead>
          <tbody className="block divide-y divide-slate-200 md:table-row-group">
            {rows.map(p => <tr key={p.id} className="grid grid-cols-2 items-start gap-3 border-slate-200 py-4 [overflow-wrap:anywhere] md:table-row md:[overflow-wrap:normal] md:[&>td]:px-2 md:[&>td]:py-4">
              <td>{p.receipt_number ? <button className="text-left font-bold text-sky-800 underline underline-offset-2" onClick={()=>open(p.id)}>{p.receipt_number}</button> : <span className="text-slate-500">No receipt</span>}</td>
              <td className="text-xs text-slate-600">{date.format(new Date(p.paid_at || p.created_at))}</td>
              <td><strong>{p.snapshot.parent}</strong><p className="text-xs text-slate-600">{p.snapshot.swimmer}</p></td>
              <td>{p.snapshot.course}<p className="text-xs text-slate-600">{weekdayShort(p.snapshot.day)} · {formatTime12h(p.snapshot.time)}</p></td>
              {(['gross_amount','paypal_fee','net_amount','refunded_amount'] as const).map((key,i)=>
                <td key={key} className={'tabular-nums ' + (i===2?'font-bold text-emerald-800':'')}>
                  <span className="mr-1 text-xs text-slate-600 md:hidden">{['Gross','Fee','Net','Refunded'][i]}</span>{amount(p[key])}
                </td>)}
              <td className="text-xs"><p className="break-all font-mono md:min-w-24">{p.paypal_capture_id || '—'}</p>
                <span className={p.webhook_verified?'font-semibold text-emerald-700':'text-slate-500'}>Webhook {p.webhook_verified?'verified':'unverified'}</span></td>
              <td><span className={'inline-block rounded-full px-2.5 py-1 text-xs font-bold capitalize '+(tones[p.status] || 'bg-slate-100')}>{p.status}</span></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="py-5 text-center text-sm text-slate-600">{payments.length?'No matching transactions.':'No PayPal transactions yet.'}</p>}
    </section>
  </div>
}
