import { db, json, sandboxEnabled, secret } from '../_shared/paypal.ts'
import { configured, connection, verifyConnection } from '../_shared/providers.ts'
import { reconcile } from '../_shared/hosted.ts'
import { rawBody, validStripeSignature } from '../_shared/webhookBody.ts'

Deno.serve(async req => {
  if (!sandboxEnabled() || !configured('stripe')) return json({}, 404)
  if (req.method !== 'POST') return json({}, 405)
  const raw = await rawBody(req)
  if (raw === null) return json({}, 400)
  try {
    if (!await validStripeSignature(req.headers.get('stripe-signature') ?? '', raw, secret('STRIPE_TEST_WEBHOOK_SECRET').trim())) return json({}, 401)
    const event = JSON.parse(raw), object = event.data?.object
    if (event.livemode !== false || !event.account || !object?.id) return json({ ignored: true })
    if (event.type === 'account.updated') {
      const row = await connection('stripe', { account: event.account })
      // A verified account can lose access here. Turning one on needs the instructor's own check.
      if (row?.verified_at) await verifyConnection(row)
      return json({ received: true })
    }
    const session = event.type.startsWith('checkout.session.')
    if (!session && !['charge.refunded', 'charge.updated', 'refund.updated'].includes(event.type)) return json({ ignored: true })
    const lookup = db.from('payments').select('*').eq('provider', 'stripe').eq('provider_account_id', event.account)
    const { data: payment, error } = await (session ? lookup.eq('paypal_order_id', object.id)
      : lookup.eq('paypal_capture_id', String(object.payment_intent))).maybeSingle()
    if (error) throw error
    if (!payment) return json({ ignored: true })
    const { open, payment: saved } = await reconcile(payment, event.id)
    if (event.type === 'checkout.session.expired' && !open && !saved.paypal_capture_id) {
      const { error: closeError } = await db.from('payments').update({ status: 'failed' }).eq('id', payment.id)
        .in('status', ['created', 'pending']).is('paypal_capture_id', null)
      if (closeError) throw closeError
    }
    return json({ received: true })
  } catch (error) {
    console.error('stripe-webhook', error instanceof Error ? error.message : 'failed')
    return json({}, 503)
  }
})
