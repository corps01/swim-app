// Synthetic checks for migration 69 and the delivery worker. See pg-lab.mjs for setup.
// The worker's own TypeScript runs here against the disposable database. fetch is a stub: no provider is contacted.
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { suite } from './pg-lab.mjs'
import { family } from './dated-sessions.mjs'
const ts = createRequire(join(process.cwd(), 'package.json'))('typescript')
const eq = assert.deepEqual, key = () => crypto.randomUUID()
const plus = (date, n) => new Date(Date.parse(date + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10)

const keys = { RESEND_API_KEY: 'k', NOTIFICATION_FROM: 'Deep Goal <a@example.invalid>', TWILIO_ACCOUNT_SID: 'sid', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: '+15005550006', ONESIGNAL_APP_ID: 'app', ONESIGNAL_REST_KEY: 'r', PUBLIC_APP_URL: 'https://app.example.invalid' }
/** Loads Edge Function files with a pretend Deno, fetch and database. */
function edge({ env = keys, answer, db } = {}) {
  const calls = [], cache = new Map()
  let served
  const fetch = async (url, init) => {
    const call = { url: String(url), body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body && Object.fromEntries(init.body), method: init.method }
    calls.push(call)
    const [status, body] = (await answer?.(call)) ?? [200, { id: 'm' + calls.length, sid: 'm' + calls.length }]
    return new Response(JSON.stringify(body), { status })
  }
  const load = file => {
    if (cache.has(file)) return cache.get(file)
    const exports = {}
    cache.set(file, exports)
    const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    vm.runInNewContext(`(function(exports,require){${code}\n})`, { fetch, URL, URLSearchParams, Response, AbortSignal, btoa, console: { warn() {}, error() {} }, Date,
      Deno: { env: { get: n => env[n] }, serve: f => { served = f } } })(exports, name => name.startsWith('.') ? load(join(dirname(file), name)) : { createClient: () => db })
    return exports
  }
  const serve = async (file, headers) => { load(file); return served(new Request('http://localhost', { method: 'POST', headers })) }
  return { calls, load, serve }
}
const functions = 'supabase/functions/'
/** The part of a service-role client that the worker uses, on its own connection. */
const service = async w => {
  const c = await w.connect()
  await w.login(c, null, 'service_role')
  return { rpc: async (name, args = {}) => {
    try {
      const names = Object.keys(args), set = (await c.query("select proretset v from pg_proc where proname=$1 and pronamespace='public'::regnamespace", [name])).rows[0].v
      const { rows } = await c.query(`select ${set ? '*' : 'to_json(f) as v'} from public.${name}(${names.map((n, i) => `${n}=>$${i + 1}`).join(',')}) f`, Object.values(args))
      return { data: set ? rows : rows[0].v, error: null }
    } catch (error) { return { data: null, error } }
  } }
}
const setup = async w => {
  const f = await family(w), db = await service(w)
  const run = async (options = {}, budget) => { const e = edge(options); const counts = await e.load(functions + '_shared/deliver.ts').drainNotifications(db, budget); return { counts, calls: e.calls } }
  /** Turns channels on and gives each one a confirmed contact. No quiet hours unless asked. */
  const reach = async (user, on = ['push', 'email', 'sms'], phone = '+13055550100') => {
    await w.db.query('update auth.users set phone=$2,phone_confirmed_at=now() where id=$1', [user, phone.slice(1)])
    for (const ch of ['push', 'email', 'sms']) await w.rpc(user, 'set_message_channel', { p_channel: ch, p_on: on.includes(ch) })
    await w.rpc(user, 'register_notification_device', { p_platform: 'android', p_provider: 'onesignal', p_token: 'device-' + user })
    await w.rpc(user, 'set_quiet_hours', { p_start: '00:00', p_end: '00:00', p_timezone: 'America/New_York' })
  }
  const seen = async (where = 'true', args = []) => (await w.rows(`select n.type,n.user_id,d.channel,d.status,d.reason,d.attempts,d.available_at,d.id,n.id nid,n.title,n.body,n.in_app_visible,n.metadata from notifications n
    left join notification_deliveries d on d.notification_id=n.id where ${where} order by n.created_at,n.dedupe,d.channel`, args))
  const states = async (type, user = f.parent) => Object.fromEntries((await seen('n.type=$1 and n.user_id=$2', [type, user])).map(r => [r.channel, r.status]))
  const clear = () => w.db.query('delete from notifications')
  const notice = (type, user = f.parent, meta = {}, role = 'parent') => w.one(`insert into notifications(user_id,role,type,title,body,metadata,dedupe) values($1,$2,$3,'T','B',$4,$5) returning id`, [user, role, type, meta, key()])
  const remind = at => w.one('select private.queue_reminders($1) n', [at]).then(r => r.n)
  return { ...f, svc: db, run, reach, seen, states, clear, notice, remind }
}

await Promise.all([
  suite('Kinds, text and preferences', async w => {
    const f = await setup(w)
    const place = (await w.one(`insert into instructor_locations(instructor_id,name,address,parking,what_to_bring,is_public) values($1,'North <Studio>','1 Main St','Lot B','Towel',true) returning id`, [f.teacher])).id
    await w.rpc(f.teacher, 'save_location_access', { p_location_id: place, p_gate_code: 'GATE-7731', p_entry_instructions: 'Blue door, press 9', p_release_hours: 48 })
    const c = await w.course(f.teacher, { places: 3, facility: place }), d = await w.nextDate(2, 3)
    await w.check('the registry and the database agree on every kind, and every producer has one', async () => {
      const { events, resolveEvent, spanish } = edge().load(functions + '_shared/notificationEvents.ts')
      const rows = await w.rows('select * from private.message_kinds')
      eq(rows.map(r => [r.kind, [...r.roles].sort(), r.channels, r.required]).sort((a, b) => a[0] < b[0] ? -1 : 1),
        JSON.parse(JSON.stringify(Object.entries(events).map(([k, e]) => [k, Object.keys(e.routes).sort(), e.channels, e.required]).sort((a, b) => a[0] < b[0] ? -1 : 1))))
      assert.ok(Object.keys(spanish).every(k => events[k]))
      const text = (await w.rows("select pg_get_functiondef(p.oid) d from pg_proc p where pronamespace in ('public'::regnamespace,'private'::regnamespace) and prokind='f'")).map(r => r.d).join('\n')
      const used = [/inbox_notice\([^,]+,'(?:parent|instructor)','([a-z_]+)'/g, /schedule_notice\([\w.]+,[\w.]+,'([a-z_]+)'/g, /kind:=(?:case .*? then )?'([a-z_]+)'/g].flatMap(p => [...text.matchAll(p)].map(m => m[1]))
      const listed = (await w.rows("select pg_get_constraintdef(oid) d from pg_constraint where conrelid in ('course_booking_outbox'::regclass,'schedule_change_notifications'::regclass) and pg_get_constraintdef(oid) like '%event_type%'")).flatMap(r => [...r.d.matchAll(/'([a-z_]+)'/g)].map(m => m[1]))
      assert.ok(used.length > 8 && listed.length > 8)
      for (const kind of new Set([...used, ...listed, 'session_moved', 'session_booked'])) assert.ok(resolveEvent(kind, 'parent') || resolveEvent(kind, 'instructor'), kind)
    })
    await w.check('a booking notice carries the student, time, place and what to bring, and links to the Session', async () => {
      await f.reach(f.parent)
      await f.review((await f.submit(f.parent, 'one_time', [{ child: f.ana, class: c.id, date: d, start: '09:00' }])).id)
      const { calls } = await f.run()
      const mail = calls.find(x => x.url.includes('resend')).body
      assert.match(mail.text, /Ana: Course on .* at 9:00 AM\.\nWhere: North <Studio>\nParking: Lot B\nBring: Towel/)
      assert.match(mail.html, /North &lt;Studio&gt;<br>/); assert.ok(!mail.html.includes('<Studio>'))
      const push = calls.find(x => x.url.includes('onesignal')).body
      eq(push.data.deep_link, `/bookings/session?courseId=${c.id}&session=${d}&start=09%3A00&childId=${f.ana}`)
      eq(await f.states('session_booked'), { email: 'sent', in_app: 'sent', push: 'sent' })
      eq([...new Set((await f.seen('n.user_id=$1', [f.parent])).map(r => r.type))], ['session_booked'])
    })
    await w.check('entry details never leave the app, whatever the kind or channel', async () => {
      await w.rpc(f.teacher, 'move_session', { p_class_id: c.id, p_date: d, p_start: '09:00', p_new_date: plus(d, 1), p_new_start: '10:00', p_location_id: place, p_preview: false })
      const start = (await w.one("select starts_at s from private.find_session($1,$2,'09:00')", [c.id, d])).s
      await f.remind(new Date(+start - 864e5))
      const { calls } = await f.run(), out = JSON.stringify([calls, await w.rows('select * from notifications')])
      assert.ok(!/7731|Blue door|press 9/.test(out))
      assert.match(out, /Entry details (are ready|appear) on the Session page/)
      eq(calls.filter(x => x.url.includes('twilio')).length, 2)
    })
    await w.check('templates: unknown placeholders and gate codes are refused, custom text and channel choices are used', async () => {
      const save = (x = {}) => w.rpc(f.teacher, 'save_message_template', { p_kind: 'booking_session_cancelled', p_channel: 'email', p_enabled: true, p_title: null, p_body: null, ...x })
      await assert.rejects(save({ p_body: 'Hi {gate_code}' }), /Unknown placeholder \{gate_code\}/)
      await assert.rejects(save({ p_body: 'Hi {student' }), /Close each placeholder/)
      await assert.rejects(save({ p_body: 'Code gate-7731' }), /Remove the gate code/)
      await assert.rejects(save({ p_kind: 'receipt' }), /cannot be changed/)
      await assert.rejects(save({ p_channel: 'in_app', p_enabled: false }), /inbox/)
      await assert.rejects(w.rpc(f.parent, 'get_message_templates'), /instructor account/)
      await save({ p_title: '{student}\n is off', p_body: 'Sorry about {date}.\nAsk {instructor}.\nMore: {more}' })
      await save({ p_channel: 'sms', p_enabled: false })
      const preview = await w.rpc(f.teacher, 'preview_message_template', { p_kind: 'session_reminder', p_title: null, p_body: 'Hi {student}\nPark: {parking}\nX {more}' })
      eq(preview.body, 'Hi Sam\nPark: Lot B')
      await f.clear()
      await w.rpc(f.teacher, 'cancel_session_booking', { p_class_id: c.id, p_child_id: f.ana, p_date: d, p_start: '09:00' })
      const { calls } = await f.run(), mail = calls.find(x => x.url.includes('resend')).body
      eq(mail.subject, 'Ana is off'); assert.match(mail.text, /Sorry about .*\nAsk Coach\.\n\n/)
      eq(await f.states('booking_session_cancelled'), { email: 'sent', in_app: 'sent', push: 'sent' })
    })
    await w.check('a kind can be turned off per channel; service notices stay in the inbox', async () => {
      await f.clear()
      const kinds = (k, ch, on) => w.rpc(f.parent, 'set_message_kinds', { p_kinds: k, p_channel: ch, p_on: on })
      await assert.rejects(kinds(['session_moved'], 'in_app', false), /always stay/)
      await assert.rejects(kinds(['schedule_requested'], 'push', false), /not available/)
      await kinds(['progress'], 'in_app', false); await kinds(['receipt'], 'email', false)
      await w.rpc(f.parent, 'set_message_channel', { p_channel: 'in_app', p_on: false })
      await f.notice('progress'); await f.notice('receipt'); await f.notice('buds_due')
      eq(await f.states('progress'), { in_app: 'disabled_by_user', push: 'queued' })
      eq(await f.states('receipt'), { email: 'disabled_by_user', in_app: 'sent', push: 'queued' })
      eq((await f.states('buds_due')).in_app, 'sent')
      eq((await w.as(f.parent, q => q('select type from notifications order by 1'))).map(r => r.type), ['buds_due', 'receipt'])
      // Turned off after it was queued.
      await kinds(['progress'], 'push', false); await f.run()
      eq((await f.states('progress')).push, 'disabled_by_user')
    })
    await w.check('email and texts need a confirmed contact and consent the client cannot invent', async () => {
      const u = await w.person('parent', 'New')
      await w.db.query('update auth.users set email_confirmed_at=null where id=$1', [u])
      const on = ch => w.rpc(u, 'set_message_channel', { p_channel: ch, p_on: true })
      await assert.rejects(on('email'), /Confirm your email/); await assert.rejects(on('sms'), /Confirm your phone/)
      await w.as(u, q => q("update notification_preferences set email_enabled=true,sms_enabled=true,sms_phone='+13055550199',email_consent_at='2020-01-01',sms_consent_at='2020-01-01'"))
      assert.ok((await w.one('select email_consent_at c from notification_preferences where user_id=$1', [u])).c > new Date('2026-01-01'))
      await w.rpc(u, 'set_quiet_hours', { p_start: '00:00', p_end: '00:00', p_timezone: 'UTC' })
      await f.notice('session_moved', u); const { calls } = await f.run()
      eq([calls.length, await f.states('session_moved', u)], [0, { email: 'skipped_no_contact', in_app: 'sent', push: 'skipped_no_token', sms: 'skipped_no_contact' }])
      await assert.rejects(w.rpc(u, 'set_quiet_hours', { p_start: '21:00', p_end: '08:00', p_timezone: 'Nowhere' }), /time zone/)
      await w.as(u, q => q("select * from notification_kind_preferences")).then(() => assert.fail('readable'), e => assert.match(e.message, /permission denied/))
    })
    await w.check('a phone belongs to whoever is signed in, and signing out clears it', async () => {
      const token = 'shared-phone-token-1'
      const reg = u => w.rpc(u, 'register_notification_device', { p_platform: 'ios', p_provider: 'onesignal', p_token: token })
      await reg(f.parent); await w.db.query('update profiles set onesignal_player_id=$1 where id=$2', [token, f.parent]); await reg(f.other)
      eq((await w.one('select user_id u from notification_devices where token=$1', [token])).u, f.other)
      eq((await w.one('select onesignal_player_id p from profiles where id=$1', [f.parent])).p, null)
      await w.rpc(f.parent, 'unregister_notification_device', { p_provider: 'onesignal', p_token: token })
      eq((await w.rows('select 1 from notification_devices where token=$1', [token])).length, 1)
      await w.rpc(f.other, 'unregister_notification_device', { p_provider: 'onesignal', p_token: token })
      eq((await w.rows('select 1 from notification_devices where token=$1', [token])).length, 0)
    })
  }),

  suite('Reminders', async w => {
    const f = await setup(w), c = await w.course(f.teacher, { places: 3, until: plus(new Date().toISOString().slice(0, 10), 420) })
    await w.db.query("update child_instructor_relationships set created_at=now()-interval '30 days'")
    await f.reach(f.parent, ['push', 'email'])
    const enroll = async (child, weekly) => { await w.enroll(c.id, child, weekly); await w.db.query("update child_instructor_relationships set created_at=now()-interval '30 days'") }
    const d = await w.nextDate(3, 9)
    await enroll(f.ana, { 3: '09:00' })
    const startOf = async (date, start = '09:00') => (await w.one('select starts_at s from private.find_session($1,$2,$3)', [c.id, date, start])).s
    await w.check('each reminder is written once at 7 days and at 24 hours', async () => {
      const at = +await startOf(d), day = 864e5
      await f.remind(new Date(at - 7 * day - 36e5)); eq((await f.seen('n.type=$1 and metadata#>>$2=$3', ['session_reminder', '{session,date}', d])).length, 0)
      await f.remind(new Date(at - 7 * day + 6e4)); await f.remind(new Date(at - 7 * day + 36e5))
      await f.remind(new Date(at - day + 6e4)); await f.remind(new Date(at - day + 12e4))
      const rows = (await f.seen("n.type='session_reminder' and metadata#>>'{session,date}'=$1 and d.channel='push'", [d]))
      eq(rows.map(r => [r.metadata.hours, r.status]), [[168, 'queued'], [24, 'queued']])
      assert.match(rows[0].title, /^Course: .* at 9:00 AM$/)
    })
    await w.check('two schedulers at the same moment write one reminder', async () => {
      await f.clear()
      const at = new Date(+await startOf(d) - 864e5 + 6e4), go = q => q.query('select private.queue_reminders($1)', [at])
      const r = await w.race(go, go)
      eq([r.blocked, (await f.seen("n.type='session_reminder' and d.channel='push' and metadata#>>'{session,date}'=$1", [d])).length], [true, 1])
    })
    await w.check('moving the Session cancels the waiting reminder and the new time gets its own', async () => {
      const before = (await f.seen("n.type='session_reminder' and metadata#>>'{session,date}'=$1", [d]))[0].nid
      await w.rpc(f.teacher, 'move_session', { p_class_id: c.id, p_date: d, p_start: '09:00', p_new_date: plus(d, 1), p_new_start: '10:00', p_preview: false })
      const old = await f.seen("n.id=$1 and d.channel<>'sms'", [before])
      eq(old.map(r => [r.channel, r.status, r.in_app_visible]), [['email', 'cancelled', false], ['in_app', 'cancelled', false], ['push', 'cancelled', false]])
      assert.match(old[0].reason, /moved/)
      await f.remind(new Date(+await startOf(d) - 864e5 + 6e4))
      const fresh = await f.seen("n.type='session_reminder' and n.in_app_visible and d.channel='push' and metadata#>>'{session,date}'=$1", [d])
      eq(fresh.map(r => [r.metadata.date, r.metadata.start, r.status]), [[plus(d, 1), '10:00', 'queued']])
      // And back again: the first time may be reminded about, since nothing was sent for it.
      await w.rpc(f.teacher, 'move_session', { p_class_id: c.id, p_date: d, p_start: '09:00', p_new_date: d, p_new_start: '09:00', p_preview: false })
      await f.remind(new Date(+await startOf(d) - 864e5 + 6e4))
      eq((await f.seen("n.type='session_reminder' and n.in_app_visible and d.channel='push' and metadata#>>'{session,date}'=$1", [d])).map(r => r.metadata.start), ['09:00'])
    })
    await w.check('a change made behind the queue is caught in the last check before sending', async () => {
      await w.db.query("update notification_deliveries set status='queued',available_at=now() where channel in ('push','email')")
      // Straight into the table, so nothing but the final check can notice.
      await w.db.query("insert into session_moves(class_id,base_date,base_start,new_date,new_start,moved_by) values($1,$2,'09:00',$2,'10:30',$3) on conflict(class_id,base_date,base_start) do update set new_start='10:30'", [c.id, d, f.teacher])
      const { calls } = await f.run()
      eq(calls.filter(x => JSON.stringify(x.body).includes(`session=${d}`)).map(x => x.body), [])
      eq((await f.seen("n.type='session_reminder' and n.in_app_visible and metadata#>>'{session,date}'=$1 and d.channel in ('email','push')", [d])).map(r => [r.status, r.reason]), [['cancelled', 'The Session moved'], ['cancelled', 'The Session moved']])
    })
    await w.check('a cancelled Session gets no reminder and drops the waiting one', async () => {
      await f.clear(); await w.db.query('delete from session_moves')
      const at = new Date(+await startOf(d) - 864e5 + 6e4)
      await f.remind(at)
      await w.rpc(f.parent, 'cancel_session_booking', { p_class_id: c.id, p_child_id: f.ana, p_date: d, p_start: '09:00' })
      eq((await f.seen("n.type='session_reminder' and metadata#>>'{session,date}'=$1", [d])).filter(r => r.channel !== 'sms').map(r => r.status), ['cancelled', 'cancelled', 'cancelled'])
      await f.remind(at)
      eq((await f.seen("n.type='session_reminder' and n.in_app_visible and metadata#>>'{session,date}'=$1", [d])).length, 0)
      const e = plus(d, 7); await f.clear(); await f.remind(new Date(+await startOf(e) - 864e5 + 6e4))
      await w.db.query("insert into class_schedule_exceptions(class_id,exception_date,is_cancelled) values($1,$2,true)", [c.id, e])
      eq((await f.seen("n.type='session_reminder' and metadata#>>'{session,date}'=$1 and d.channel<>'sms'", [e])).map(r => r.status), ['cancelled', 'cancelled', 'cancelled'])
    })
    await w.check('across a clock change: 7 days keeps the local time and 24 hours counts real hours', async () => {
      const change = (await w.one(`select to_char(d,'YYYY-MM-DD') v from generate_series(current_date+10,current_date+400,interval '1 day') d
        where (d::date+time '12:00') at time zone 'America/New_York'-((d::date-1)+time '12:00') at time zone 'America/New_York'<>interval '24 hours' order by 1 limit 1`)).v
      const dow = new Date(change + 'T12:00Z').getUTCDay() || 7
      await enroll(f.ben, { [dow]: '09:00' }); await f.clear()
      const local = async (date, clock) => +(await w.one("select ($1::date+$2::time) at time zone 'America/New_York' v", [date, clock])).v
      const mine = async hours => (await f.seen("n.type='session_reminder' and d.channel='push' and metadata->>'child_id'=$1 and metadata->>'hours'=$2", [f.ben, String(hours)])).filter(r => r.metadata.date === change).length
      const week = await local(plus(change, -7), '09:00'), start = await local(change, '09:00')
      assert.notEqual((start - week) / 36e5, 168)
      await f.remind(new Date(week - 6e4)); eq(await mine(168), 0); await f.remind(new Date(week)); eq(await mine(168), 1)
      await f.remind(new Date(start - 864e5 - 6e4)); eq(await mine(24), 0); await f.remind(new Date(start - 864e5)); eq(await mine(24), 1)
      const quiet = async (from, clockNow) => +(await w.one("select private.quiet_until('21:00','08:00','America/New_York',$1) v", [new Date(await local(from, clockNow))])).v
      eq([await quiet(plus(change, -1), '22:00'), await quiet(change, '07:59')], [await local(change, '08:00'), await local(change, '08:00')])
      eq((await w.one("select private.quiet_until('21:00','08:00','America/New_York',$1) v", [new Date(await local(change, '08:00'))])).v, null)
      eq((await w.one("select private.quiet_until('09:00','09:00','America/New_York',now()) v")).v, null)
    })
    await w.check('reminders follow the instructor setting, the family setting and a fresh booking', async () => {
      await f.clear(); const e = await w.nextDate(3, 23), at = +await startOf(e)
      await w.rpc(f.teacher, 'set_session_reminders', { p_7d: false, p_24h: true })
      await f.remind(new Date(at - 7 * 864e5 + 6e4)); eq((await f.seen("n.type='session_reminder' and metadata->>'date'=$1", [e])).length, 0)
      await w.db.query('update notification_preferences set notify_before_hours=24 where user_id=$1', [f.parent])
      await f.remind(new Date(at - 864e5 + 6e4))
      // A 24-hour alarm on one phone never silences push for the account.
      await f.run(); assert.doesNotMatch(String((await f.seen("n.type='session_reminder' and metadata->>'date'=$1 and d.channel='push'", [e]))[0].reason), /alarm|own/)
      await f.clear(); await w.db.query("update child_instructor_relationships set created_at=$1", [new Date(at - 864e5 + 3e4)])
      await f.remind(new Date(at - 864e5 + 6e4)); eq((await f.seen("n.type='session_reminder' and metadata->>'date'=$1", [e])).length, 0)
    })
    await w.check('an open check-in reaches the inbox once even with push off, and stops once it is done', async () => {
      await f.reach(f.other, ['email'], '+13055550122')
      // A course in a zone where "in about 90 minutes" is safely inside the day.
      const zone = (await w.one("select name from pg_timezone_names where name in ('Asia/Tokyo','America/New_York','Europe/Paris','Australia/Sydney') and (now() at time zone name)::time between '08:00' and '19:00' limit 1")).name
      const t = await w.one("select to_char(x,'YYYY-MM-DD') d,to_char(x,'HH24:MI') t,to_char(x+interval '1 hour','HH24:MI') e,extract(isodow from x)::int w from (select date_trunc('minute',(now() at time zone $1)+interval '90 minutes') x) s", [zone])
      const k = await w.course(f.teacher, { timezone: zone, days: [t.w], start: t.t, end: t.e, places: 2 })
      await w.enroll(k.id, f.cal, { [t.w]: t.t })
      const q = (await w.one("insert into question_bank(category,prompt) values('isr_buds','Q') returning id").catch(() => w.one("select id from question_bank where category='isr_buds' limit 1"))).id
      const tpl = (await w.one("insert into form_templates(instructor_id,title,is_active) values($1,'Check',true) returning id", [f.teacher])).id
      await w.db.query('insert into form_template_questions(template_id,question_id,sort_order) values($1,$2,1)', [tpl, q])
      await w.db.query('insert into class_forms(class_id,template_id) values($1,$2)', [k.id, tpl])
      await f.clear(); await w.db.query('select queue_reminders()'); await w.db.query('select queue_reminders()')
      eq(await f.states('buds_due', f.other), { email: 'queued', in_app: 'sent', push: 'disabled_by_user', sms: 'disabled_by_user' })
      eq((await w.rpc(f.teacher, 'get_instructor_reminder_status', { p_date: t.d })).sent_count, 1)
      await w.db.query("insert into form_submissions(template_id,child_id,class_id,session_date,signed_at,answers_json,signed_by) values($1,$2,$3,$4,now(),'{}',$5)", [tpl, f.cal, k.id, t.d, f.other])
      await f.run(); eq((await f.states('buds_due', f.other)).email, 'cancelled')
    })
  }),

  suite('Delivery worker', async w => {
    const f = await setup(w)
    await f.reach(f.parent)
    await w.check('missing provider settings are recorded and nothing is sent', async () => {
      await f.notice('session_moved'); const { calls } = await f.run({ env: {} })
      eq([calls.length, await f.states('session_moved')], [0, { email: 'skipped_unconfigured', in_app: 'sent', push: 'skipped_unconfigured', sms: 'skipped_unconfigured' }])
      eq((await f.seen("d.channel='email'"))[0].reason, 'Email is not set up')
    })
    await w.check('a busy provider is tried again with growing waits and the same key, then stops', async () => {
      await f.clear(); await f.notice('receipt')
      const sent = [], waits = []
      for (let i = 0; i < 6; i++) {
        const { calls } = await f.run({ answer: c => c.url.includes('resend') ? [503, {}] : undefined })
        sent.push(calls.filter(c => c.url.includes('resend')).length)
        const row = (await f.seen("d.channel='email'"))[0]; waits.push(Math.round((row.available_at - Date.now()) / 6e4))
        await w.db.query("update notification_deliveries set available_at=now() where status='queued'")
      }
      eq(sent, [1, 1, 1, 1, 1, 0]); eq(waits.slice(0, 4), [1, 5, 25, 120])
      const row = (await f.seen("d.channel='email'"))[0]; eq([row.status, row.attempts], ['failed', 5])
    })
    await w.check('a refusal is final, an unanswered text is never repeated, and STOP turns texts off', async () => {
      await f.clear(); await f.notice('session_moved')
      await f.run({ answer: c => { if (c.url.includes('resend')) return [422, {}]; if (c.url.includes('twilio')) throw new Error('timeout'); throw new Error('timeout') } })
      eq(await f.states('session_moved'), { email: 'failed', in_app: 'sent', push: 'queued', sms: 'failed' })
      await f.clear(); await f.notice('session_moved')
      await f.run({ answer: c => c.url.includes('twilio') ? [400, { code: 21610 }] : undefined })
      eq((await w.one('select sms_enabled e,sms_consent_at c from notification_preferences where user_id=$1', [f.parent])), { e: false, c: null })
      await f.reach(f.parent)
    })
    await w.check('quiet hours hold every outside channel until they end, without using an attempt', async () => {
      await f.clear()
      await w.db.query("update notification_preferences set quiet_timezone='UTC',quiet_start=((now() at time zone 'UTC')-interval '1 hour')::time,quiet_end=((now() at time zone 'UTC')+interval '2 hours')::time where user_id=$1", [f.parent])
      await f.notice('session_moved'); const { calls } = await f.run()
      const rows = (await f.seen()).filter(r => r.channel !== 'in_app')
      eq([calls.length, rows.map(r => [r.status, r.attempts, Math.round((r.available_at - Date.now()) / 36e5)])], [0, [['queued', 0, 2], ['queued', 0, 2], ['queued', 0, 2]]])
      await w.db.query("update notification_preferences set quiet_start='00:00',quiet_end='00:00'"); await w.db.query('update notification_deliveries set available_at=now()')
      eq((await f.run()).calls.length, 3)
    })
    await w.check('a course cancelled overnight reaches the family before an early Session', async () => {
      await f.reach(f.parent)
      const t = await w.one("select to_char(x,'YYYY-MM-DD') d,to_char(x,'HH24:MI') s,to_char(x+interval '30 minutes','HH24:MI') e,extract(isodow from x)::int w,to_char(x-interval '3 hours','HH24:MI') q1,to_char(x+interval '3 hours','HH24:MI') q2 from (select date_trunc('hour',now() at time zone 'Asia/Tokyo'+interval '2 hours') x) y")
      if (t.e < t.s) return
      const n = await w.course(f.teacher, { days: [t.w], start: t.s, end: t.e, timezone: 'Asia/Tokyo' }); await w.enroll(n.id, f.ana, { [t.w]: t.s })
      await w.rpc(f.parent, 'set_quiet_hours', { p_start: t.q1, p_end: t.q2, p_timezone: 'Asia/Tokyo' }); await f.clear()
      await w.db.query("update classes set status='cancelled' where id=$1", [n.id]); await f.run()
      const out = await f.states('course_cancelled'); eq([out.push, out.email, out.sms], ['sent', 'sent', 'skipped_policy'])
      await w.rpc(f.parent, 'set_quiet_hours', { p_start: '00:00', p_end: '00:00', p_timezone: 'America/New_York' }); await f.clear()
    })
    await w.check('six workers at once send each message once', async () => {
      await f.clear(); for (let i = 0; i < 40; i++) await f.notice('session_moved')
      const calls = [], workers = await Promise.all(Array.from({ length: 6 }, () => service(w)))
      await Promise.all(workers.map(async db => { const e = edge({ answer: async () => { await new Promise(r => setTimeout(r, 5)) } }); await e.load(functions + '_shared/deliver.ts').drainNotifications(db); calls.push(e.calls.length) }))
      eq([calls.reduce((a, b) => a + b), (await f.seen("d.status='sent' and d.channel<>'in_app'")).length], [120, 120])
      assert.ok(calls.filter(Boolean).length > 1, 'only one worker did the work')
    })
    await w.check('a worker that lost its claim cannot send or overwrite the result', async () => {
      await f.clear(); await f.notice('receipt')
      const stale = (await f.svc.rpc('claim_notification_deliveries')).data
      await w.db.query("update notification_deliveries set updated_at=now()-interval '11 minutes' where status='sending'")
      await f.run()
      const late = stale.find(j => j.channel === 'email')
      eq((await f.svc.rpc('prepare_notification_delivery', { p_id: late.id, p_claim: late.claim_id, p_title: 'x', p_body: 'x' })).data.status, 'lost')
      eq((await f.svc.rpc('finish_notification_delivery', { p_id: late.id, p_claim: late.claim_id, p_result: 'failed' })).data, 'lost')
      eq((await f.states('receipt')).email, 'sent')
      await f.clear(); await f.notice('session_moved'); await f.svc.rpc('claim_notification_deliveries')
      await w.db.query("update notification_deliveries set updated_at=now()-interval '11 minutes' where status='sending'"); await f.run()
      eq((await f.states('session_moved')).sms, 'failed')
    })
    await w.check('an old backlog is closed instead of sent', async () => {
      await f.clear(); for (let i = 0; i < 5; i++) await f.notice('receipt')
      await w.db.query("update notifications set created_at=now()-interval '3 days'"); await f.notice('receipt')
      const { calls, counts } = await f.run(); eq([calls.length, counts.sent], [2, 2])
      eq((await f.seen("d.status='skipped_expired'")).length, 10)
    })
    await w.check('delivered appears only after the provider says so', async () => {
      await f.clear(); await f.notice('session_moved'); await f.run()
      eq(await f.states('session_moved'), { email: 'sent', in_app: 'sent', push: 'sent', sms: 'sent' })
      await w.db.query('update notification_deliveries set check_at=now() where check_at is not null')
      await f.run({ answer: c => c.url.includes('resend') ? [200, { last_event: 'delivered' }] : c.url.includes('twilio') ? [200, { status: 'undelivered' }] : [200, { successful: 1, received: 0 }] })
      eq(await f.states('session_moved'), { email: 'delivered', in_app: 'sent', push: 'sent', sms: 'failed' })
    })
    await w.check('both functions refuse strangers and share the one queue', async () => {
      await f.clear(); await f.notice('receipt')
      const env = { ...keys, SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: 'svc', NOTIFICATION_WORKER_SECRET: 's' }, make = () => edge({ env, db: f.svc })
      eq((await make().serve(functions + 'notification-worker/index.ts', {})).status, 403)
      eq((await make().serve(functions + 'send-form-reminders/index.ts', { Authorization: 'Bearer no' })).status, 401)
      const a = make(), first = await (await a.serve(functions + 'send-form-reminders/index.ts', { Authorization: 'Bearer svc' })).json()
      const b = make(), second = await (await b.serve(functions + 'notification-worker/index.ts', { 'x-worker-secret': 's' })).json()
      eq([first.ok, first.deliveries.sent, a.calls.length, b.calls.length, second], [true, 2, 2, 0, { confirmed: 0 }])
      for (const fn of ['claim_notification_deliveries', 'queue_reminders', 'claim_delivery_checks']) for (const u of [f.parent, f.teacher, null]) await assert.rejects(w.rpc(u, fn), /permission denied/)
    })
    await w.check('the older push queues stay empty and the family is told once', async () => {
      await f.clear(); const c = await w.course(f.teacher, { waitlist: true }); await w.enroll(c.id, f.ana, { 2: '09:00' }); await f.clear()
      await w.db.query("update classes set name='Renamed' where id=$1", [c.id])
      await w.db.query("insert into class_schedule_exceptions(class_id,exception_date,is_cancelled) values($1,$2,true)", [c.id, await w.nextDate(2, 3)])
      eq((await f.svc.rpc('claim_course_booking_notifications')).data, [])
      eq((await w.one('select count(*)::int n from schedule_change_notifications where push_processed_at is null')).n, 0)
      const { calls } = await f.run(), pushes = calls.filter(x => x.url.includes('onesignal')).map(x => x.body.headings.en)
      eq(pushes.sort(), ['Course updated', 'Session cancelled'])
      await w.db.query("update profiles set preferred_locale='es' where id=$1", [f.parent]); await w.db.query("update classes set name='Natación' where id=$1", [c.id])
      eq((await f.run()).calls.find(x => x.url.includes('onesignal')).body.contents.en, 'Natación · Consulta los datos del curso.')
    })
  }),

  suite('Announcements, history and public links', async w => {
    const f = await setup(w), rival = await w.person('instructor', 'Rival')
    const place = (await w.one(`insert into instructor_locations(instructor_id,name,address,is_public,booked_only) values($1,'Studio A','1 Main St',true,'{address}') returning id`, [f.teacher])).id
    await w.rpc(f.teacher, 'save_location_access', { p_location_id: place, p_gate_code: '4471', p_entry_instructions: null, p_release_hours: 24 })
    const a = await w.course(f.teacher, { places: 1, facility: place }), b = await w.course(f.teacher, { places: 2, name: 'Other' }), r = await w.course(rival)
    const d = await w.nextDate(2, 3), third = await w.person('parent', 'Family C'), dee = await w.student(third, 'Dee')
    await w.enroll(a.id, f.ana, { 2: '09:00' }); await w.enroll(b.id, f.ben, { 4: '09:00' }); await w.enroll(b.id, f.cal, { 4: '09:00' }); await w.enroll(r.id, dee, { 2: '09:00' })
    const save = (id, audience, x = {}, user = f.teacher) => w.rpc(user, 'save_announcement', { p_id: id, p_title: 'News', p_body: 'Closed <b>Friday</b>', p_audience: audience, p_channels: ['push', 'email'], ...x })
    const preview = id => w.rpc(f.teacher, 'preview_announcement', { p_id: id })
    const names = p => p.families.map(x => x.name)
    await w.check('each audience reaches only this instructor’s linked families, once each', async () => {
      const id = key(), look = async audience => { await save(id, audience); return names(await preview(id)) }
      eq(await look({ kind: 'families' }), ['Family A', 'Family B'])
      eq(await look({ kind: 'course', course_id: a.id }), ['Family A'])
      eq(await look({ kind: 'session', course_id: a.id, date: d, start: '09:00' }), ['Family A'])
      eq(await look({ kind: 'session', course_id: a.id, date: d, start: '09:30' }), [])
      eq(await look({ kind: 'location', location_id: place }), ['Family A'])
      await assert.rejects(save(id, { kind: 'course', course_id: r.id }), /one of your courses/)
      await assert.rejects(save(id, { kind: 'families' }, {}, rival), /already sent/)
      await assert.rejects(w.rpc(rival, 'preview_announcement', { p_id: id }), /not found/)
      await assert.rejects(save(id, { kind: 'families' }, {}, f.parent), /instructor account/)
      await assert.rejects(save(id, { kind: 'families' }, { p_body: 'Gate 4471' }), /gate code/)
      eq([(await w.rpc(f.teacher, 'get_announcements')).length, await w.rpc(rival, 'get_announcements')], [1, []])
    })
    await w.check('a test goes only to the instructor, once per key', async () => {
      await f.reach(f.teacher, ['email'], '+13055550111'); await f.clear()
      const [draft] = await w.rpc(f.teacher, 'get_announcements'), k = key()
      await w.rpc(f.teacher, 'test_announcement', { p_id: draft.id, p_key: k })
      const out = await w.rpc(f.teacher, 'test_announcement', { p_id: draft.id, p_key: k })
      eq(out.map(x => [x.channel, x.status]), [['email', 'pending'], ['in_app', 'sent'], ['push', 'skipped']])
      const { calls } = await f.run()
      eq(calls.map(x => [x.body.to[0], x.body.subject]), [[f.teacher + '@example.invalid', 'Test: News']])
      assert.ok(calls[0].body.html.includes('&lt;b&gt;Friday'))
      eq((await f.seen("n.role='parent'")).length, 0)
    })
    await w.check('sending needs the previewed text and families, and happens once', async () => {
      const id = key(); await save(id, { kind: 'families' }, { p_title: 'Hello' })
      const seen = await preview(id), send = (k, confirm, c) => w.rpc(f.teacher, 'send_announcement', { p_id: id, p_key: k, p_confirm: confirm }, c)
      await save(id, { kind: 'families' }, { p_title: 'Hello again' })
      await assert.rejects(send(key(), seen.confirm), /changed/)
      const { confirm, recipients } = await preview(id), k = key()
      const out = await w.race(q => send(k, confirm, q), q => send(k, confirm, q))
      eq([recipients, out.blocked, out.winner.recipients, out.other.value.id], [2, true, 2, id])
      eq((await w.one("select count(*)::int n from notifications where type='announcement'")).n, 2)
      await assert.rejects(save(id, { kind: 'families' }), /already sent/)
      const copy = key(); await save(copy, { kind: 'families' }, { p_title: 'Hello again' })
      await assert.rejects(w.rpc(f.teacher, 'send_announcement', { p_id: copy, p_key: key(), p_confirm: (await preview(copy)).confirm }), /already sent this message/)
      await w.rpc(f.teacher, 'delete_announcement', { p_id: id }); await w.rpc(f.teacher, 'delete_announcement', { p_id: copy })
      eq((await w.rpc(f.teacher, 'get_announcements')).filter(x => [id, copy].includes(x.id)).map(x => x.status), ['sent'])
    })
    await w.check('sends are limited to ten a day', async () => {
      const go = async i => { const id = key(); await save(id, { kind: 'families' }, { p_title: 'N' + i }); return w.rpc(f.teacher, 'send_announcement', { p_id: id, p_key: key(), p_confirm: (await preview(id)).confirm }) }
      for (let i = 0; i < 9; i++) await go(i)
      await assert.rejects(go(10), /10 announcements/)
      await w.db.query("delete from notifications where title like 'N_'")
    })
    await w.check('history shows this instructor’s messages only, with filters and pages', async () => {
      await f.notice('progress', f.parent, { class_id: a.id, child_id: f.ana }); await f.notice('progress', third, { class_id: r.id }); await f.notice('account_changed', f.parent)
      const h = (x = {}, u = f.teacher) => w.rpc(u, 'get_message_history', x)
      const all = await h(); assert.ok(all.rows.length > 1); assert.ok(all.rows.every(x => ['Family A', 'Family B'].includes(x.family.name) && x.kind !== 'account_changed'))
      eq((await h({}, rival)).rows.map(x => x.family.name).filter(n => n !== 'Family C'), [])
      eq((await h({ p_kind: 'progress' })).rows.map(x => [x.family.name, x.student]), [['Family A', 'Ana']])
      assert.ok((await h({ p_family: f.other })).rows.every(x => x.family.name === 'Family B'))
      eq((await h({ p_status: 'failed' })).rows, []); assert.ok((await h({ p_status: 'pending' })).rows.length)
      const seen = []; let next = {}
      do { const page = await h({ p_limit: 1, ...next }); seen.push(...page.rows.map(x => x.id)); next = page.next && { p_before: page.next.before, p_before_id: page.next.id } } while (next)
      eq(seen, all.rows.map(x => x.id))
      await assert.rejects(h({}, f.parent), /instructor account/)
      assert.ok(!JSON.stringify(all).includes('@example'))
      for (const t of ['announcements', 'message_templates', 'notification_deliveries']) await assert.rejects(w.as(f.teacher, q => q(`select * from ${t}`)), /permission denied/)
    })
    await w.check('a shared link shows a visitor only public facts', async () => {
      const get = (course = a.id, start = '09:30', user = null, date = d) => w.rpc(user, 'get_public_session', { p_class_id: course, p_date: date, p_start: start })
      const s = await get()
      eq([s.course, s.instructor, s.status, s.location.name, 'address' in s.location], ['Course', 'Coach', 'open', 'Studio A', false])
      eq(Object.keys(s).sort(), ['base_date', 'base_start', 'class_id', 'course', 'date', 'end', 'ends_at', 'instructor', 'instructor_id', 'location', 'place', 'start', 'starts_at', 'status', 'timezone'])
      eq((await get(a.id, '09:00')).status, 'full')
      await w.rpc(f.teacher, 'move_session', { p_class_id: a.id, p_date: d, p_start: '09:30', p_new_date: plus(d, 1), p_new_start: '12:00', p_note: 'Private reason', p_preview: false })
      const moved = await get(); eq([moved.date, moved.start, JSON.stringify(moved).includes('Private')], [plus(d, 1), '12:00', false])
      await w.db.query('update classes set is_public=false where id=$1', [b.id]); eq(await get(b.id, '09:00'), null)
      eq(await get(a.id, '09:10'), null)
      await w.db.query('update instructor_public_pages set published=false where instructor_id=$1', [f.teacher]); eq(await get(), null)
    })
    await w.check('the migration can run again without losing anything', async () => {
      const count = async () => (await w.one('select (select count(*) from notifications)::int n,(select count(*) from announcements)::int a,(select count(*) from private.message_kinds)::int k'))
      const before = await count(); const { migrationSql } = await import('./pg-lab.mjs')
      await w.db.query(migrationSql('supabase/migrations/20261230000800_69_messages.sql')); eq(await count(), before)
    })
  }),
])
