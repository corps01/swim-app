import { BookingLedger } from '../../components/payments/BookingLedger'
import { ParentPaymentCenter } from './ParentPaymentCenter'
import { InstructorPaymentCenter } from './InstructorPaymentCenter'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { PaymentShell } from './PaymentShell'
import { AlertMessage, EmptyState, SectionCard } from '../../components/ui'
import { useBillingWorkspace } from '../../hooks/useBillingWorkspace'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { billingEnrollmentPath, INSTRUCTOR_PAYMENT_REPORTS_PATH } from '../../lib/appNavigation'
import { money, providerStatus, recordedLabel, providerLabel } from '../../lib/billing'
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
 })).filter(row => row.plans.length > 0) : isInstructor ? reportRows : rows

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
 if (isInstructor && user && !reports) return <PaymentShell title="Payments">
   <InstructorPaymentCenter key={user.id} instructorId={user.id} rows={reportRows} totals={totals}
     loading={loading} error={error} reload={reload}/>
 </PaymentShell>
 if (!reports) return <PaymentShell title="Payments" wideContent>
   <ParentPaymentCenter key={user?.id} rows={rows} totals={totals} loading={loading} error={error} reload={reload}/>
 </PaymentShell>
 return <PaymentShell title="Payment reports">
 {loading ? <SkeletonRows label="Loading payment records" count={4} /> : error ? <div><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={reload}>Retry</Button></div> : <>
 {reports && <PaymentReportFilters rows={reportRows} students={students} from={from} through={through} rangeError={rangeError} onStudentChange={changeStudent} onDateChange={changeDate} onClear={() => replace(INSTRUCTOR_PAYMENT_REPORTS_PATH)} />}
 {!rangeError && totals.size > 0 && <div className="grid gap-4 md:grid-cols-2">{[...totals].map(([currency, t]) => <SectionCard key={currency} title={`${currency} · issued Session plans`} icon="account_balance"><dl className="mt-3 space-y-2 text-sm"><div>Expected: <strong>{money(t.expected / 100, currency)}</strong></div><div>Recorded in Deep Goal: <strong>{money(t.recorded / 100, currency)}</strong></div><div>Confirmed by payment provider: <strong>{money(t.confirmed / 100, currency)}</strong></div><div>Balance not yet confirmed: <strong>{money((t.expected - t.confirmed) / 100, currency)}</strong></div></dl><p className="mt-3 text-xs text-slate-500">Recorded and confirmed totals can overlap. Refunds reopen the unconfirmed balance.</p></SectionCard>)}</div>}
 {!rangeError && (!visible.length ? <EmptyState
  title="No installments to report"
  description={students.size || from || through ? 'Try a wider due-date range or choose different students.' : 'Issued Session payment plans will appear here.'}
 /> : visible.map(r => <SectionCard key={r.id} title={r.studentName} icon="person" description={r.courseName}>
 <div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => navigate(billingEnrollmentPath(r.id, true))}>Student pricing &amp; payments</Button></div>
 {reports && r.plans.map(p => <div key={p.id} className="mt-3 rounded-xl bg-slate-50 p-3 text-sm"><h3 className="font-semibold">Session {formatDateOnlyForDisplay(p.session_date)}</h3>{p.obligations.map(o => <p key={o.id} className="mt-2">{o.name} · {money(o.amount, o.currency)} · due {formatDateOnlyForDisplay(o.due_date)}<br />{recordedLabel(o)} · {providerLabel(o)}</p>)}<Button variant="ghost" onClick={() => navigate(billingEnrollmentPath(r.id, isInstructor, 'documents', { plan: p.id }))}>View Session payment documents</Button></div>)}
 </SectionCard>))}
 </>}
 <section className="mt-6 border-t border-border pt-4" aria-label="Booking payments"><h2 className="text-lg font-bold text-text-primary">Booking payments</h2><p className="mb-3 text-sm text-text-secondary">All Course bookings. The student and date filters above apply to Session plans only.</p><BookingLedger/></section>
 </PaymentShell>
}
