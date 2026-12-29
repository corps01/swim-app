import { db, json, sandboxEnabled, secret } from '../_shared/paypal.ts'
import { configured, connections } from '../_shared/providers.ts'
import { reconcile } from '../_shared/hosted.ts'
import { rawBody, validSquareSignature } from '../_shared/webhookBody.ts'

Deno.serve(async req => {
  if (!sandboxEnabled() || !configured('square')) return json({}, 404)
  if (req.method !== 'POST') return json({}, 405)
  const raw = await rawBody(req)
  if (raw === null) return json({}, 400)
  try {
    const url = secret('SUPABASE_URL') + '/functions/v1/square-webhook'
    if (!await validSquareSignature(req.headers.get('x-square-hmacsha256-signature') ?? '', raw, secret('SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY').trim(), url)) return json({}, 401)
    const event = JSON.parse(raw)
    if (!event.merchant_id || !event.event_id) return json({ ignored: true })
    if (event.type === 'oauth.authorization.revoked') {
      const { error } = await connections().update({ verified_at: null, credentials: null }).eq('provider', 'square').eq('account_id', event.merchant_id)
      if (error) throw error
      return json({ received: true })
    }
    const object = event.data?.object?.payment ?? event.data?.object?.refund
    if (!/^(payment|refund)\.(created|updated)$/.test(event.type) || !object?.order_id) return json({ ignored: true })
    // A refund has its own order, so it is matched through the original payment.
    const refund = event.type.startsWith('refund.')
    const lookup = db.from('payments').select('*').eq('provider', 'square').eq('provider_account_id', event.merchant_id)
    const { data: payment, error } = await (refund ? lookup.eq('paypal_capture_id', String(object.payment_id))
      : lookup.eq('paypal_order_id', object.order_id)).maybeSingle()
    if (error) throw error
    if (!payment) return json({ ignored: true })
    await reconcile(payment, event.event_id)
    return json({ received: true })
  } catch (error) {
    console.error('square-webhook', error instanceof Error ? error.message : 'failed')
    return json({}, 503)
  }
})
