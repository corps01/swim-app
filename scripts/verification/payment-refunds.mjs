// Synthetic checks for migration 65 and the payment-refund function. See pg-lab.mjs for setup.
// Runs the real Edge Function code over the disposable database, with in-memory Stripe, Square and PayPal.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const eq = assert.deepEqual, plain = value => JSON.parse(JSON.stringify(value))

/** The parts of supabase-js these functions use, as the service role. One request at a time. */
export function serviceClient(w, user) {
  let queue = Promise.resolve()
  const run = (sql, args) => {
    const next = queue.then(() => w.service(q => q(sql, args))).then(data => ({ data: plain(data), error: null }), error => ({ data: null, error: { message: error.message, code: error.code } }))
    queue = next.catch(() => {})
    return next
  }
  const from = table => {
    let action = 'select', fields = '*', values, single, tail = ''
    const filters = [], args = [], add = (sql, value) => { args.push(value); filters.push(sql.replace('?', '$' + args.length)); return api }
    const api = {
      select(list = '*') { fields = list; return api }, update(v) { action = 'update'; values = v; return api }, eq: (c, v) => add(`${c}=?`, v), neq: (c, v) => add(`${c}<>?`, v),
      in: (c, v) => add(`${c}=any(?)`, v), is(c, v) { filters.push(`${c} is ${v}`); return api }, gt: (c, v) => add(`${c}>?`, v),
      order(c, o) { tail += ` order by ${c} ${o?.ascending === false ? 'desc' : 'asc'}`; return api }, limit(n) { tail += ` limit ${n}`; return api },
      single() { single = 1; return api }, maybeSingle() { single = 0; return api },
      then(...done) {
        const where = filters.length ? ' where ' + filters.join(' and ') : ''
        const set = values && Object.keys(values).map(k => { args.push(values[k]); return `${k}=$${args.length}` }).join(',')
        return run(action === 'update' ? `update ${table} set ${set}${where} returning ${fields}` : `select ${fields} from ${table}${where}${tail}`, args).then(r => r.error || single === undefined ? r
          : r.data.length > 1 || (single && !r.data.length) ? { data: null, error: { code: 'PGRST116', message: 'rows' } } : { data: r.data[0] ?? null, error: null }).then(...done)
      },
    }
    return api
  }
  return {
    from, auth: { getUser: async token => ({ data: { user: token ? { id: token } : user ?? null } }) },
    rpc: async (name, args) => {
      const keys = Object.keys(args), r = await run(`select to_json(public.${name}(${keys.map((k, i) => `${k}=>$${i + 1}`)})) v`, keys.map(k => args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]))
      return r.error ? r : { data: r.data[0].v, error: null }
    },
  }
}

/** Providers that remember refunds and idempotency keys. `next` changes how the next refund request behaves. */
export function providers() {
  const p = { paid: {}, refunds: {}, keys: {}, sent: [], next: null, status: 'done', orders: true }
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status })
  const words = { stripe: { done: 'succeeded', pending: 'pending', failed: 'failed' }, square: { done: 'COMPLETED', pending: 'PENDING', failed: 'FAILED' }, paypal: { done: 'COMPLETED', pending: 'PENDING', failed: 'FAILED' } }
  const shape = (kind, r) => kind === 'stripe' ? { id: r.id, amount: r.cents, created: 1767100000, status: words.stripe[r.status], metadata: r.ref ? { session_refund: r.ref } : {} }
    : kind === 'square' ? { id: r.id, status: words.square[r.status], amount_money: { amount: r.cents, currency: 'USD' }, created_at: '2026-12-30T12:00:00Z', reason: r.ref && 'Session refund ' + r.ref }
      : { id: r.id, status: words.paypal[r.status], amount: { value: (r.cents / 100).toFixed(2), currency_code: 'USD' }, create_time: '2026-12-30T12:00:00Z', custom_id: r.ref }
  const create = (kind, capture, cents, key, ref) => {
    p.sent.push({ kind, cents, key })
    const mode = p.next
    p.next = null
    if (mode === 'refuse') return reply(kind === 'paypal' ? { details: [{ issue: 'REFUND_FAILED_INSUFFICIENT_FUNDS' }] } : { error: { code: 'balance_insufficient' } }, kind === 'paypal' ? 422 : 400)
    if (mode === 'forbidden') return reply({}, 403)
    if (mode === 'down') throw new TypeError('network')
    const list = p.refunds[capture] ??= []
    const cents2 = cents ?? p.paid[capture].cents
    if (!p.keys[key]) {
      if (list.filter(r => r.status !== 'failed').reduce((n, r) => n + r.cents, cents2) > p.paid[capture].cents) return reply({ error: { code: 'charge_already_refunded' } }, 400)
      list.push(p.keys[key] = { id: 'R' + crypto.randomUUID().slice(0, 8).toUpperCase(), cents: cents2, status: p.status, ref })
    }
    if (mode === 'lost') throw new DOMException('timed out', 'TimeoutError')
    return reply(kind === 'square' ? { refund: shape(kind, p.keys[key]) } : shape(kind, p.keys[key]), 201)
  }
  p.fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
    const { host, pathname, searchParams } = new URL(url), last = pathname.split('/').at(-1), list = id => p.refunds[id] ?? []
    assert.ok(['api.stripe.com', 'connect.squareupsandbox.com', 'api-m.sandbox.paypal.com'].includes(host), 'unexpected host ' + host)
    if (host === 'api.stripe.com') {
      if (method === 'POST' && pathname === '/v1/refunds') return create('stripe', body.get('payment_intent'), body.get('amount') ? Number(body.get('amount')) : null, headers['Idempotency-Key'], body.get('metadata[session_refund]') ?? undefined)
      if (pathname === '/v1/refunds') return reply({ data: list(searchParams.get('payment_intent')).map(r => shape('stripe', r)) })
      const paid = p.paid[last]
      return reply({ client_reference_id: paid.payment, livemode: false, status: 'complete', payment_status: 'paid', amount_total: paid.cents, currency: 'usd',
        payment_intent: { id: last, latest_charge: { id: 'ch', created: 1767000000, balance_transaction: { fee: 100 } } } })
    }
    if (host.includes('square')) {
      if (method === 'POST') { const b = JSON.parse(body); return create('square', b.payment_id, b.amount_money.amount, b.idempotency_key, b.reason.split('Session refund ')[1]) }
      if (pathname.startsWith('/v2/orders/')) return reply({ order: { id: last, reference_id: p.paid[last].payment, state: 'COMPLETED', tenders: [{ payment_id: last }] } })
      if (pathname.startsWith('/v2/payments/')) return reply({ payment: { id: last, order_id: last, status: 'COMPLETED', total_money: { amount: p.paid[last].cents, currency: 'USD' }, created_at: '2026-12-30T10:00:00Z', refund_ids: list(last).map(r => r.id) } })
      return reply({ refund: shape('square', Object.values(p.refunds).flat().find(r => r.id === last)) })
    }
    if (pathname === '/v1/oauth2/token') return reply({ access_token: 'fixture' })
    if (method === 'POST') { const b = JSON.parse(body); p.assertion = headers['PayPal-Auth-Assertion']; return create('paypal', pathname.split('/').at(-2), Math.round(b.amount.value * 100), headers['PayPal-Request-Id'], b.custom_id) }
    if (pathname.startsWith('/v2/payments/refunds/')) return reply(shape('paypal', Object.values(p.refunds).flat().find(r => r.id === last)))
    if (pathname.startsWith('/v2/payments/captures/')) return reply({ id: last, status: 'COMPLETED', amount: { value: (p.paid[last].cents / 100).toFixed(2), currency_code: 'USD' }, create_time: '2026-12-30T10:00:00Z' })
    return p.orders ? reply({ id: last, purchase_units: [{ payments: { refunds: list(last).map(r => shape('paypal', r)) } }] }) : reply({}, 404)
  }
  return p
}

/** Load the shared modules and one function into a private context with fixture settings. */
export function loadFunction(name, db, provider, env = {}) {
  let serve
  const settings = { PAYPAL_ENV: 'sandbox', SUPABASE_URL: 'http://fixture', SUPABASE_SERVICE_ROLE_KEY: 'fixture', STRIPE_TEST_SECRET_KEY: 'sk_test_fixture', SQUARE_SANDBOX_APPLICATION_ID: 'sandbox-fixture', SQUARE_SANDBOX_APPLICATION_SECRET: 'fixture',
    PAYPAL_SANDBOX_CLIENT_ID: 'fixture', PAYPAL_SANDBOX_CLIENT_SECRET: 'fixture', PAYPAL_PLATFORM_CLIENT_ID: 'platform', PAYPAL_PLATFORM_CLIENT_SECRET: 'fixture', PAYPAL_PLATFORM_MERCHANT_ID: 'MERCHANT', PAYPAL_PLATFORM_WEBHOOK_ID: 'HOOK', ...env }
  const context = vm.createContext({ Deno: { serve: fn => { serve = fn }, env: { get: key => settings[key] } }, Response, Request, URL, URLSearchParams, TextEncoder, TextDecoder, AbortSignal, crypto, btoa, atob, fetch: provider.fetch,
    console: { error() {} }, createClient: () => db })
  const load = file => vm.runInContext(ts.transpile(readFileSync(`supabase/functions/${file}.ts`, 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, ''), { target: ts.ScriptTarget.ES2022 }), context)
  for (const file of ['_shared/checkoutBody', '_shared/paypal', '_shared/providers', '_shared/hosted', '_shared/refunds', name + '/index']) load(file)
  return { context, call: async (user, body, method = 'POST') => {
    const r = await serve(new Request('https://fixture.invalid', { method, headers: user ? { authorization: 'Bearer ' + user } : {}, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) }))
    return { status: r.status, ...await r.json() }
  } }
}

export async function refundWorld(w) {
  const f = await family(w), p = providers(), db = serviceClient(w), fn = loadFunction('payment-refund', db, p)
  await w.db.query("insert into payment_connections(instructor_id,provider,account_id,verified_at) values($1,'stripe','acct_1',now())", [f.teacher])
  await w.db.query("insert into payment_connections(instructor_id,provider,account_id,verified_at,credentials,credentials_expire_at) values($1,'square','sq_1',now(),$2,now()+interval '29 days')",
    [f.teacher, await fn.context.seal({ access: 'a', refresh: 'r' })])
  /** A paid weekly booking whose policy refunds `amount` when a Session is cancelled on time. */
  const booked = async (provider, { child = f.ana, amount = 60, price = 100, status = 'completed' } = {}) => {
    const c = await w.course(f.teacher, { places: 3, price, capacity: 9, end: '17:00' })
    await w.rpc(f.teacher, 'set_course_policy', { p_class_id: c.id, p_cutoff_hours: 24, p_on_time: 'refund', p_on_time_amount: amount, p_late: 'none', p_late_amount: null, p_no_show: 'none', p_no_show_amount: null })
    // Each course uses its own weekday so one student can hold several.
    const day = booked.day = (booked.day ?? 0) % 7 + 1, start = `${String(9 + Math.floor((booked.count = (booked.count ?? -1) + 1) / 7)).padStart(2, '0')}:00`
    const b = await w.rpc(f.parent, 'request_course_booking', { p_course: c.id, p_rule: c.rules[day], p_time: start, p_student: child, p_expected_price: price, p_accepted: true })
    await w.rpc(f.teacher, 'review_booking_request', { p_request_id: b.id, p_action: 'approve' })
    const id = crypto.randomUUID(), key = 'P' + id.slice(0, 8).toUpperCase()
    await w.db.query("select set_config('deepgoal.checkout_provider',$1,false)", [provider])
    await w.db.query(`insert into payments(id,booking_request_id,course_id,slot_id,instructor_id,parent_user_id,swimmer_id,gross_amount,status,paypal_order_id,paypal_capture_id,receipt_number,paid_at,snapshot)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`, [id, b.id, c.id, c.rules[day], f.teacher, f.parent, child, price, status, key, status === 'completed' ? key : null, status === 'completed' ? 'R' + key : null,
      status === 'completed' ? new Date() : null, { course: 'Course', swimmer: 'Ana Fixture', parent: 'Family A', minutes: 30, day, time: start + ':00', start: '2026-12-01', end: '', facility: '', address: '', instructor: 'Coach' }])
    await w.db.query("select set_config('deepgoal.checkout_provider','',false)")
    p.paid[key] = { cents: price * 100, payment: id }
    return { c, day, start, booking: b.id, payment: id, key, provider }
  }
  const cancel = async (b, week = 0, child = f.ana) => (await w.rpc(f.parent, 'cancel_session_booking', { p_class_id: b.c.id, p_child_id: child, p_date: await w.nextDate(b.day, 3 + week * 7), p_start: b.start })).billing
  const item = async id => { const r = await w.one('select state,refund_attempt attempt,provider_refund_id refund,note from billing_adjustments where id=$1', [id]); return r }
  const pay = id => w.one('select status,refunded_amount::float refunded,captured_late late from payments where id=$1', [id])
  const place = async b => (await w.one('select count(*)::int n from class_slot_assignments a join child_instructor_relationships e using(class_id,child_id) where a.class_id=$1 and e.status=$2', [b.c.id, 'active'])).n
  return { ...f, p, db, fn, booked, cancel, item, pay, place, send: (id, user = f.teacher) => fn.call(user, { id }) }
}

if (process.argv[1]?.endsWith('payment-refunds.mjs')) await Promise.all([
  suite('Sending a Session refund', async w => {
    const x = await refundWorld(w)
    for (const provider of ['stripe', 'square', 'paypal']) await w.check(`${provider}: a partial refund is confirmed, counted once and keeps the place`, async () => {
      const b = await x.booked(provider), bill = await x.cancel(b)
      eq(bill.state, 'ready')
      x.p.sent = []
      const twice = await Promise.all([x.send(bill.id), x.send(bill.id)])
      eq(twice.map(r => r.state), ['refunded', 'refunded'])
      eq((await x.send(bill.id)).state, 'refunded')
      eq([x.p.refunds[b.key].map(r => r.cents), new Set(x.p.sent.map(s => s.key)).size], [[6000], 1])
      eq([await x.pay(b.payment), (await x.item(bill.id)).state, await x.place(b)], [{ status: 'completed', refunded: 60, late: false }, 'refunded', 1])
      eq((await w.one("select count(*)::int n from notifications where payment_id=$1 and type='refund'", [b.payment])).n, 2)
    })
    await w.check('a full refund for one Session keeps the weekly place', async () => {
      for (const provider of ['stripe', 'paypal']) {
        const b = await x.booked(provider, { amount: 100 }), bill = await x.cancel(b)
        eq((await x.send(bill.id)).state, 'refunded')
        eq([(await x.pay(b.payment)).status, await x.place(b)], ['refunded', 1])
        const later = await w.nextDate(b.day, 10)
        eq((await x.seen(x.parent, later, later)).length, 1)
      }
    })
    await w.check('a full refund made in the provider account still ends the enrollment', async () => {
      const b = await x.booked('stripe')
      x.p.refunds[b.key] = [{ id: 'OUTSIDE1', cents: 10000, status: 'done' }]
      await x.fn.context.reconcile((await w.one('select to_json(p) v from payments p where id=$1', [b.payment])).v, 'evt_out')
      eq([(await x.pay(b.payment)).status, await x.place(b)], ['refunded', 0])
    })
    for (const provider of ['stripe', 'square', 'paypal']) await w.check(`${provider}: a lost response is found again without a second refund`, async () => {
      const b = await x.booked(provider), bill = await x.cancel(b)
      x.p.next = 'down'
      eq((await x.send(bill.id)).state, 'sending')
      await assert.rejects(w.rpc(x.teacher, 'settle_billing_review', { p_id: bill.id, p_note: 'x' }), /sent to the provider/)
      x.p.next = 'lost'; x.p.status = 'pending'
      eq((await x.send(bill.id)).state, 'sending')
      eq((await x.pay(b.payment)).refunded, 0)
      x.p.status = 'done'; x.p.refunds[b.key][0].status = 'done'
      if (provider === 'paypal') x.p.orders = false
      eq((await x.send(bill.id)).state, 'refunded')
      x.p.orders = true
      eq([x.p.refunds[b.key].length, new Set(x.p.sent.filter(s => s.kind === provider).slice(-2).map(s => s.key)).size, (await x.item(bill.id)).attempt], [1, 1, 1])
    })
    await w.check('a definite refusal shows as failed, and trying again uses a new key', async () => {
      const b = await x.booked('stripe'), bill = await x.cancel(b)
      x.p.next = 'refuse'
      eq((await x.send(bill.id)).state, 'failed')
      const { state, note } = await x.item(bill.id)
      eq([state, note], ['failed', 'Stripe did not accept this refund. No money was returned.'])
      eq((await x.send(bill.id)).state, 'refunded')
      const last = x.p.sent.slice(-2)
      assert.notEqual(last[0].key, last[1].key)
      eq((await x.item(bill.id)).note, null)
    })
    await w.check('a refund that fails later at the provider can be sent again', async () => {
      const b = await x.booked('square'), bill = await x.cancel(b)
      x.p.status = 'pending'
      eq((await x.send(bill.id)).state, 'sending')
      x.p.status = 'done'; x.p.refunds[b.key][0].status = 'failed'
      eq((await x.send(bill.id)).state, 'failed')
      eq((await x.send(bill.id)).state, 'refunded')
      eq([x.p.refunds[b.key].map(r => r.status), (await x.pay(b.payment)).refunded], [['failed', 'done'], 60])
    })
    await w.check('a webhook confirms a pending refund', async () => {
      const b = await x.booked('square', { amount: 100 }), bill = await x.cancel(b)
      x.p.status = 'pending'
      await x.send(bill.id)
      x.p.status = 'done'; x.p.refunds[b.key][0].status = 'done'
      await x.fn.context.reconcile((await w.one('select to_json(p) v from payments p where id=$1', [b.payment])).v, 'evt_ref')
      eq([(await x.item(bill.id)).state, await x.place(b), (await x.send(bill.id)).state], ['refunded', 1, 'refunded'])
    })
    await w.check('two Sessions cannot return more than was paid', async () => {
      const b = await x.booked('stripe'), first = await x.cancel(b), second = await x.cancel(b, 1)
      eq([first.state, second.state], ['ready', 'needs_review'])
      const c = await x.booked('stripe'), bill = await x.cancel(c)
      x.p.refunds[c.key] = [{ id: 'OUTSIDE2', cents: 5000, status: 'done' }]
      eq((await x.send(bill.id)).state, 'failed')
      eq((await x.pay(c.payment)).refunded, 50)
      eq((await x.send(bill.id)).state, 'needs_review')
    })
    await w.check('a disconnected or refusing account goes to review and nothing is sent', async () => {
      const b = await x.booked('stripe'), bill = await x.cancel(b), s = await x.booked('square'), sq = await x.cancel(s), pp = await x.booked('paypal'), ppBill = await x.cancel(pp)
      x.p.sent = []
      await w.db.query("update payment_connections set disabled_at=now() where provider='stripe'")
      const saved = await w.one("delete from payment_connections where provider='square' returning *")
      eq([(await x.send(bill.id)).state, (await x.send(sq.id)).state, x.p.sent.length], ['needs_review', 'needs_review', 0])
      assert.match((await x.item(sq.id)).note, /Check the payment in Square/)
      await w.db.query("update payment_connections set disabled_at=null where provider='stripe'")
      await w.db.query('insert into payment_connections select * from json_populate_record(null::payment_connections,$1)', [JSON.stringify(saved)])
      x.p.next = 'forbidden'
      eq((await x.send(ppBill.id)).state, 'needs_review')
      eq((await x.send(ppBill.id)).status, 409)
      eq((await w.rpc(x.teacher, 'settle_billing_review', { p_id: ppBill.id, p_note: 'Returned in PayPal' })).billing.state, 'settled')
    })
    await w.check('a connected PayPal seller is refunded on their own account', async () => {
      const b = await x.booked('paypal'), bill = await x.cancel(b)
      await w.db.query("insert into paypal_sandbox_sellers(instructor_id,tracking_id,merchant_id,verified_at) values($1,gen_random_uuid(),'SELLER1234567',now())", [x.teacher])
      await w.db.query("alter table payments disable trigger user"); await w.db.query("update payments set paypal_seller_id='SELLER1234567' where id=$1", [b.payment]); await w.db.query('alter table payments enable trigger user')
      eq((await x.send(bill.id)).state, 'refunded')
      assert.match(atob(x.p.assertion.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')), /SELLER1234567/)
      await w.db.query('delete from paypal_sandbox_sellers')
    })
    await w.check('live keys, live mode, altered requests and other accounts are refused before a claim', async () => {
      const b = await x.booked('stripe'), bill = await x.cancel(b)
      x.p.sent = []
      const live = loadFunction('payment-refund', x.db, x.p, { STRIPE_TEST_SECRET_KEY: 'sk_live_fixture' }), mode = loadFunction('payment-refund', x.db, x.p, { PAYPAL_ENV: 'live' })
      eq([(await live.call(x.teacher, { id: bill.id })).status, (await mode.call(x.teacher, { id: bill.id })).status], [409, 503])
      const outsider = await w.person('instructor', 'Other')
      eq([(await x.send(bill.id, outsider)).status, (await x.send(bill.id, x.parent)).status, (await x.fn.call(null, { id: bill.id })).status], [404, 404, 401])
      for (const body of [{ id: bill.id, amount: 1 }, { id: 'x' }, {}, [], null]) eq((await x.fn.call(x.teacher, body)).status, 400)
      eq([(await x.item(bill.id)).state, x.p.sent.length], ['ready', 0])
    })
  }),
  suite('Automatic refunds and billing records', async w => {
    const x = await refundWorld(w), row = async id => (await w.one('select to_json(p) v from payments p where id=$1', [id])).v
    await w.check('a completed payment is never returned by a later webhook after the course is cancelled', async () => {
      const b = await x.booked('stripe')
      await w.rpc(x.parent, 'parent_cancel_course_booking', { p_class_id: b.c.id, p_child_id: x.ana })
      eq((await w.one('select status from booking_requests where id=$1', [b.booking])).status, 'declined')
      for (const event of ['evt_a', 'evt_b']) await x.fn.context.reconcile(await row(b.payment), event)
      eq([await x.pay(b.payment), x.p.refunds[b.key]], [{ status: 'completed', refunded: 0, late: false }, undefined])
    })
    await w.check('a payment that arrives after the booking closed goes back once, even after a crash', async () => {
      const b = await x.booked('square', { status: 'pending' })
      await w.rpc(x.parent, 'parent_cancel_course_booking', { p_class_id: b.c.id, p_child_id: x.ana })
      x.p.next = 'down'
      await assert.rejects(x.fn.context.reconcile(await row(b.payment), 'evt_c'))
      eq(await x.pay(b.payment), { status: 'completed', refunded: 0, late: true })
      await x.fn.context.reconcile(await row(b.payment), 'evt_c'); await x.fn.context.reconcile(await row(b.payment), 'evt_d')
      eq([await x.pay(b.payment), x.p.refunds[b.key].length], [{ status: 'refunded', refunded: 100, late: true }, 1])
    })
    await w.check('a normal first payment is kept', async () => {
      const b = await x.booked('stripe', { status: 'pending' })
      await x.fn.context.reconcile(await row(b.payment), 'evt_e')
      eq([await x.pay(b.payment), await x.place(b)], [{ status: 'completed', refunded: 0, late: false }, 1])
    })
    await w.check('saving a price or plan keeps a fee and does not fail on a fee-only plan', async () => {
      const c = await w.course(x.teacher, { places: 2 }), day = await w.nextDate(3, 5), next = await w.nextDate(3, 12)
      await w.rpc(x.teacher, 'set_course_policy', { p_class_id: c.id, p_cutoff_hours: 8760, p_on_time: 'none', p_on_time_amount: null, p_late: 'fee', p_late_amount: 15, p_no_show: 'none', p_no_show_amount: null })
      const e = await w.enroll(c.id, x.ben, { 3: '09:00' }), stages = JSON.stringify([{ name: 'All', kind: 'percent', value: 100, dueRule: 'selected_session', daysBefore: 0 }])
      await w.rpc(x.teacher, 'save_billing_plan', { eid: e, session_day: next, stages, expected_revision: 0 })
      for (const d of [day, next]) await w.rpc(x.parent, 'cancel_session_booking', { p_class_id: c.id, p_child_id: x.ben, p_date: d, p_start: '09:00' })
      await w.rpc(x.teacher, 'save_student_price', { eid: e, price: 30, curr: 'USD', reason: '', expected_revision: 0 })
      const [bill] = await w.rpc(x.parent, 'get_billing_workspace', { eid: e })
      eq(bill.plans.map(p => p.obligations.map(o => [o.name, o.amount])), [[['Late cancellation fee', 15]], [['All', 30], ['Late cancellation fee', 15]]])
    })
    await w.check('billing opens for a student who left with only a credit', async () => {
      const c = await w.course(x.teacher, { places: 2 }), day = await w.nextDate(4, 5)
      await w.rpc(x.teacher, 'set_course_policy', { p_class_id: c.id, p_cutoff_hours: 0, p_on_time: 'credit', p_on_time_amount: 20, p_late: 'none', p_late_amount: null, p_no_show: 'none', p_no_show_amount: null })
      const e = await w.enroll(c.id, x.ben, { 4: '09:00' })
      await w.rpc(x.parent, 'cancel_session_booking', { p_class_id: c.id, p_child_id: x.ben, p_date: day, p_start: '09:00' })
      await w.rpc(x.parent, 'parent_cancel_course_booking', { p_class_id: c.id, p_child_id: x.ben })
      eq((await w.rpc(x.teacher, 'get_billing_workspace', { eid: e })).map(r => r.enrollmentStatus), ['inactive'])
      eq(await w.rpc(x.other, 'get_billing_workspace', { eid: e }), [])
    })
    await w.check('migration 65 can be applied again', async () => {
      await w.db.query(readFileSync('supabase/migrations/20261230000400_65_payment_refunds.sql', 'utf8'))
      const b = await x.booked('stripe'), bill = await x.cancel(b)
      eq((await x.send(bill.id)).state, 'refunded')
    })
  }),
])
