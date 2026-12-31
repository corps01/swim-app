import { db, secret } from './paypal.ts'

export type HostedProvider = 'stripe' | 'square'
export const isHosted = (value: unknown): value is HostedProvider => value === 'stripe' || value === 'square'
const STRIPE_VERSION = '2026-12-16.endive'
const SQUARE_VERSION = '2026-12-16'
const SQUARE = 'https://connect.squareupsandbox.com'
const SQUARE_SCOPES = 'MERCHANT_PROFILE_READ PAYMENTS_READ PAYMENTS_WRITE ORDERS_READ ORDERS_WRITE'

export class ProviderError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Test credentials only. A live Stripe key is treated as not configured. */
export function configured(provider: HostedProvider) {
  if (provider === 'stripe') return /^[sr]k_test_/.test(Deno.env.get('STRIPE_TEST_SECRET_KEY')?.trim() ?? '')
  return /^sandbox-/.test(Deno.env.get('SQUARE_SANDBOX_APPLICATION_ID')?.trim() ?? '') &&
    !!Deno.env.get('SQUARE_SANDBOX_APPLICATION_SECRET')?.trim()
}

/** Return pages are limited to the published app and local development. */
export function appOrigin(req: Request) {
  const origin = req.headers.get('origin') ?? ''
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) return origin
  return (Deno.env.get('APP_ORIGIN') || 'https://swim-app-corps01s-projects.vercel.app').replace(/\/+$/, '')
}

async function read(provider: string, response: Response) {
  const data = await response.json().catch(() => ({}))
  if (response.ok) return data
  const code = data.error?.code ?? data.error?.type ?? data.errors?.[0]?.code ?? data.type ?? 'unknown'
  console.error(provider, response.status, code, data.error?.param ?? data.errors?.[0]?.field ?? '')
  throw new ProviderError(String(code), response.status)
}

export async function stripe(path: string, options: { account?: string; body?: Record<string, unknown>; key?: string } = {}) {
  if (!configured('stripe')) throw new Error('Stripe test mode is not configured')
  // Stripe's v2 endpoints take JSON, v1 takes form fields.
  const v2 = path.startsWith('/v2/')
  return read('Stripe', await fetch('https://api.stripe.com' + path, {
    method: options.body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + secret('STRIPE_TEST_SECRET_KEY').trim(), 'Stripe-Version': STRIPE_VERSION,
      ...(v2 && options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.account ? { 'Stripe-Account': options.account } : {}),
      ...(options.key ? { 'Idempotency-Key': options.key } : {}),
    },
    signal: AbortSignal.timeout(30_000),
    body: options.body && (v2 ? JSON.stringify(options.body) : new URLSearchParams(options.body as Record<string, string>)),
  }))
}

async function square(path: string, token: string | null, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  return read('Square', await fetch(SQUARE + path, {
    method,
    headers: {
      'Content-Type': 'application/json', 'Square-Version': SQUARE_VERSION,
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    signal: AbortSignal.timeout(30_000),
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
}

const bytes = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0))
const base64 = (data: Uint8Array) => btoa(String.fromCharCode(...data))
async function vault() {
  const seed = new TextEncoder().encode('deep-goal-square:' + secret('SQUARE_SANDBOX_APPLICATION_SECRET').trim())
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', seed), 'AES-GCM', false, ['encrypt', 'decrypt'])
}
async function seal(value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await vault(), new TextEncoder().encode(JSON.stringify(value)))
  return base64(iv) + '.' + base64(new Uint8Array(data))
}
async function unseal(value: string): Promise<{ access: string; refresh: string }> {
  const [iv, data] = value.split('.').map(bytes)
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await vault(), data)))
}

// deno-lint-ignore no-explicit-any
export type Connection = any
export const connections = () => db.from('payment_connections')
export async function connection(provider: HostedProvider, by: { instructor?: string; account?: string }): Promise<Connection | null> {
  let query = connections().select('*').eq('provider', provider)
  query = by.account ? query.eq('account_id', by.account) : query.eq('instructor_id', by.instructor)
  const { data, error } = await query.maybeSingle()
  if (error) throw error
  return data
}
async function change(row: Connection, values: Record<string, unknown>) {
  const { error } = await connections().update(values).eq('instructor_id', row.instructor_id).eq('provider', row.provider)
  if (error) throw error
  Object.assign(row, values)
}

/** Square access lasts 30 days. Renew it well before then. */
async function squareToken(row: Connection) {
  if (!row?.credentials) throw new Error('Square is not connected')
  const saved = await unseal(row.credentials)
  const left = Date.parse(row.credentials_expire_at) - Date.now()
  if (left > 22 * 86400_000) return saved.access
  try {
    const next = await square('/oauth2/token', null, {
      client_id: secret('SQUARE_SANDBOX_APPLICATION_ID').trim(), client_secret: secret('SQUARE_SANDBOX_APPLICATION_SECRET').trim(),
      grant_type: 'refresh_token', refresh_token: saved.refresh,
    })
    await change(row, {
      credentials: await seal({ access: next.access_token, refresh: next.refresh_token || saved.refresh }),
      credentials_expire_at: next.expires_at,
    })
    return next.access_token as string
  } catch (error) {
    if (left > 60_000) return saved.access
    throw error
  }
}

export async function startConnection(provider: HostedProvider, user: { id: string; email?: string }, origin: string) {
  let row = await connection(provider, { instructor: user.id })
  if (!row) {
    const { error } = await connections().insert({ instructor_id: user.id, provider })
    if (error && error.code !== '23505') throw error
    row = await connection(provider, { instructor: user.id })
  }
  if (row.disabled_at) await change(row, { disabled_at: null })
  const page = origin + '/instructor/payments/providers'
  if (provider === 'stripe') {
    if (!row.account_id) {
      const account = await stripe('/v2/core/accounts', {
        key: 'account-v2-' + user.id,
        body: {
          // The instructor owns the account, pays Stripe's fees and uses Stripe's own dashboard.
          dashboard: 'full', identity: { country: 'US' },
          configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
          defaults: { responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' } },
          metadata: { instructor_id: user.id },
        },
      })
      await change(row, { account_id: account.id })
    }
    const link = await stripe('/v2/core/account_links', {
      body: {
        account: row.account_id,
        use_case: {
          type: 'account_onboarding',
          account_onboarding: { refresh_url: page + '?provider=stripe', return_url: page + '?provider=stripe' },
        },
      },
    })
    return link.url as string
  }
  const state = crypto.randomUUID() + crypto.randomUUID()
  await change(row, { oauth_state: state, oauth_started_at: new Date().toISOString() })
  return SQUARE + '/oauth2/authorize?' + new URLSearchParams({
    client_id: secret('SQUARE_SANDBOX_APPLICATION_ID').trim(), scope: SQUARE_SCOPES, state, session: 'true',
  })
}

/** The signed-in instructor must be the one who started the Square sign-in. */
export async function finishSquare(instructor: string, code: string, state: string) {
  const { data: row, error } = await connections().update({ oauth_state: null, oauth_started_at: null })
    .eq('provider', 'square').eq('instructor_id', instructor).eq('oauth_state', state)
    .gt('oauth_started_at', new Date(Date.now() - 20 * 60_000).toISOString()).select('*').maybeSingle()
  if (error) throw error
  if (!row) return 'expired' as const
  const token = await square('/oauth2/token', null, {
    client_id: secret('SQUARE_SANDBOX_APPLICATION_ID').trim(), client_secret: secret('SQUARE_SANDBOX_APPLICATION_SECRET').trim(),
    grant_type: 'authorization_code', code,
  })
  const { error: saveError } = await connections().update({
    account_id: token.merchant_id, location_id: null, verified_at: null,
    credentials: await seal({ access: token.access_token, refresh: token.refresh_token }), credentials_expire_at: token.expires_at,
  }).eq('provider', 'square').eq('instructor_id', instructor)
  if (saveError?.code === '23505') return 'duplicate' as const
  if (saveError) throw saveError
  return 'saved' as const
}

/** Ask the provider whether this account can take payments right now. */
export async function verifyConnection(row: Connection | null): Promise<'disconnected' | 'pending' | 'restricted' | 'connected'> {
  if (!row?.account_id || row.disabled_at || (row.provider === 'square' && !row.credentials)) return 'disconnected'
  let ready = false, started = true
  try {
    if (row.provider === 'stripe') {
      const account = await stripe('/v2/core/accounts/' + encodeURIComponent(row.account_id) +
        '?include[0]=configuration.merchant&include[1]=requirements')
      ready = account.closed !== true && account.configuration?.merchant?.capabilities?.card_payments?.status === 'active'
      // Anything Stripe still needs from the instructor means setup is not finished.
      started = !(account.requirements?.entries ?? []).some((entry: { awaiting_action_from?: string }) => entry.awaiting_action_from === 'user')
    } else {
      const { locations = [] } = await square('/v2/locations', await squareToken(row))
      const usable = locations.filter((place: { status: string; currency: string; capabilities?: string[] }) =>
        place.status === 'ACTIVE' && place.currency === 'USD' && place.capabilities?.includes('CREDIT_CARD_PROCESSING'))
      const chosen = usable.find((place: { id: string }) => place.id === row.location_id) ?? usable[0]
      ready = !!chosen
      if (chosen && chosen.id !== row.location_id) await change(row, { location_id: chosen.id })
    }
  } catch (error) {
    if (!(error instanceof ProviderError) || ![401, 403, 404].includes(error.status)) throw error
  }
  if (ready !== !!row.verified_at) await change(row, { verified_at: ready ? new Date().toISOString() : null })
  return ready ? 'connected' : started ? 'restricted' : 'pending'
}

export async function disconnect(row: Connection) {
  if (row.provider === 'stripe') {
    // Keep the account so the same instructor can turn it back on.
    await change(row, { verified_at: null, disabled_at: new Date().toISOString() })
    return
  }
  if (row.credentials) {
    try {
      const response = await fetch(SQUARE + '/oauth2/revoke', {
        method: 'POST',
        headers: {
          Authorization: 'Client ' + secret('SQUARE_SANDBOX_APPLICATION_SECRET').trim(),
          'Content-Type': 'application/json', 'Square-Version': SQUARE_VERSION,
        },
        body: JSON.stringify({ client_id: secret('SQUARE_SANDBOX_APPLICATION_ID').trim(), merchant_id: row.account_id }),
      })
      await read('Square', response)
    } catch (error) {
      if (!(error instanceof ProviderError) || error.status >= 500) throw error
    }
  }
  const { error } = await connections().delete().eq('instructor_id', row.instructor_id).eq('provider', 'square')
  if (error) throw error
}

// deno-lint-ignore no-explicit-any
export type Attempt = any
/** `ref` is our own marker on a refund sent from here, so a lost response can be found again. */
export interface ProviderRefund { id: string; cents: number; at?: string; status: 'done' | 'pending' | 'failed'; ref?: string }
export interface ProviderPayment {
  id: string; cents: number; currency: string; paidAt?: string; fee: number | null; email?: string
  refunds: ProviderRefund[]
}
export interface CheckoutState { open: boolean; payment: ProviderPayment | null }

export async function openCheckout(payment: Attempt, returnUrl: string): Promise<{ order: string; checkout: string; url: string }> {
  const cents = Math.round(Number(payment.gross_amount) * 100)
  const name = Array.from(payment.snapshot.course + ' · ' + payment.snapshot.swimmer).slice(0, 120).join('')
  if (payment.provider === 'stripe') {
    const session = await stripe('/v1/checkout/sessions', {
      account: payment.provider_account_id, key: 'checkout-v2-' + payment.id,
      body: {
        mode: 'payment', 'allowed_payment_method_types[0]': 'card',
        'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(cents), 'line_items[0][price_data][product_data][name]': name,
        // Without this Stripe offers to charge in the visitor's own currency. Prices and receipts are in USD.
        'adaptive_pricing[enabled]': 'false',
        // Link adds a Bank option even when only cards are allowed.
        'wallet_options[link][display]': 'never',
        client_reference_id: payment.id, 'metadata[booking]': payment.booking_request_id,
        'payment_intent_data[metadata][payment]': payment.id, 'payment_intent_data[metadata][booking]': payment.booking_request_id,
        // Settle immediately so the fee is known when the payment is confirmed.
        'payment_intent_data[capture_method]': 'automatic',
        // Fixed from the attempt, so a retried request matches the original.
        expires_at: String(Math.floor(Date.parse(payment.created_at) / 1000) + 3600),
        success_url: returnUrl, cancel_url: returnUrl,
      },
    })
    return { order: session.id, checkout: session.id, url: session.url }
  }
  const row = await connection('square', { account: payment.provider_account_id })
  const { payment_link: link } = await square('/v2/online-checkout/payment-links', await squareToken(row), {
    idempotency_key: payment.id,
    order: {
      location_id: row.location_id, reference_id: payment.id, metadata: { booking: payment.booking_request_id },
      line_items: [{ name, quantity: '1', base_price_money: { amount: cents, currency: 'USD' } }],
    },
    checkout_options: { redirect_url: returnUrl, allow_tipping: false },
  })
  return { order: link.order_id, checkout: link.id, url: link.url }
}

export async function readCheckout(payment: Attempt): Promise<CheckoutState> {
  if (!payment.paypal_order_id) return { open: false, payment: null }
  if (payment.provider === 'stripe') {
    const account = payment.provider_account_id
    const session = await stripe('/v1/checkout/sessions/' + encodeURIComponent(payment.paypal_order_id) +
      '?expand[]=payment_intent.latest_charge.balance_transaction', { account })
    if (session.client_reference_id !== payment.id || session.livemode === true) throw new Error('Checkout mismatch')
    const intent = session.payment_intent, charge = intent?.latest_charge
    if (session.payment_status !== 'paid' || !charge?.id) return { open: session.status === 'open', payment: null }
    const { data: refunds } = await stripe('/v1/refunds?limit=100&payment_intent=' + encodeURIComponent(intent.id), { account })
    return { open: false, payment: {
      id: intent.id, cents: session.amount_total, currency: String(session.currency).toUpperCase(),
      paidAt: new Date(charge.created * 1000).toISOString(), fee: charge.balance_transaction?.fee ?? null,
      email: session.customer_details?.email,
      refunds: refunds.map((r: { id: string; amount: number; created: number; status: string; metadata?: Record<string, string> }) => ({
        id: r.id, cents: r.amount, at: new Date(r.created * 1000).toISOString(), ref: r.metadata?.session_refund,
        status: r.status === 'succeeded' ? 'done' : ['failed', 'canceled'].includes(r.status) ? 'failed' : 'pending',
      })),
    } }
  }
  const token = await squareToken(await connection('square', { account: payment.provider_account_id }))
  const { order } = await square('/v2/orders/' + encodeURIComponent(payment.paypal_order_id), token)
  if (order.reference_id !== payment.id) throw new Error('Checkout mismatch')
  for (const tender of order.tenders ?? []) {
    const { payment: paid } = await square('/v2/payments/' + encodeURIComponent(tender.payment_id ?? tender.id), token)
    if (paid.status !== 'COMPLETED' || paid.order_id !== order.id) continue
    const refunds: ProviderRefund[] = []
    for (const id of paid.refund_ids ?? []) {
      const { refund } = await square('/v2/refunds/' + encodeURIComponent(id), token)
      refunds.push({ id: refund.id, cents: refund.amount_money.amount, at: refund.created_at, ref: refund.reason?.match(/^Session refund (\S+)$/)?.[1],
        status: refund.status === 'COMPLETED' ? 'done' : refund.status === 'PENDING' ? 'pending' : 'failed' })
    }
    const fees = paid.processing_fee as { amount_money?: { amount: number } }[] | undefined
    return { open: false, payment: {
      id: paid.id, cents: paid.total_money.amount, currency: paid.total_money.currency, paidAt: paid.created_at,
      fee: fees?.length ? fees.reduce((sum, fee) => sum + (fee.amount_money?.amount ?? 0), 0) : null,
      email: paid.buyer_email_address, refunds,
    } }
  }
  return { open: ['OPEN', 'DRAFT'].includes(order.state), payment: null }
}

/** Stop an unpaid checkout page from accepting a payment. */
export async function endCheckout(payment: Attempt) {
  if (!payment.checkout_id) return
  try {
    if (payment.provider === 'stripe') {
      await stripe('/v1/checkout/sessions/' + encodeURIComponent(payment.checkout_id) + '/expire', { account: payment.provider_account_id, body: {} })
    } else {
      const token = await squareToken(await connection('square', { account: payment.provider_account_id }))
      await square('/v2/online-checkout/payment-links/' + encodeURIComponent(payment.checkout_id), token, undefined, 'DELETE')
    }
  } catch (error) {
    // Already paid, expired or removed. The caller reads the result again before continuing.
    if (!(error instanceof ProviderError) || ![400, 404].includes(error.status)) throw error
  }
}

/** Returns the whole payment, or one part of it for a Session refund. */
export async function refundPayment(payment: Attempt, paid: ProviderPayment, part?: { cents: number; key: string; ref: string }): Promise<string> {
  const key = part?.key ?? 'refund-' + payment.id
  if (payment.provider === 'stripe') {
    return (await stripe('/v1/refunds', { account: payment.provider_account_id, key, body: {
      payment_intent: paid.id, ...(part ? { amount: String(part.cents), 'metadata[session_refund]': part.ref } : {}),
    } })).id
  }
  const token = await squareToken(await connection('square', { account: payment.provider_account_id }))
  return (await square('/v2/refunds', token, {
    idempotency_key: key, payment_id: paid.id, amount_money: { amount: part?.cents ?? paid.cents, currency: paid.currency },
    reason: part ? 'Session refund ' + part.ref : 'Booking is no longer available',
  })).refund.id
}
