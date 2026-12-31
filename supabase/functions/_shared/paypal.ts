import { validCheckoutBody } from './checkoutBody.ts'
import { release } from './hosted.ts'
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
export function platformReady() {
  return sandboxEnabled() && ['CLIENT_ID','CLIENT_SECRET','MERCHANT_ID','WEBHOOK_ID']
    .every(key => Deno.env.get('PAYPAL_PLATFORM_'+key)?.trim())
}

export async function verifySeller(row:{tracking_id:string;merchant_id:string|null}) {
  const api = await paypal(true)
  const base = '/v1/customer/partners/'+encodeURIComponent(secret('PAYPAL_PLATFORM_MERCHANT_ID'))+'/merchant-integrations'
  let id = row.merchant_id
  if (!id) {
    const match = await api(base+'?tracking_id='+encodeURIComponent(row.tracking_id))
    id = match.merchant_id
  }
  if (!id || !/^[A-Z0-9]{13}$/.test(id) || id===secret('PAYPAL_PLATFORM_MERCHANT_ID')) return null
  const seller = await api(base+'/'+id)
  if (seller.merchant_id!==id || seller.tracking_id!==row.tracking_id ||
      seller.payments_receivable!==true || seller.primary_email_confirmed!==true) return null
  const granted = seller.oauth_integrations?.some((integration:any) =>
    integration.oauth_third_party?.some((grant:any) =>
      grant.partner_client_id===secret('PAYPAL_PLATFORM_CLIENT_ID') &&
      grant.scopes?.some((scope:string)=>scope.endsWith('/payments/payment/authcapture') || scope.endsWith('/payments/realtimepayment'))))
  return granted ? id : null
}

export async function paypal(platform=false, seller?:string) {
  if (platform && !sandboxEnabled()) throw new Error('Sandbox only')
  const client = platform ? secret('PAYPAL_PLATFORM_CLIENT_ID') : paypalSetting('CLIENT_ID')
  const password = platform ? secret('PAYPAL_PLATFORM_CLIENT_SECRET') : paypalSetting('CLIENT_SECRET')
  const headers:Record<string,string> = {}
  const bn = Deno.env.get('PAYPAL_PLATFORM_BN_CODE')
  if (platform && bn) headers['PayPal-Partner-Attribution-Id']=bn
  if (seller && platform) {
    const encode = (data:object) => btoa(JSON.stringify(data)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
    headers['PayPal-Auth-Assertion']=encode({alg:'none'})+'.'+encode({iss:client,payer_id:seller})+'.'
  }
  const mode = Deno.env.get('PAYPAL_ENV') || 'sandbox'
  if (!['live','sandbox'].includes(mode)) throw new Error('Invalid PAYPAL_ENV')
  const base = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'
  const response = await fetch(base + '/v1/oauth2/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa(client + ':' + password) },
    body: new URLSearchParams({ grant_type: 'client_credentials' }),
  })
  if (!response.ok) throw new Error('PayPal authorization unavailable')
  const { access_token } = await response.json()
  return async (path: string, body?: unknown, key?: string) => {
    const res = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...headers, Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json',
        ...(key ? { 'PayPal-Request-Id': key, Prefer: 'return=representation' } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
    const data = await res.json()
    if (res.status===404 && path.includes('/merchant-integrations')) return {}
    if (!res.ok && res.status===400 && path==='/v1/notifications/verify-webhook-signature') return {verification_status:'FAILURE'}
    if (!res.ok) {
      console.error('PayPal', res.status, data.debug_id, data.details?.[0]?.issue)
      throw Object.assign(new Error(data.details?.[0]?.issue || 'PayPal request failed'), {status:res.status})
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
      const body = await req.json().catch(() => null)
      if (!validCheckoutBody(body, capture)) return json({},400)
      const { bookingRequestId, orderId, config, merchantId } = body
      if (typeof bookingRequestId !== 'string' || (capture && (typeof orderId !== 'string' || !/^[A-Z0-9]+$/.test(orderId)))) return json({},400)
      if (capture) {
        const {data} = await db.from('payments').select('*').eq('parent_user_id',user.id)
          .eq('booking_request_id',bookingRequestId).eq('paypal_order_id',orderId).single()
        if (data?.status === 'completed' || data?.status === 'refunded') return receipt(data)
        if (!data || data.paypal_capture_id) return json({},409)
      }
      const {data:booking,error:bookingError}=await db.from('booking_requests')
        .select('instructor_id,status,payment_status,waivers_acknowledged').eq('id',bookingRequestId).eq('parent_user_id',user.id).maybeSingle()
      if (bookingError || !booking) return json({},404)
      if (!['approved','enrolled'].includes(booking.status) || ['paid','refunded'].includes(booking.payment_status) ||
          booking.waivers_acknowledged?.booking_policy_v1 !== true) return json({},409)
      const {data:row,error:readError}=await db.from('paypal_sandbox_sellers').select('*')
        .eq('instructor_id',booking.instructor_id).maybeSingle()
      if (readError) throw readError
      const platform = !!row || !!Deno.env.get('PAYPAL_PLATFORM_CLIENT_ID')
      const seller = row?.merchant_id ?? null
      if (platform && (!platformReady() || !seller || !row.verified_at || await verifySeller(row)!==seller))
        return json({state:'seller_unavailable'},config ? 200 : 409)
      if (!capture && config===true) return json({
        clientId:platform ? secret('PAYPAL_PLATFORM_CLIENT_ID') : paypalSetting('CLIENT_ID'),
        merchantId:seller, bnCode:platform ? Deno.env.get('PAYPAL_PLATFORM_BN_CODE') : undefined,
      })
      if ((merchantId ?? null)!==seller) return json({},409)
      const {data:attempt,error:attemptError}=await db.from('payments')
        .select('*').eq('booking_request_id',bookingRequestId)
        .in('status',['created','pending']).maybeSingle()
      if (attemptError) throw attemptError
      if (attempt && attempt.provider!=='paypal') {
        // Close the Stripe or Square page first, so only one checkout can take money.
        if (capture || (await release(attempt)).receipt_number) return json({},409)
      } else if (attempt && attempt.paypal_seller_id!==seller) {
        if (capture || attempt.capture_started_at || attempt.paypal_capture_id) return json({},409)
        const {error:expireError}=await db.from('payments').update({status:'failed'}).eq('id',attempt.id)
          .in('status',['created','pending']).is('capture_started_at',null).is('paypal_capture_id',null).select('id').single()
        if (expireError) return json({},409)
      }
      const api = await paypal(platform,seller)
      const {data, error: unavailable} = await db.rpc('prepare_paypal',{
        p_user:user.id,p_booking:bookingRequestId,p_order:capture ? orderId : null,
      })
      if (unavailable || !data) return json({error:'Refresh Payments to check the booking and price.'},409)
      if ((data.provider ?? 'paypal')!=='paypal' || data.paypal_seller_id!==seller || data.paypal_capture_id) return json({},409)
      return await handler(api,data)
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
