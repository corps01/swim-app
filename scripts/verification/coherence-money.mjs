// Prices, invoices, receipts, credits and closed bookings say the same thing everywhere, in the real client.
// Needs the pg-lab server (see pg-lab.mjs) and app-lab.mjs. SHOTS is an optional folder for screenshots.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { appLab } from './app-lab.mjs'
import { demoWorld, plus } from './demo-world.mjs'
const eq = assert.deepEqual, shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
// Safe to replay, so this works whether or not the running server already has it.
const latest = 'supabase/migrations/20261231000100_71_coherence.sql'
if (existsSync(latest)) process.env.EXTRA_SQL ??= latest
const app = await appLab(), w = app.world
const d = await demoWorld(w), sql = (text, args) => w.db.query(text, args)
let failed = 0
const check = async (name, work) => { try { await work(); console.log('  ok   ' + name) } catch (error) { failed++; console.log(`  FAIL ${name}\n       ${String(error.stack).split('\n').slice(0, 10).join('\n       ')}`) } }
const open = async (user, path, width = 390) => { const page = await app.open(user, path, { width }); page.setDefaultTimeout(20000); return page }
const button = (page, name) => page.getByRole('button', { name, exact: true }), body = page => page.locator('main').innerText()
const shot = async (page, name) => { await app.settle(page); const l = await app.layout(page); if (l.overflow > 0) throw new Error(name + ' is too wide'); if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }) }
/** Every line of text the PDF draws, in order. */
const pdfLines = file => [...readFileSync(file, 'latin1').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map(m => m[1].replace(/\\([()\\])/g, '$1'))
const pdf = async (page, name) => { const wait = page.waitForEvent('download'); await button(page, name).click(); return pdfLines(await (await wait).path()) }
const after = (lines, label) => lines[lines.indexOf(label) + 1]
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

const billing = (id, view, plan) => `/payments/enrollments/${id}/${view}${plan ? `?plan=${plan}` : ''}`
const day = plus(d.today, 7), long = new Date(day + 'T12:00').toLocaleDateString('en-US', { dateStyle: 'long' })
const plan = (await w.one('select id from billing_plans where enrollment_id=$1', [d.enrollment])).id
const fee = (id, position) => w.one("insert into payment_obligations(plan_id,position,name,amount,currency,due_date,revision) values($1,$2,'Late cancellation fee',20,'USD',$3,(select revision from billing_plans where id=$1)) returning id", [id, position, d.today])
await fee(plan, 2)
const ava = (await w.one('select id from child_instructor_relationships where class_id=$1 and child_id=$2', [d.starter.id, d.ava])).id
const feeOnly = (await w.one("insert into billing_plans(enrollment_id,session_date,stages,currency) values($1,$2,'[]','USD') returning id", [ava, day])).id
await fee(feeOnly, 1)
const design = { displayName: '', invoiceTitle: 'Invoice', receiptTitle: 'Payment record', amountLabel: 'Balance', dueLabel: 'Pay by', studentLabel: 'Swimmer', contact: 'Thank you', footer: 'Lake footer', showLogo: true, showStudent: true, showCourse: true, showDue: true, showReference: true, showBasePrice: true,
  legalName: 'Blue Lane LLC', addressLine1: '120 Lake Dr', addressLine2: '', city: 'Austin', region: 'TX', postalCode: '78701', country: 'USA', phone: '+1 555 010 9000', email: 'office@example.invalid', website: 'example.invalid', taxId: 'TAX123', taxIdLabel: 'Tax ID', signerName: '', signerTitle: '', logoPath: '', signaturePath: '', accentColor: '#0284C7', currency: 'USD', locale: 'en-US', dateFormat: 'long', pageSize: 'letter', showSignature: true, showTaxId: true, showFooter: true, receiptPrefix: 'BL-', nextReceiptNumber: 77 }
await w.rpc(d.teacher, 'save_payment_document_settings', { config: JSON.stringify(design) })

await check('invoice page, preview and PDF agree on the total and the saved labels', async () => {
  const page = await open(d.jordan, billing(d.enrollment, 'documents', plan))
  const preview = await page.getByRole('article', { name: 'Invoice preview' }).innerText(), lines = await pdf(page, 'Download invoice PDF')
  eq([after(lines, 'BALANCE'), after(lines, 'Total')], ['$65.00', '$65.00'])
  assert.match(preview, /BALANCE\s+\$65\.00/); assert.match(preview, /Total\s+\$65\.00/)
  for (const part of ['SWIMMER', 'Mia Lee', 'Course price when billed: $45.00', 'Blue Lane LLC', '120 Lake Dr', 'Tax ID: TAX123', 'Scheduled / expected', 'Blue Lane Swim', long, `Pay by: ${long}`]) {
    assert.ok(lines.some(line => line.includes(part)), `PDF: ${part}\n${lines.join('\n')}`); assert.ok(preview.includes(part), `Preview: ${part}`)
  }
  assert.doesNotMatch(await body(page), /America\/New_York|Scheduled \/ expected · |No provider confirmation/)
  await shot(page, 'invoice-390'); await page.close()
  const wide = await open(d.teacher, '/instructor' + billing(d.enrollment, 'documents', plan), 1280); await shot(wide, 'invoice-1280'); await wide.close()
})
await check('a fee on its own bills only the fee, and offers no plan to edit', async () => {
  const page = await open(d.teacher, '/instructor' + billing(ava, 'documents', feeOnly), 1280), lines = await pdf(page, 'Download invoice PDF')
  eq([after(lines, 'BALANCE'), after(lines, 'Total')], ['$20.00', '$20.00'])
  await page.goto(app.url + '/instructor' + billing(ava, 'pricing')); await page.getByText('Late cancellation fee').first().waitFor()
  eq([await button(page, 'Edit plan').count(), await button(page, 'Configure payment plan').count()], [0, 1]); await page.close()
})
await check('a recorded invoice reads as recorded, and each payment has its own number', async () => {
  const lines = await w.rows('select id from payment_obligations where plan_id=$1 order by position', [plan])
  const page = await open(d.teacher, '/instructor' + billing(d.enrollment, 'documents', plan))
  await w.rpc(d.teacher, 'record_payment', { oid: lines[0].id, request_id: crypto.randomUUID(), record_status: 'recorded', record_note: 'Cash' })
  await page.reload(); assert.ok((await pdf(page, 'Download invoice PDF')).includes('Partly recorded'))
  await w.rpc(d.teacher, 'record_payment', { oid: lines[1].id, request_id: crypto.randomUUID(), record_status: 'recorded', record_note: 'Cash' })
  await page.reload()
  const invoice = await pdf(page, 'Download invoice PDF')
  eq([after(invoice, 'INVOICE TOTAL'), invoice.includes('Recorded in Deep Goal'), invoice.includes('BALANCE')], ['$65.00', true, false])
  const numbers = []
  for (const name of ['Session', 'Late cancellation fee']) numbers.push((await pdf(page, `Download payment record PDF · ${name}`)).find(line => line.startsWith('Receipt #')))
  eq(numbers, lines.map(line => `Receipt # BL-${line.id.slice(0, 8).toUpperCase()}`)); await page.close()
  await sql("update payment_obligations set due_date=$2 where plan_id=$1", [feeOnly, d.today])
  const today = await open(d.teacher, '/instructor'); await today.getByText('you recorded as paid').first().waitFor(); await shot(today, 'today-390'); await today.close()
})
await check('a cancelled Session is marked on its plan, and families see one plain status', async () => {
  await w.rpc(d.teacher, 'cancel_session_booking', { p_class_id: d.starter.id, p_child_id: d.mia, p_date: day, p_start: '19:00', p_reason: 'Pool closed' })
  const page = await open(d.jordan, billing(d.enrollment, 'pricing'))
  await page.getByText('Session cancelled').waitFor(); await page.getByText('Cancelled by the instructor.').waitFor()
  eq(await page.getByText('Recorded as paid', { exact: true }).count(), 2)
  assert.doesNotMatch(await body(page), /No provider confirmation|Scheduled \/ expected|session outcome/i)
  await shot(page, 'family-plan-390')
  await page.goto(app.url + billing(d.enrollment, 'documents', plan)); await page.getByText('Session cancelled').waitFor(); await page.close()
  const sam = await open(d.sam, billing(ava, 'pricing')); await sam.getByText('Due', { exact: true }).waitFor(); await sam.getByText('Pay your instructor directly').waitFor(); await sam.close()
})
await check('closed bookings say how they ended, and a waiting one can be withdrawn', async () => {
  const page = await open(d.sam, '/payments')
  await page.getByText('Bookings to pay online').waitFor(); await shot(page, 'family-payments-390')
  await button(page, 'View details').click(); await page.getByText('$45.00 once for the weekly time').waitFor()
  await button(page, 'Withdraw request').click(); await shot(page, 'withdraw-390'); await button(page, 'Withdraw request').click()
  await page.getByText('You withdrew this request.').waitFor(); eq(await page.getByText('Instructor’s note').count(), 0)
  for (const [note, label, text] of [['You left this course.', 'Ended', 'You left this course.'], ['This course was cancelled.', 'Ended', 'This course was cancelled.'], ['That lane is full.', 'Not approved', 'Instructor’s note: That lane is full.'], [null, 'Not approved', 'Your instructor couldn’t offer this time.']]) {
    await sql('update booking_requests set instructor_note=$2 where id=$1', [d.pending.id, note]); await page.reload()
    await page.getByText(text).waitFor(); await page.getByText(label, { exact: true }).waitFor()
  }
  await page.goto(app.url + '/payments'); await page.locator('article', { hasText: 'Zoe Patel' }).getByText('Not approved').waitFor(); await button(page, 'View details').waitFor(); await page.close()
})
await check('an online receipt carries the receipt design', async () => {
  const id = (await w.one("select id from payments where receipt_number='DG-1001'")).id, page = await open(d.jordan, `/payments?receipt=${id}`)
  await page.getByText('Tax ID: TAX123').waitFor(); const text = await body(page)
  for (const part of ['Blue Lane LLC', 'Austin TX 78701', 'Lake footer', 'DG-1001']) assert.ok(text.includes(part), part)
  assert.doesNotMatch(text, /BL-/); await shot(page, 'receipt-390'); await page.close()
})
await check('partly refunded payments are found under Refunded, and reports leave out online bookings', async () => {
  await sql("update payments set refunded_amount=20,gross_amount=1245 where receipt_number='DG-1001'")
  const page = await open(d.teacher, '/instructor/payments', 1280)
  await page.getByLabel('Transaction status').selectOption('refunded')
  const row = page.locator('tbody tr'); await row.getByText('Partially refunded').waitFor(); assert.match(await row.innerText(), /\$1,245\.00/)
  await page.getByText('Not recorded as paid').first().waitFor(); assert.doesNotMatch(await body(page), /Awaiting confirmation|Issued Session|\/ Session\n/); await shot(page, 'payments-1280')
  await page.goto(app.url + '/instructor/payments/reports'); await button(page, 'See online booking payments').waitFor(); eq(await page.getByText('Transaction ledger').count(), 0); await shot(page, 'reports-1280')
  await page.goto(app.url + '/instructor' + billing(d.enrollment, 'documents')); await button(page, 'See Session plans').click(); await page.waitForURL(/pricing$/); await page.close()
})
await check('an unused credit stays open until it is used', async () => {
  const page = await open(d.teacher, '/instructor/payments/reviews'), items = page.locator('#reviews-panel li'); await items.first().waitFor()
  const count = await items.count(); assert.ok(count > 0)
  await page.goto(app.url + '/instructor/payments'); await page.getByText(`${count} open`, { exact: true }).waitFor()
  await page.goto(app.url + '/instructor/payments/reviews'); await button(page, 'Mark as used').first().click(); await page.getByLabel(/Which bill/).fill('January'); await shot(page, 'credit-390')
  await button(page, 'Mark as used').first().click(); await page.getByText('January').first().waitFor()
  await page.goto(app.url + '/instructor/payments/reviews?view=history'); await page.getByText('January').waitFor(); eq(await button(page, 'Mark as used').count(), 0); await page.close()
})
await check('receipt settings ask before losing edits, keep files until saved, and follow Branding', async () => {
  const path = '/instructor/payments/documents/settings', saved = async () => (await w.one('select settings s from payment_document_settings where instructor_id=$1', [d.teacher])).s
  const files = async () => (await w.rows("select name from storage.objects where bucket_id='instructor-branding'")).map(row => row.name)
  await w.rpc(d.teacher, 'save_payment_document_settings', { config: JSON.stringify({ ...design, taxId: '', showTaxId: false }) })
  const page = await open(d.teacher, path)
  eq([await page.getByLabel('Next receipt number').count(), await page.getByLabel('Default currency').count()], [0, 0]); await shot(page, 'settings-390')
  await page.getByRole('tab', { name: 'Business & tax' }).click(); await page.getByLabel('Tax ID / RFC / VAT').fill('NEW9'); await page.getByText('Tax ID: NEW9').waitFor()
  await page.getByRole('navigation').getByText('Courses', { exact: true }).first().click()
  await page.getByText('Discard unsaved changes?').waitFor(); await shot(page, 'settings-discard-390'); await button(page, 'Keep editing').click()
  await page.getByRole('tab', { name: 'Branding & signature' }).click(); await page.getByLabel('Receipt logo override').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png })
  await page.getByText('Logo uploaded.').waitFor(); await button(page, 'Save receipt settings').click(); await page.getByText('Receipt settings saved.').waitFor()
  const logo = (await saved()).logoPath; eq([(await saved()).displayName, (await saved()).showTaxId, await files()], ['', true, [logo]])
  await button(page, 'Remove receipt logo override').click(); await page.getByText('Logo removed. Save settings to apply it.').waitFor(); eq(await files(), [logo])
  await page.getByRole('navigation').getByText('Courses', { exact: true }).first().click(); await button(page, 'Discard changes').click(); await page.waitForURL(/\/instructor\/courses/)
  eq([(await saved()).logoPath, await files()], [logo, [logo]])
  await page.goto(app.url + path + '?tab=branding'); await button(page, 'Remove receipt logo override').click(); await button(page, 'Save receipt settings').click(); await page.getByText('Receipt settings saved.').waitFor()
  await page.waitForTimeout(300); eq([(await saved()).logoPath, await files()], ['', []])
  await sql("update instructor_branding set business_name='Harbor Swim' where instructor_id=$1", [d.teacher]); await page.reload()
  await page.getByRole('article', { name: /preview/ }).getByText('Harbor Swim', { exact: true }).waitFor(); await page.close()
  const wide = await open(d.teacher, path, 1280); await shot(wide, 'settings-1280'); await wide.close()
})
await check('no page or server errors', async () => eq(app.errors, []))
await app.close()
console.log(failed ? `${failed} failed` : 'All passed')
process.exit(failed ? 1 : 0)
