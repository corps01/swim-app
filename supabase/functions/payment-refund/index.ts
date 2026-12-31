import { db, json, sandboxEnabled } from '../_shared/paypal.ts'
import { refundsReady, sendSessionRefund } from '../_shared/refunds.ts'

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

/** Sends or checks one refund an instructor approved. Repeating it never sends a second one. */
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return json({})
  if (req.method !== 'POST') return json({}, 405)
  try {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
    if (!token) return json({}, 401)
    const { data: { user } } = await db.auth.getUser(token)
    if (!user) return json({}, 401)
    if (!sandboxEnabled()) return json({ error: 'Refunds are not set up here.' }, 503)
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object' || Object.keys(body).join() !== 'id' || typeof body.id !== 'string' || !uuid.test(body.id)) return json({}, 400)

    const { data: item, error } = await db.from('billing_adjustments').select('payment_id').eq('id', body.id).eq('instructor_id', user.id).eq('kind', 'refund').maybeSingle()
    if (error) throw error
    if (!item) return json({ error: 'Refund not found.' }, 404)
    if (item.payment_id) {
      const { data: payment, error: readError } = await db.from('payments').select('provider,paypal_seller_id').eq('id', item.payment_id).single()
      if (readError) throw readError
      if (!refundsReady(payment)) return json({ error: 'This payment provider is not set up for refunds. Nothing was sent.' }, 409)
    }
    const { data: claim, error: refused } = await db.rpc('claim_session_refund', { p_user: user.id, p_id: body.id })
    if (refused || !claim) return json({ error: 'This refund can no longer be sent here. Refresh to see its status.' }, 409)
    if (claim.state !== 'sending') return json({ state: claim.state })
    const result = await sendSessionRefund(claim)
    const { error: saveError } = await db.rpc('finish_session_refund', { p_id: claim.id, p_state: result.state, p_refund_id: result.refundId ?? null, p_note: result.note ?? null })
    if (saveError) throw saveError
    return json({ state: result.state })
  } catch (error) {
    console.error('payment-refund', error instanceof Error ? error.message : 'failed')
    return json({ error: 'The refund result could not be saved. Check it again in a moment.' }, 502)
  }
})
