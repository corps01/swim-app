import { BookingLedger } from '../../components/payments/BookingLedger'
import { parentErrorMessage } from '../../lib/errors'
import { CoursePaymentWorkspace } from './CoursePaymentWorkspace'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { PaymentShell } from './PaymentShell'
import { AlertMessage, EmptyState, MoreActions, SectionCard } from '../../components/ui'
import { useBillingWorkspace } from '../../hooks/useBillingWorkspace'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { instructorPaymentProviderPath, billingEnrollmentPath, INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENT_REPORTS_PATH, instructorEditCoursePath } from '../../lib/appNavigation'
import { effectiveCurrency, effectivePrice, money, providerStatus, recordedLabel, providerLabel } from '../../lib/billing'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { formatDateOnlyForDisplay, normalizeDateOnlyString } from '../../lib/dateOnly'
import { PaymentReportFilters } from './PaymentReportFilters'

export function BillingOverviewPage({ reports = false }: { reports?: boolean }) {
 const { rows, loading, error, reload } = useBillingWorkspace(), { isInstructor, user } = useAuth(), { navigate, replace, search } = useAppPath()
 const filters = new URLSearchParams(reports ? search : '')
 const students = new Set(filters.getAll('student').filter(Boolean))
 const from = normalizeDateOnlyString(filters.get('from') ?? '')
 const through = normalizeDateOnlyString(filters.get('through') ?? '')
 const rangeError = from && through && from > through ? 'Enter an end date on or after the start date.' : undefined
 const reportRows = rows.filter(row => row.instructorId === user?.id)
 const visible = reports ? reportRows.filter(row => !students.size || students.has(row.childId)).map(row => ({
  ...row,
  plans: row.plans.map(plan => ({
   ...plan,
   obligations: plan.obligations.filter(obligation =>
    (!from || obligation.due_date >= from) && (!through || obligation.due_date <= through)),
  })).filter(plan => plan.obligations.length > 0),
 })).filter(row => row.plans.length > 0) : rows

 function replaceFilters() {
  const query = filters.toString()
  replace(query ? `${INSTRUCTOR_PAYMENT_REPORTS_PATH}?${query}` : INSTRUCTOR_PAYMENT_REPORTS_PATH)
 }

 function changeStudent(id: string, selected: boolean) {
  if (selected) filters.append('student', id)
  else filters.delete('student', id)
  filters.delete('studentName')
  filters.delete('courseName')
  replaceFilters()
 }

 function changeDate(key: 'from' | 'through', value: string) {
  if (value) filters.set(key, value)
  else filters.delete(key)
  replaceFilters()
 }

 const totals = new Map<string, { expected: number; confirmed: number; recorded: number }>()
 visible.forEach(r => r.plans.forEach(p => p.obligations.forEach(o => {
 const t = totals.get(o.currency) ?? { expected: 0, confirmed: 0, recorded: 0 }
 const cents = Math.round(Number(o.amount) * 100)
 t.expected += cents
 if (providerStatus(o) === 'confirmed') t.confirmed += cents
 if (o.records.at(-1)?.status === 'recorded') t.recorded += cents
 totals.set(o.currency, t)
 })))
 const query = new URLSearchParams(search)
 if (query.has('receipt') || (!isInstructor && query.has('booking'))) {
   return <PaymentShell title={query.has('receipt') ? 'Payment receipt' : 'Booking status'}><BookingLedger/></PaymentShell>
 }
 return <PaymentShell title={reports ? 'Payment reports' : 'Payment center'}>
 {isInstructor && !reports && <Button onClick={() => navigate(instructorPaymentProviderPath('paypal'))}>Connect PayPal to receive payments</Button>}
      <BookingLedger/>
 {!reports && <SectionCard title={isInstructor ? 'Student and Course payments' : 'Your family payments'} icon="payments" description="Expected amounts, instructor records and provider confirmation stay separate. Use Course bookings above for sandbox checkout.">
 {isInstructor && <div className="mt-3 flex flex-wrap gap-2">
  <Button variant="secondary" onClick={() => navigate(INSTRUCTOR_PAYMENT_REPORTS_PATH)}>Payment reports</Button>
  <Button variant="secondary" onClick={() => navigate(INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH)}>Edit invoice & receipt design</Button>
 </div>}
 {isInstructor && <MoreActions label="More payment tools" className="mt-2" items={[
   { label: 'Billing settings & payment links', icon: 'settings', onSelect: () => navigate(INSTRUCTOR_PAYMENT_SETTINGS_PATH) },
 ]}/>}

 </SectionCard>}
 {isInstructor && user && !reports && <CoursePaymentWorkspace instructorId={user.id} rows={loading||error?undefined:rows} navigate={navigate} />}
 {loading ? <SkeletonRows label="Loading payment records" count={4} /> : error ? <div><AlertMessage>{isInstructor ? error : parentErrorMessage(error)}</AlertMessage><Button variant="secondary" onClick={reload}>Retry</Button></div> : <>
 {reports && <PaymentReportFilters rows={reportRows} students={students} from={from} through={through} rangeError={rangeError} onStudentChange={changeStudent} onDateChange={changeDate} onClear={() => replace(INSTRUCTOR_PAYMENT_REPORTS_PATH)} />}
 {!rangeError && totals.size > 0 && <div className="grid gap-4 md:grid-cols-2">{[...totals].map(([currency, t]) => <SectionCard key={currency} title={`${currency} · issued Session plans`} icon="account_balance"><dl className="mt-3 space-y-2 text-sm"><div>Expected: <strong>{money(t.expected / 100, currency)}</strong></div><div>Recorded in Deep Goal: <strong>{money(t.recorded / 100, currency)}</strong></div><div>Provider-confirmed: <strong>{money(t.confirmed / 100, currency)}</strong></div><div>Balance awaiting provider confirmation: <strong>{money((t.expected - t.confirmed) / 100, currency)}</strong></div></dl><p className="mt-3 text-xs text-slate-500">Recorded and confirmed totals can overlap. Refunds reopen the unconfirmed balance.</p></SectionCard>)}</div>}
 {!rangeError && (!visible.length ? <EmptyState
  title={reports ? 'No installments to report' : 'No payment relationships found'}
  description={reports
   ? students.size || from || through ? 'Try a wider due-date range or choose different students.' : 'Issued Session payment plans will appear here.'
   : isInstructor ? 'Enroll a student in one of your Courses to configure their price and Session payment plan.' : 'Your enrolled Courses will appear here. Ask your instructor if a Course is missing.'}
 /> : visible.map(r => <SectionCard key={r.id} title={r.studentName} icon="person" description={reports ? r.courseName : `${r.courseName} · ${r.timezone}`}>
 {!reports && <><div className="mt-3 grid gap-3 text-sm sm:grid-cols-2"><p>Course base / Session<br /><strong>{money(r.basePrice, r.baseCurrency)}</strong></p><p>Student effective / Session<br /><strong>{money(effectivePrice(r), effectiveCurrency(r))}</strong></p></div>
 <p className="mt-3 text-sm text-slate-600">{r.plans.length ? `${r.plans.length} Session payment plan(s). Historical invoices keep their saved amounts.` : 'No payment plan issued. The Course continues to work without one.'}</p></>}
 <div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => navigate(billingEnrollmentPath(r.id, isInstructor))}>{isInstructor ? 'Student pricing & payments' : 'View payment plan & documents'}</Button>{isInstructor && !reports && <MoreActions label={`More payment actions for ${r.studentName}`} items={[{ label: 'Edit Course base price', icon: 'edit', onSelect: () => navigate(instructorEditCoursePath(r.courseId, { from: 'payments' })) }]}/>}</div>
 {reports && r.plans.map(p => <div key={p.id} className="mt-3 rounded-xl bg-slate-50 p-3 text-sm"><h3 className="font-semibold">Session {formatDateOnlyForDisplay(p.session_date)}</h3>{p.obligations.map(o => <p key={o.id} className="mt-2">{o.name} · {money(o.amount, o.currency)} · due {formatDateOnlyForDisplay(o.due_date)}<br />{recordedLabel(o)} · {providerLabel(o)}</p>)}<Button variant="ghost" onClick={() => navigate(billingEnrollmentPath(r.id, isInstructor, 'documents', { plan: p.id }))}>View Session payment documents</Button></div>)}
 </SectionCard>))}
 </>}
 </PaymentShell>
}
