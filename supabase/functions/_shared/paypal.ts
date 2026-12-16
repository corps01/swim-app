import { createClient } from 'jsr:@supabase/supabase-js@2'

export function secret(key: string) {
  const value = Deno.env.get(key)
  if (!value) throw new Error('Missing ' + key)
  return value
}
export const db = createClient(secret('SUPABASE_URL'), secret('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
})
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
export function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: cors })
}
export function sandboxEnabled() {
  return (Deno.env.get('PAYPAL_ENV') || 'sandbox') === 'sandbox'
}
export function paypalSetting(name: 'CLIENT_ID' | 'CLIENT_SECRET' | 'WEBHOOK_ID') {
  if (sandboxEnabled()) {
    const sandbox = Deno.env.get('PAYPAL_SANDBOX_' + name)
    if (sandbox) return sandbox
  }
  if (name === 'CLIENT_SECRET' && !Deno.env.get('PAYPAL_CLIENT_SECRET')) return secret('PAYPAL_SECRET_KEY')
  return secret('PAYPAL_' + name)
}
export async function paypal() {
  const mode = Deno.env.get('PAYPAL_ENV') || 'sandbox'
  if (!['live','sandbox'].includes(mode)) throw new Error('Invalid PAYPAL_ENV')
  const base = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'
  const response = await fetch(base + '/v1/oauth2/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa(paypalSetting('CLIENT_ID') + ':' + paypalSetting('CLIENT_SECRET')) },
    body: new URLSearchParams({ grant_type: 'client_credentials' }),
  })
  if (!response.ok) throw new Error('PayPal authorization unavailable')
  const { access_token } = await response.json()
  return async (path: string, body?: unknown, key?: string) => {
    const res = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json',
        ...(key ? { 'PayPal-Request-Id': key, Prefer: 'return=representation' } : {}),
      },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok && res.status===400 && path==='/v1/notifications/verify-webhook-signature') return {verification_status:'FAILURE'}
    if (!res.ok) {
      console.error('PayPal', res.status, data.debug_id, data.details?.[0]?.issue)
      throw new Error(data.details?.[0]?.issue || 'PayPal request failed')
    }
    return data
  }
}
export type Provider = Awaited<ReturnType<typeof paypal>>
export function checkout(capture: boolean, handler: (api: Provider, payment: any) => Promise<Response>) {
  Deno.serve(async req => {
    if (req.method === 'OPTIONS') return new Response(null,{headers:cors})
    if (req.method !== 'POST') return json({},405)
    try {
      const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
      if (!token) return json({},401)
      const { data: { user }, error } = await db.auth.getUser(token)
      if (error || !user) return json({},401)
      if (!sandboxEnabled()) return json({error:'Sandbox checkout only'},503)
      const { bookingRequestId, orderId, config } = await req.json()
      if (!capture && config === true) {
        // Only the public SDK identifier may leave the function.
        return json({clientId:paypalSetting('CLIENT_ID')})
      }
      if (typeof bookingRequestId !== 'string' || (capture && (typeof orderId !== 'string' || !/^[A-Z0-9]+$/.test(orderId)))) return json({},400)
      if (capture) {
        const {data} = await db.from('payments').select('*').eq('parent_user_id',user.id)
          .eq('booking_request_id',bookingRequestId).eq('paypal_order_id',orderId).single()
        if (data?.status === 'completed' || data?.status === 'refunded') return receipt(data)
      }
      const {data:booking,error:bookingError}=await db.from('booking_requests')
        .select('waivers_acknowledged').eq('id',bookingRequestId).eq('parent_user_id',user.id).maybeSingle()
      if (bookingError || !booking) return json({},404)
      if (booking.waivers_acknowledged?.booking_policy_v1 !== true) return json({error:'Accept the booking policy first.'},409)
      const {data, error: unavailable} = await db.rpc('prepare_paypal',{
        p_user:user.id,p_booking:bookingRequestId,p_order:capture ? orderId : null,
      })
      if (unavailable || !data) return json({error:'Refresh Payments to check the booking and price.'},409)
      return await handler(await paypal(),data)
    } catch {
      return json({error:'PayPal unavailable. Check Payments before retrying.'},502)
    }
  })
}
export function receipt(payment: Record<string,unknown>) {
  const safe = {...payment}
  delete safe.raw_capture_payload
  delete safe.raw_webhook_payload
  return json({payment:safe})
}
export async function settle(orderId: string, capture: unknown, payer: unknown, event: unknown = null) {
  const {data,error} = await db.rpc('settle_paypal',{p_order:orderId,p_capture:capture,p_payer:payer ?? {},p_event:event})
  if (error || !data) throw new Error('Reconciliation failed')
  return data
}
