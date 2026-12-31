import { db, settle } from './paypal.ts'
import { endCheckout, isHosted, readCheckout, refundPayment, type Attempt, type ProviderPayment } from './providers.ts'

const usd = (cents: number) => ({ value: (cents / 100).toFixed(2), currency_code: 'USD' })

const captureOf = (payment: Attempt, paid: ProviderPayment) => {
  if (paid.currency !== 'USD') throw new Error('Unexpected currency')
  return {
    id: paid.id, custom_id: payment.booking_request_id, amount: usd(paid.cents), status: 'COMPLETED', create_time: paid.paidAt,
    ...(paid.fee === null ? {} : { seller_receivable_breakdown: { paypal_fee: usd(paid.fee), net_amount: usd(paid.cents - paid.fee) } }),
  }
}
/** Save every completed refund the provider reports. Each one counts once, whoever sent it. */
export async function recordRefunds(payment: Attempt, paid: ProviderPayment) {
  let saved = payment
  for (const refund of paid.refunds.filter(r => r.status === 'done')) {
    saved = await settle(payment.paypal_order_id, captureOf(payment, paid), paid.email ? { email_address: paid.email } : {}, {
      id: payment.provider + ':refund:' + refund.id, event_type: 'PAYMENT.CAPTURE.REFUNDED', create_time: refund.at,
      resource: { id: refund.id, amount: usd(refund.cents) },
    })
  }
  return saved as Attempt
}
async function record(payment: Attempt, paid: ProviderPayment, eventId?: string) {
  const saved = await settle(payment.paypal_order_id, captureOf(payment, paid), paid.email ? { email_address: paid.email } : {},
    eventId ? { id: payment.provider + ':' + eventId, event_type: 'PAYMENT.CONFIRMED' } : null)
  return recordRefunds(saved, paid)
}

/**
 * Read the provider's own record and save what it says. The browser and webhook bodies are never trusted
 * for an amount or status. A payment that first completes after the booking closed is returned in full.
 * One that was already completed never is: the course policy decides what happens to it.
 */
export async function reconcile(payment: Attempt, eventId?: string): Promise<{ payment: Attempt; open: boolean }> {
  const state = await readCheckout(payment)
  if (!state.payment) return { payment, open: state.open }
  let saved = await record(payment, state.payment, eventId)
  // The database sets captured_late with the first capture, so a retry after a crash still returns the money.
  const unusable = saved.status === 'failed' || (saved.status === 'completed' && saved.captured_late)
  if (unusable && !state.payment.refunds.some(r => r.status !== 'failed')) {
    await refundPayment(payment, state.payment)
    const after = await readCheckout(payment)
    if (after.payment?.refunds.length) saved = await record(payment, after.payment)
  }
  return { payment: saved, open: false }
}

/** Close an unfinished hosted checkout so only one page can ever take money for a booking. */
export async function release(payment: Attempt): Promise<Attempt> {
  if (!isHosted(payment.provider)) return payment
  let result: { payment: Attempt; open: boolean }
  try {
    await endCheckout(payment)
    result = await reconcile(payment)
  } catch (error) {
    // The seller removed our access, so the page can no longer be checked. Do not block the family forever.
    if (Date.now() - Date.parse(payment.created_at) < 86400_000) throw error
    result = { payment, open: false }
  }
  if (result.payment.status !== 'pending' && result.payment.status !== 'created') return result.payment
  if (result.open) throw new Error('Checkout is still open')
  const { data, error } = await db.from('payments').update({ status: 'failed' }).eq('id', payment.id)
    .in('status', ['created', 'pending']).is('paypal_capture_id', null).select('*').maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Payment changed')
  return data
}

export async function activeAttempt(booking: string): Promise<Attempt | null> {
  const { data, error } = await db.from('payments').select('*').eq('booking_request_id', booking)
    .in('status', ['created', 'pending']).maybeSingle()
  if (error) throw error
  return data
}
