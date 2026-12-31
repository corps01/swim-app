import type { Booking, Payment } from './api/paypal'
import { providerStatus, type BillingWorkspace } from './billing'

export interface PlanTotal { expected: number; confirmed: number; recorded: number }

/** Issued Session plans in cents, one total per currency. The balance is expected minus confirmed. */
export function planTotals(rows: BillingWorkspace[]): Map<string, PlanTotal> {
  const totals = new Map<string, PlanTotal>()
  for (const obligation of rows.flatMap(row => row.plans.flatMap(plan => plan.obligations))) {
    const total = totals.get(obligation.currency) ?? { expected: 0, confirmed: 0, recorded: 0 }
    const cents = Math.round(Number(obligation.amount) * 100)
    total.expected += cents
    if (providerStatus(obligation) === 'confirmed') total.confirmed += cents
    if (obligation.records.at(-1)?.status === 'recorded') total.recorded += cents
    totals.set(obligation.currency, total)
  }
  return totals
}

/** Online booking payments in US cents: approved and unpaid, paid, and refunded. Same rules as the family's Payments screen. */
export function bookingTotals(bookings: Booking[], payments: Payment[]) {
  const receipts = payments.filter(payment => payment.receipt_number)
  const settled = new Set([...receipts, ...payments.filter(payment => payment.status === 'pending' && payment.paypal_capture_id)].map(payment => payment.booking_request_id))
  const due = bookings.filter(b => ['approved', 'enrolled'].includes(b.status) && !['paid', 'refunded'].includes(b.payment_status) && b.details.price > 0 && !settled.has(b.id))
  const cents = (values: number[]) => values.reduce((sum, value) => sum + Math.round(Number(value) * 100), 0)
  return { due: cents(due.map(b => b.details.price)), paid: cents(receipts.map(p => p.gross_amount)), refunded: cents(receipts.map(p => p.refunded_amount)) }
}
