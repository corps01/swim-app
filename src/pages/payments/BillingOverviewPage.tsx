import { CoursePaymentWorkspace } from './CoursePaymentWorkspace'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { PaymentShell } from './PaymentShell'
import { AlertMessage, EmptyState, MoreActions, SectionCard } from '../../components/ui'
import { useBillingWorkspace } from '../../hooks/useBillingWorkspace'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { billingEnrollmentPath, INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENT_REPORTS_PATH, instructorEditCoursePath } from '../../lib/appNavigation'
import { effectiveCurrency, effectivePrice, money, providerStatus, recordedLabel, providerLabel } from '../../lib/billing'

export function BillingOverviewPage({ reports = false }: { reports?: boolean }) {
 const { rows, loading, error, reload } = useBillingWorkspace(), { isInstructor, user } = useAuth(), { navigate, search } = useAppPath()
 const student = reports ? new URLSearchParams(search).get('student') : null
 const visible = rows.filter(r => !student || r.childId === student)
 const totals = new Map<string, { expected: number; confirmed: number; recorded: number }>()
 visible.forEach(r => r.plans.forEach(p => p.obligations.forEach(o => {
 const t = totals.get(o.currency) ?? { expected: 0, confirmed: 0, recorded: 0 }
 t.expected += Number(o.amount); if (providerStatus(o) === 'confirmed') t.confirmed += Number(o.amount)
 if (o.records.at(-1)?.status === 'recorded') t.recorded += Number(o.amount)
 totals.set(o.currency, t)
 })))
 return <PaymentShell title={reports ? 'Payment reports' : 'Payment center'}>
 <SectionCard title={isInstructor ? 'Student and Course payments' : 'Your family payments'} icon="payments" description="Expected amounts, instructor records and provider confirmation stay separate. Payments take place outside Deep Goal.">
 {isInstructor && !reports && <Button className="mt-3" variant="secondary" onClick={() => navigate(INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH)}>Edit invoice & receipt design</Button>}
 {isInstructor && <MoreActions label="More payment tools" className="mt-2" items={[
   ...(!reports ? [{ label: 'Payment reports', icon: 'assessment', onSelect: () => navigate(INSTRUCTOR_PAYMENT_REPORTS_PATH) }] : []),
   { label: 'Invoice & receipt settings', icon: 'description', onSelect: () => navigate(INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH) },
   { label: 'Billing settings & payment links', icon: 'settings', onSelect: () => navigate(INSTRUCTOR_PAYMENT_SETTINGS_PATH) },
 ]}/>}

 </SectionCard>
 {isInstructor && user && !reports && <CoursePaymentWorkspace instructorId={user.id} rows={loading||error?undefined:rows} navigate={navigate} />}
 {loading ? <p role="status">Loading payment records…</p> : error ? <div><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={reload}>Retry</Button></div> : <>
 {totals.size > 0 && <div className="grid gap-4 md:grid-cols-2">{[...totals].map(([currency, t]) => <SectionCard key={currency} title={`${currency} · issued Session plans`} icon="account_balance"><dl className="mt-3 space-y-2 text-sm"><div>Expected: <strong>{money(t.expected, currency)}</strong></div><div>Recorded in Deep Goal: <strong>{money(t.recorded, currency)}</strong></div><div>Provider-confirmed: <strong>{money(t.confirmed, currency)}</strong></div><div>Balance awaiting provider confirmation: <strong>{money(t.expected - t.confirmed, currency)}</strong></div></dl><p className="mt-3 text-xs text-slate-500">Recorded amounts are not proof of provider settlement. Refunds reopen the unconfirmed balance.</p></SectionCard>)}</div>}
 {!visible.length ? <EmptyState title="No payment relationships found" description={isInstructor ? 'Enroll a student in one of your Courses to configure their price and Session payment plan.' : 'Your enrolled Courses will appear here. Ask your instructor if a Course is missing.'} /> : visible.map(r => <SectionCard key={r.id} title={r.studentName} icon="person" description={`${r.courseName} · ${r.timezone}`}>
 <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2"><p>Course base / Session<br /><strong>{money(r.basePrice, r.baseCurrency)}</strong></p><p>Student effective / Session<br /><strong>{money(effectivePrice(r), effectiveCurrency(r))}</strong></p></div>
 <p className="mt-3 text-sm text-slate-600">{r.plans.length ? `${r.plans.length} Session payment plan(s). Historical invoices keep their saved amounts.` : 'No payment plan issued. The Course continues to work without one.'}</p>
 <div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => navigate(billingEnrollmentPath(r.id, isInstructor))}>{isInstructor ? 'Student pricing & payments' : 'View payment plan & documents'}</Button>{isInstructor && <MoreActions label={`More payment actions for ${r.studentName}`} items={[{ label: 'Edit Course base price', icon: 'edit', onSelect: () => navigate(instructorEditCoursePath(r.courseId, { from: 'payments' })) }]}/>}</div>
 {reports && r.plans.map(p => <div key={p.id} className="mt-3 rounded-xl bg-slate-50 p-3 text-sm"><strong>Session {p.session_date}</strong>{p.obligations.map(o => <p key={o.id} className="mt-2">{o.name} · {money(o.amount, o.currency)} · due {o.due_date}<br />{recordedLabel(o)} · {providerLabel(o)}</p>)}<Button variant="ghost" onClick={() => navigate(billingEnrollmentPath(r.id, isInstructor, 'documents', { plan: p.id }))}>Download invoice / payment record PDFs</Button></div>)}
 </SectionCard>)}
 </>}
 </PaymentShell>
}
