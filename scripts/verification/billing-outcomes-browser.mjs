// Browser checks for Session refunds, reviews and course policies. See app-lab.mjs and payment-refunds.mjs.
// Set SHOTS to a folder to save screenshots.
import assert from 'node:assert/strict'
import { appLab } from './app-lab.mjs'
import { refundWorld } from './payment-refunds.mjs'
const app = await appLab(), w = app.world, eq = assert.deepEqual
let failed = 0
const check = async (name, work) => { try { await work(); console.log('  ok   ' + name) } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${String(e.message).slice(0, 900)}`) } }
const shot = async (page, name) => { await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(150); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) }
const sound = async page => { const { overflow, small } = await app.layout(page); eq([overflow <= 0, small], [true, []]) }
try {
  const x = await refundWorld(w)
  app.functions['payment-refund'] = async ({ body, userId }) => { await new Promise(r => setTimeout(r, 150)); const { status, ...rest } = await x.fn.call(userId, body); return { status, body: rest } }
  const stripe = await x.booked('stripe'), square = await x.booked('square', { child: x.ben, amount: 100 }), paypal = await x.booked('paypal'), cash = await w.course(x.teacher, { places: 2, name: 'Cash course' })
  const bills = { stripe: await x.cancel(stripe), square: await x.cancel(square, 0, x.ben), paypal: await x.cancel(paypal) }
  const set = (c, p) => w.rpc(x.teacher, 'set_course_policy', { p_class_id: c, p_cutoff_hours: 24, p_on_time: 'none', p_on_time_amount: null, p_late: 'none', p_late_amount: null, p_no_show: 'none', p_no_show_amount: null, ...p })
  await set(cash.id, { p_on_time: 'review' })
  const e = await w.enroll(cash.id, x.ben, { 2: '09:30' })
  await w.rpc(x.parent, 'cancel_session_booking', { p_class_id: cash.id, p_child_id: x.ben, p_date: await w.nextDate(2, 3), p_start: '09:30', p_reason: 'Family trip' })
  await w.db.query('update child_instructor_relationships set policy_id=null where id=$1', [e])
  const page = await app.open(x.teacher, '/instructor/payments')
  await check('Payments shows the open count and opens the list', async () => {
    const link = page.getByRole('button', { name: /Session refunds and reviews/ })
    assert.match(await link.innerText(), /4 open/)
    await shot(page, 'payments-390')
    await link.click(); await app.settle(page)
    eq(new URL(page.url()).pathname, '/instructor/payments/reviews')
    await page.locator('#reviews-panel li').nth(3).waitFor()
    await sound(page); await shot(page, 'reviews-390')
  })
  const row = (p, text) => p.locator('#reviews-panel li').filter({ hasText: text })
  await check('a refund needs confirmation, sends once on a double tap and shows the provider result', async () => {
    const item = row(page, 'with Stripe')
    await item.getByRole('button', { name: 'Send $60.00 refund' }).click()
    assert.match(await item.innerText(), /Return \$60\.00 to Ana Fixture’s family through Stripe\? This can’t be undone\./)
    await shot(page, 'reviews-confirm-390')
    app.requests.length = 0
    await item.getByRole('button', { name: 'Refund $60.00' }).evaluate(b => { b.click(); b.click() })
    await page.getByText('$60.00 refunded, confirmed by Stripe').waitFor()
    eq(app.requests.filter(r => r.path.endsWith('payment-refund') && r.method === 'POST').map(r => r.body), [{ id: bills.stripe.id }])
    eq(x.p.refunds[stripe.key].length, 1)
  })
  await check('a pending refund waits, then a check confirms it', async () => {
    x.p.status = 'pending'
    const item = row(page, 'Ben Fixture').filter({ hasText: /Square|\$100/ })
    await item.getByRole('button', { name: 'Send $100.00 refund' }).click()
    await item.getByRole('button', { name: 'Refund $100.00' }).click()
    await page.getByText('Square has not confirmed this refund yet').waitFor()
    await shot(page, 'reviews-waiting-390')
    x.p.status = 'done'; x.p.refunds[square.key][0].status = 'done'
    await item.getByRole('button', { name: 'Check refund' }).click()
    await page.getByText('$100.00 refunded, confirmed by Square').waitFor()
    eq([x.p.refunds[square.key].length, await x.place(square)], [1, 1])
  })
  await check('a dropped connection asks for a check, and a refusal can be sent again', async () => {
    const item = row(page, 'with PayPal')
    app.fail = ({ path }) => path.endsWith('payment-refund') ? 'drop' : null
    await item.getByRole('button', { name: 'Send $60.00 refund' }).click()
    await item.getByRole('button', { name: 'Refund $60.00' }).click()
    await item.getByText('No answer yet').waitFor()
    app.fail = null; x.p.next = 'refuse'
    await item.getByRole('button', { name: 'Send $60.00 refund' }).click()
    await item.getByRole('button', { name: 'Refund $60.00' }).click()
    await item.getByText('PayPal did not accept this refund').waitFor()
    await shot(page, 'reviews-failed-390')
    await item.getByRole('button', { name: 'Send $60.00 again' }).click()
    await item.getByRole('button', { name: 'Refund $60.00' }).click()
    await page.getByText('$60.00 refunded, confirmed by PayPal').waitFor()
  })
  await check('a decision is closed with a note the family can see', async () => {
    const item = row(page, 'Cash course')
    assert.match(await item.innerText(), /Family trip/)
    await item.getByRole('button', { name: 'Mark handled' }).click()
    eq(await item.getByRole('button', { name: 'Mark handled' }).isDisabled(), true)
    await item.getByLabel(/The family can see this note/).fill('Moved to a free make-up Session')
    await shot(page, 'reviews-note-390')
    await item.getByRole('button', { name: 'Mark handled' }).click()
    await item.getByText('Closed by the instructor').waitFor()
    await sound(page)
  })
  await check('history keeps finished items under its own link', async () => {
    await page.getByRole('tab', { name: 'History' }).click(); await app.settle(page)
    eq([new URL(page.url()).search, await page.locator('#reviews-panel li').count()], ['?view=history', 4])
    await page.getByRole('tab', { name: 'Open' }).click(); await app.settle(page)
    await page.getByText('Nothing to review').waitFor()
  })
  await check('a failed load can be retried', async () => {
    app.fail = ({ path }) => path.endsWith('get_billing_reviews') ? 503 : null
    await page.reload(); await page.getByRole('button', { name: 'Try again' }).waitFor()
    app.fail = null
    await page.getByRole('button', { name: 'Try again' }).click(); await page.getByText('Nothing to review').waitFor()
  })
  await page.context().close()
  const policy = await app.open(x.teacher, `/instructor/courses/${cash.id}/policy`)
  await check('the policy page previews the family wording and saves a new version once', async () => {
    await sound(policy); await shot(policy, 'policy-390')
    eq(await policy.getByRole('button', { name: 'Save for new bookings' }).isDisabled(), true)
    await policy.getByLabel('Hours before the Session').fill('48')
    await policy.locator('#on_time-outcome').selectOption('credit')
    await policy.getByRole('button', { name: 'Save for new bookings' }).click()
    await policy.getByText('Check the highlighted fields.').waitFor()
    await policy.getByLabel(/Amount per Session/).fill('20')
    await policy.locator('#late-outcome').selectOption('fee')
    await policy.getByLabel(/Amount per Session/).nth(1).fill('15.50')
    assert.match(await policy.locator('aside dl').innerText(), /Cancel at least 2 days before\s+\$20\.00 credit\s+Cancel less than 2 days before\s+\$15\.50 fee\s+Missed Session\s+No charge or credit/)
    await policy.getByRole('button', { name: 'Save for new bookings' }).evaluate(b => { b.click(); b.click() })
    await policy.getByText('It applies to bookings made from now on').waitFor()
    await shot(policy, 'policy-saved-390')
    eq((await w.one('select max(version) v from course_policies where class_id=$1', [cash.id])).v, 3)
    eq(await policy.locator('#on_time-outcome option').allInnerTexts(), ['No charge or credit', 'Credit', 'Refund', 'I’ll decide each time'])
  })
  await policy.context().close()
  await check('another instructor cannot open the policy form', async () => {
    const other = await app.open(await w.person('instructor', 'Other'), `/instructor/courses/${cash.id}/policy`)
    await other.getByText('Course unavailable').waitFor(); await other.context().close()
  })
  const billed = await w.enroll(cash.id, x.ana, { 4: '09:00' }) // A credit is recorded only against something billed or paid.
  await w.db.query(`insert into billing_plans(enrollment_id,session_date,stages) values($1,$2,'[{"name":"Session","kind":"percent","value":100,"dueRule":"selected_session","daysBefore":0}]')`, [billed, await w.nextDate(4, 7)])
  await w.enroll(cash.id, x.cal, { 5: '10:00' })
  await w.rpc(x.parent, 'cancel_session_booking', { p_class_id: cash.id, p_child_id: x.ana, p_date: await w.nextDate(4, 7), p_start: '09:00' })
  for (const width of [390, 1280]) {
    await check(`the family sees credits and refunds at ${width}px`, async () => {
      const family = await app.open(x.parent, '/payments', { width })
      await family.getByText('Total credit recorded').waitFor()
      const text = await family.locator('section', { hasText: 'Credits, fees and refunds' }).last().innerText()
      for (const part of ['$20.00 credit recorded', '$60.00 refunded', '$100.00 refunded', 'Moved to a free make-up Session']) assert.ok(text.includes(part), part)
      await sound(family); await shot(family, `family-${width}`); await family.context().close()
    })
    await check(`student billing shows the outcome at ${width}px`, async () => {
      const id = (await w.one('select id from child_instructor_relationships where class_id=$1 and child_id=$2', [cash.id, x.ana])).id
      const billing = await app.open(x.teacher, `/instructor/payments/enrollments/${id}/pricing`, { width })
      await billing.getByText('Total credit recorded').waitFor()
      eq((await app.layout(billing)).overflow <= 0, true); await shot(billing, `student-${width}`); await billing.context().close()
    })
  }
  const desk = await app.open(x.teacher, `/instructor/courses/${cash.id}/policy`, { width: 1280 })
  await shot(desk, 'policy-1280')
  await desk.goto(app.url + '/instructor/payments/reviews?view=history'); await app.settle(desk); await shot(desk, 'reviews-1280')
  await desk.goto(app.url + '/instructor/payments'); await app.settle(desk); await shot(desk, 'payments-1280')
  await check('no page or server errors', async () => eq(app.errors, []))
} finally { await app.close() }
console.log(failed ? `${failed} failed` : 'all passed'); process.exitCode = failed ? 1 : 0
