import { db, json, platformReady, receipt, sandboxEnabled } from '../_shared/paypal.ts'
import { appOrigin, configured, connection, isHosted, openCheckout, verifyConnection } from '../_shared/providers.ts'
import { activeAttempt, reconcile, release } from '../_shared/hosted.ts'

/** A checkout page is reused for 20 minutes, then replaced. Stripe pages close after 60. */
const REUSE = 20 * 60_000

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return json({})
  if (req.method !== 'POST') return json({}, 405)
  try {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
    if (!token) return json({}, 401)
    const { data: { user } } = await db.auth.getUser(token)
    if (!user) return json({}, 401)
    if (!sandboxEnabled()) return json({ error: 'Test checkout only' }, 503)
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object' || Object.keys(body).some(key => !['bookingRequestId', 'action', 'provider'].includes(key)) ||
      typeof body.bookingRequestId !== 'string' || !['options', 'start', 'check'].includes(body.action)) return json({}, 400)
    const { bookingRequestId: id, action, provider } = body
    const { data: booking, error } = await db.from('booking_requests')
      .select('instructor_id,status,payment_status,waivers_acknowledged').eq('id', id).eq('parent_user_id', user.id).maybeSingle()
    if (error || !booking) return json({}, 404)

    if (action === 'check') {
      const { data: latest, error: readError } = await db.from('payments').select('*').eq('booking_request_id', id)
        .eq('parent_user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (readError) throw readError
      if (!latest || !isHosted(latest.provider) || !['created', 'pending'].includes(latest.status)) return latest ? receipt(latest) : json({ payment: null })
      return receipt((await reconcile(latest)).payment)
    }

    if (action === 'options') {
      const { data: seller, error: sellerError } = await db.from('paypal_sandbox_sellers').select('verified_at').eq('instructor_id', booking.instructor_id).maybeSingle()
      if (sellerError) throw sellerError
      const paypal = seller || Deno.env.get('PAYPAL_PLATFORM_CLIENT_ID') ? !!(platformReady() && seller?.verified_at)
        : !!(Deno.env.get('PAYPAL_SANDBOX_CLIENT_ID') || Deno.env.get('PAYPAL_CLIENT_ID'))
      const ready = async (name: 'stripe' | 'square') => configured(name) && !!(await connection(name, { instructor: booking.instructor_id }))?.verified_at
      return json({ paypal, stripe: await ready('stripe'), square: await ready('square') })
    }

    if (!isHosted(provider)) return json({}, 400)
    if (!['approved', 'enrolled'].includes(booking.status) || ['paid', 'refunded'].includes(booking.payment_status) ||
      booking.waivers_acknowledged?.booking_policy_v1 !== true) return json({}, 409)
    const row = await connection(provider, { instructor: booking.instructor_id })
    // Turning a connection off clears verified_at. Never turn it back on from checkout.
    if (!configured(provider) || !row?.verified_at || await verifyConnection(row) !== 'connected') return json({ error: 'unavailable' }, 409)

    const attempt = await activeAttempt(id)
    if (attempt && isHosted(attempt.provider)) {
      const { payment, open } = await reconcile(attempt)
      if (payment.receipt_number) return receipt(payment)
      const { data: course } = await db.from('classes').select('price').eq('id', attempt.course_id).single()
      const same = attempt.provider === provider && attempt.provider_account_id === row.account_id &&
        Number(course?.price) === Number(attempt.gross_amount) && Date.now() - Date.parse(attempt.created_at) < REUSE
      if (same && open && attempt.checkout_url) return json({ url: attempt.checkout_url })
      if (!same || attempt.paypal_order_id) {
        const closed = await release(attempt)
        if (closed.receipt_number) return receipt(closed)
      }
    } else if (attempt) {
      // An uncaptured PayPal order cannot take money once its attempt is closed here.
      const { data: closed, error: closeError } = await db.from('payments').update({ status: 'failed' }).eq('id', attempt.id)
        .in('status', ['created', 'pending']).is('capture_started_at', null).is('paypal_capture_id', null).select('id').maybeSingle()
      if (closeError) throw closeError
      if (!closed) return json({ error: 'processing' }, 409)
    }

    const { data: payment, error: unavailable } = await db.rpc('prepare_hosted_checkout', { p_user: user.id, p_booking: id, p_provider: provider })
    if (unavailable || !payment) return json({ error: 'Refresh Payments to check the booking and price.' }, 409)
    if (payment.checkout_url) return json({ url: payment.checkout_url })
    const page = await openCheckout(payment, appOrigin(req) + '/bookings?booking=' + encodeURIComponent(id) + '&checkout=' + provider)
    const { data: saved, error: saveError } = await db.from('payments')
      .update({ paypal_order_id: page.order, checkout_id: page.checkout, checkout_url: page.url })
      .eq('id', payment.id).eq('status', 'pending').select('id').maybeSingle()
    if (saveError || !saved) throw new Error('Checkout changed')
    return json({ url: page.url })
  } catch (error) {
    console.error('hosted-checkout', error instanceof Error ? error.message : 'failed')
    return json({ error: 'Checkout unavailable. Check Payments before retrying.' }, 502)
  }
})
