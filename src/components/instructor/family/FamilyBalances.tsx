import type { Booking, Payment } from '../../../lib/api/paypal'
import { money, type BillingWorkspace } from '../../../lib/billing'
import { cn } from '../../../lib/cn'
import { bookingTotals, planTotals } from '../../../lib/billingTotals'

/** Session plans per currency, then online booking payments. The two are never added together. */
export function FamilyBalances({ plans, bookings, payments, family = false }: { plans: BillingWorkspace[]; bookings: Booking[]; payments: Payment[]; family?: boolean }) {
  const totals = planTotals(plans), online = bookingTotals(bookings, payments)
  const groups: [string, [string, string][]][] = [...totals].map(([currency, total]) => [`Session plans · ${currency}`, [
    ['Plan total', money(total.expected / 100, currency)], [family ? 'Recorded by instructor' : 'Recorded in Deep Goal', money(total.recorded / 100, currency)],
    ['Provider confirmed', money(total.confirmed / 100, currency)], ['Not yet confirmed', money((total.expected - total.confirmed) / 100, currency)],
    ['Not recorded as paid', money((total.expected - total.recorded) / 100, currency)]]])
  if (!family && (bookings.length || payments.length)) groups.push(['Online bookings · USD', [
    ['Ready to pay', money(online.due / 100, 'USD')], ['Total paid', money(online.paid / 100, 'USD')], ['Refunded', money(online.refunded / 100, 'USD')]]])
  if (!groups.length) return <p className="text-sm text-slate-600">No amounts billed yet.</p>
  return <div className={cn('grid min-w-0 gap-6', !family && 'sm:grid-cols-2')}>{groups.map(([title, rows]) => <section key={title} aria-label={title} className="min-w-0">
    <h3 className="text-sm font-semibold text-slate-600">{title}</h3>
    <dl className="mt-2 grid gap-2 text-sm tabular-nums">{rows.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-3"><dt>{label}</dt><dd className="font-bold">{value}</dd></div>)}</dl>
  </section>)}</div>
}
