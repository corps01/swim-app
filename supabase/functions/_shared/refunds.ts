import { db, paypal, platformReady } from './paypal.ts'
import { configured, connection, isHosted, readCheckout, refundPayment, type Attempt, type ProviderPayment, type ProviderRefund } from './providers.ts'
import { recordRefunds } from './hosted.ts'

/** What claim_session_refund returns. The amount and payment come from the database, never from the request. */
export interface RefundClaim { id: string; amount: number; currency: string; attempt: number; refund_id: string | null; payment: Attempt
  /** The Session was corrected or taken again: look the refund up, never send one. Stale: long enough ago that it will not still arrive. */
  closed?: boolean; stale?: boolean }
export interface RefundResult { state: 'refunded' | 'sending' | 'failed' | 'needs_review' | 'voided'; refundId?: string; note?: string }

const names: Record<string, string> = { stripe: 'Stripe', square: 'Square', paypal: 'PayPal' }
const toCents = (value: unknown) => Math.round(Number(value) * 100)

export function refundsReady(payment: Attempt) {
  if (isHosted(payment.provider)) return configured(payment.provider)
  return payment.paypal_seller_id ? !!platformReady() : !!(Deno.env.get('PAYPAL_SANDBOX_CLIENT_ID') || Deno.env.get('PAYPAL_CLIENT_ID'))
}

async function connected(payment: Attempt) {
  if (isHosted(payment.provider)) {
    const row = await connection(payment.provider, { account: payment.provider_account_id })
    return !!row && !row.disabled_at && (payment.provider === 'stripe' || !!row.credentials)
  }
  if (!payment.paypal_seller_id) return true
  const { data, error } = await db.from('paypal_sandbox_sellers').select('verified_at').eq('instructor_id', payment.instructor_id).eq('merchant_id', payment.paypal_seller_id).maybeSingle()
  if (error) throw error
  return !!data?.verified_at
}

// deno-lint-ignore no-explicit-any
const paypalRefund = (refund: any): ProviderRefund => ({
  id: refund.id, cents: toCents(refund.amount.value), at: refund.create_time, ref: refund.custom_id,
  status: refund.status === 'COMPLETED' ? 'done' : refund.status === 'PENDING' ? 'pending' : 'failed',
})
async function readPaypal(payment: Attempt, known: string | null): Promise<ProviderPayment> {
  const api = await paypal(!!payment.paypal_seller_id, payment.paypal_seller_id ?? undefined)
  const capture = await api('/v2/payments/captures/' + payment.paypal_capture_id)
  if (capture.id !== payment.paypal_capture_id || (capture.custom_id && capture.custom_id !== payment.booking_request_id)) throw new Error('Payment mismatch')
  // PayPal can stop serving an old order. The capture is still there, and the request key prevents a second refund.
  const order = await api('/v2/checkout/orders/' + payment.paypal_order_id).catch(error => { if (error.status === 404) return null; throw error })
  const refunds: ProviderRefund[] = (order?.purchase_units?.[0]?.payments?.refunds ?? []).map(paypalRefund)
  if (known && !refunds.some(r => r.id === known)) refunds.push(paypalRefund(await api('/v2/payments/refunds/' + known)))
  return { id: capture.id, cents: toCents(capture.amount.value), currency: capture.amount.currency_code, paidAt: capture.create_time, fee: null, refunds }
}

async function readPayment(payment: Attempt, known: string | null) {
  const paid = isHosted(payment.provider) ? (await readCheckout(payment)).payment : await readPaypal(payment, known)
  if (!paid || paid.id !== payment.paypal_capture_id || paid.currency !== 'USD' || paid.cents !== toCents(payment.gross_amount)) throw new Error('Payment mismatch')
  return paid
}
async function send(payment: Attempt, paid: ProviderPayment, part: { cents: number; key: string; ref: string }): Promise<string> {
  if (isHosted(payment.provider)) return refundPayment(payment, paid, part)
  const api = await paypal(!!payment.paypal_seller_id, payment.paypal_seller_id ?? undefined)
  return (await api('/v2/payments/captures/' + paid.id + '/refund', { amount: { value: (part.cents / 100).toFixed(2), currency_code: 'USD' }, custom_id: part.ref }, part.key)).id
}

/**
 * Ask the provider for exactly this refund, then report only what its own record shows.
 * A refund already sent for this item is found by its marker first, so no retry can send a second one.
 */
export async function sendSessionRefund(claim: RefundClaim): Promise<RefundResult> {
  const { payment } = claim, name = names[payment.provider], cents = toCents(claim.amount), ref = claim.id + ':' + claim.attempt
  const unreachable: RefundResult = { state: 'needs_review', note: `Deep Goal can’t refund through this ${name} account. Check the payment in ${name} before returning the money there.` }
  const noAccess = (error: unknown) => {
    const status = (error as { status?: number })?.status
    return status === 403 || (status === 401 && payment.provider !== 'stripe')
  }
  if (claim.currency !== 'USD' || !(cents > 0)) throw new Error('Invalid refund')
  if (!await connected(payment)) return unreachable
  let sent = claim.refund_id, refused = false
  const mine = (paid: ProviderPayment) => {
    const own = paid.refunds.filter(r => r.id === sent || r.ref?.startsWith(claim.id + ':'))
    return own.find(r => r.status !== 'failed') ?? own.find(r => r.id === sent || r.ref === ref)
  }
  try {
    let paid = await readPayment(payment, sent), found = mine(paid)
    if (!found && !sent && claim.closed) return claim.stale ? { state: 'voided', note: `${name} has no refund for this. Nothing was sent.` } : { state: 'sending' }
    if (!found && !sent) {
      try {
        sent = await send(payment, paid, { cents, ref, key: 'sr' + claim.attempt + '-' + claim.id.replaceAll('-', '') })
      } catch (error) {
        if (noAccess(error)) return unreachable
        const status = (error as { status?: number })?.status ?? 0
        // Anything else may have reached the provider, so it stays open until the provider's record settles it.
        refused = status >= 400 && status < 500 && ![401, 408, 409, 425, 429].includes(status)
        console.error('payment-refund', payment.provider, status || 'no response')
      }
      paid = await readPayment(payment, sent)
      found = mine(paid)
    }
    if (found && found.cents !== cents) throw new Error('Refund mismatch')
    // Includes refunds made in the provider account, so the balance here is right before the next attempt.
    await recordRefunds(payment, paid)
    if (found?.status === 'done') return { state: 'refunded', refundId: found.id }
    if (found?.status === 'failed' || (!found && refused)) return { state: 'failed', refundId: found?.id, note: `${name} did not accept this refund. No money was returned.` }
    return { state: 'sending', refundId: found?.id ?? sent ?? undefined }
  } catch (error) {
    if (noAccess(error)) return unreachable
    console.error('payment-refund', error instanceof Error ? error.message : 'failed')
    return { state: 'sending', refundId: sent ?? undefined }
  }
}
