import { timeZoneLabel } from '../../lib/timeZone/calendar'
import { PAYMENTS_DEMO } from '../../lib/paymentMode'
import { TestPaymentNotice } from '../../components/payments/TestPaymentNotice'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useEffect, useState } from 'react'
import { PaymentShell } from './PaymentShell'
import { AlertMessage, EmptyState, Input, SectionCard, StatusBadge } from '../../components/ui'
import { useBillingWorkspace } from '../../hooks/useBillingWorkspace'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { billingEnrollmentPath } from '../../lib/appNavigation'
import { attachReceipt, recordPayment, saveStudentPrice } from '../../lib/api/billing'
import { ReceiptActions } from '../../components/payments/ReceiptActions'
import { getCoursePaymentMethods } from '../../lib/api/profile'
import { checkoutLink, paymentProviders } from '../../lib/paymentLinks'
import { effectiveCurrency, effectivePrice, money, providerLabel, recordedLabel, type Obligation } from '../../lib/billing'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'

export function StudentBillingPage({ id }: { id: string }) {
 const { row, loading, error, reload } = useBillingWorkspace(id), { isInstructor } = useAuth(), { navigate } = useAppPath()
 const [price, setPrice] = useState(''), [currency, setCurrency] = useState('USD'), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [notice, setNotice] = useState('')
 const [links, setLinks] = useState<{ label: string; url: string }[]>([]), [linkError, setLinkError] = useState(''), [linkAttempt, setLinkAttempt] = useState(0)
 const [sourceRow, setSourceRow] = useState<typeof row>()
 if (sourceRow !== row) {
   setSourceRow(row)
   setLinks([])
   setLinkError('')
   setPrice(row?.pricing?.amount?.toString() ?? '')
   setCurrency(row ? effectiveCurrency(row) : 'USD')
   setNote(row?.pricing?.note ?? '')
 }
 useEffect(() => {
 let active = true
 if (row) void getCoursePaymentMethods(row.courseId).then(methods => { if (active) setLinks(methods.flatMap(m => { const url = checkoutLink(m); return url && m.is_active ? [{ label: paymentProviders[m.provider], url }] : [] })) }).catch(e => { if (active) setLinkError(formatAppError(e)) })
 return () => { active = false }
 }, [row, linkAttempt])
 async function run(action: () => Promise<unknown>, message: string) { if (busy) return; setBusy(true); setProblem(''); setNotice(''); try { await action(); setNotice(message); reload() } catch (e) { setProblem(formatAppError(e)) } finally { setBusy(false) } }
 return <PaymentShell title="Student pricing & payments">
 {loading && !row ? <SkeletonRows label="Loading student billing" count={4} /> : null}
 {!loading || row ? <>
 {error ? <><AlertMessage>{isInstructor ? error : parentErrorMessage(error)}</AlertMessage><Button onClick={reload}>Retry</Button></> : !row ? <EmptyState title="Payment relationship unavailable" description="It may belong to another account. Return to Payment center to choose an accessible student." /> : <>
 <SectionCard title={row.studentName} icon="person" description={`${row.courseName} · ${timeZoneLabel(row.timezone)}`}>{row.enrollmentStatus === 'inactive' && <p className="mt-3 text-sm text-slate-500">Inactive enrollment · payment history retained</p>}<div className="mt-4 grid gap-3 sm:grid-cols-2"><p>Course base price / Session<br /><strong>{money(row.basePrice, row.baseCurrency)}</strong></p><p>Student effective price / Session<br /><strong>{money(effectivePrice(row), effectiveCurrency(row))}</strong></p></div><p className="mt-3 text-sm text-slate-600">{row.pricing?.amount != null ? `Student override · ${row.pricing.note || 'No reason added'}` : 'Uses the Course base price.'}</p></SectionCard>
 {problem && <AlertMessage>{isInstructor ? problem : parentErrorMessage(problem)}</AlertMessage>}{notice && <p role="status" className="text-sm text-sky-800">{notice}</p>}
 {isInstructor && row.enrollmentStatus !== 'inactive' && <SectionCard title="Student-specific price" icon="edit" description="Keep blank to use the Course base price. Changes apply to future, untouched Session invoices only; historical or recorded invoices retain their saved amounts.">
 <form className="mt-4 flex flex-col gap-4" onSubmit={e => { e.preventDefault(); void run(() => saveStudentPrice(id, price === '' ? null : Number(price), currency, note, row.pricing?.revision ?? 0), 'Student price saved. Historical invoices retained.') }}>
 <div className="grid gap-3 sm:grid-cols-2"><Input label="Student price per Session (optional)" type="number" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)} /><label className="flex flex-col gap-2 text-sm font-semibold">Override currency<select value={currency} onChange={e => setCurrency(e.target.value)} className="h-12 rounded-lg border border-slate-300 bg-white px-3">{['USD','EUR','GBP'].map(c => <option key={c}>{c}</option>)}</select></label></div>
 <Input label="Reason or note (optional)" maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="Scholarship, discount, sponsored amount…" />
 <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save student price'}</Button></form>
 </SectionCard>}
 <SectionCard title="Session payment plans" icon="event" description="Stages divide one selected Session’s effective price. No automatic charges or recurring invoices are created.">
 {isInstructor && row.enrollmentStatus !== 'inactive' && <Button className="mt-3" variant="secondary" onClick={() => navigate(billingEnrollmentPath(id, true, 'plan'))}>Configure payment plan</Button>}
 {!row.plans.length ? <p className="mt-3 text-sm text-slate-600">No plan issued yet. {isInstructor ? 'Choose Configure payment plan to select a Session and define its stages.' : 'Your instructor can configure one.'}</p> : row.plans.map(p => <div key={p.id} className="mt-4 rounded-xl border border-slate-200 p-4">
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Session on {formatDateOnlyForDisplay(p.session_date)}</h3><Button variant="secondary" onClick={() => navigate(billingEnrollmentPath(id, isInstructor, 'documents', { plan: p.id }))}>Invoice & receipt downloads</Button>{isInstructor && row.enrollmentStatus !== 'inactive' && <Button variant="ghost" onClick={() => navigate(billingEnrollmentPath(id, true, 'plan', { session: p.session_date }))}>Edit plan</Button>}</div>
 <p className="mt-2 text-xs text-slate-500">Saved invoice total {money(p.obligations.reduce((n, o) => n + Number(o.amount), 0), p.obligations[0]?.currency ?? effectiveCurrency(row))}. Current price changes may apply to later Sessions only.</p>
 <div className="mt-3 divide-y divide-slate-100">{p.obligations.map(o => <div key={o.id} className="flex flex-col gap-3 py-4"><div className="flex flex-wrap justify-between gap-2"><div><strong>{o.name} · {money(o.amount, o.currency)}</strong><p className="mt-1 text-sm text-slate-600">Due {formatDateOnlyForDisplay(o.due_date)}</p></div><div className="flex flex-col items-start gap-2"><StatusBadge tone="neutral">{recordedLabel(o)}</StatusBadge><StatusBadge tone="neutral">{providerLabel(o)}</StatusBadge></div></div>
 {o.records.map(r => <p key={r.id} className="text-xs text-slate-500">{formatDateOnlyForDisplay(r.created_at.slice(0,10))} · {r.status === 'recorded' ? 'Instructor recorded' : 'Awaiting provider'}{r.note ? ` · ${r.note}` : ''}</p>)}
 {o.events.map(v => <p key={v.id} className="break-words text-xs text-slate-500">{v.provider} · {v.status} · {v.reference} · {money(v.amount, v.currency)} · confirmed {v.verified_at ? new Date(v.verified_at).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'pending'}</p>)}
 {isInstructor && <RecordStage obligation={o} busy={busy} onRecord={(request, status, memo) => run(() => recordPayment(o.id, request, status, memo), 'Instructor record saved. Provider status is unchanged.')} />}
 <div className="grid gap-2">{o.receipts.map(r => <ReceiptActions key={r.id} receipt={r} disabled={busy}/>)}</div>
 {isInstructor && <label className="flex flex-col gap-2 text-sm font-semibold">Attach provider receipt (private)<input type="file" disabled={busy} accept="application/pdf,image/png,image/jpeg" onChange={e => { const f = e.target.files?.[0]; if (f) void run(() => attachReceipt(id, o.id, f), 'Private receipt attached. This does not confirm provider payment.'); e.target.value = '' }} className="max-w-full text-sm" /><span className="text-xs font-normal text-slate-500">PDF, PNG or JPG, up to 10 MB. An attachment alone does not verify a payment.</span></label>}
 </div>)}</div></div>)}
 </SectionCard>
 {PAYMENTS_DEMO ? <TestPaymentNotice>No real money is due. Any payment you make in the app is a test.</TestPaymentNotice> : <SectionCard title="External checkout" icon="open_in_new" description="The provider handles payment details. Returning to Deep Goal does not mark a payment as complete.">{linkError ? <><AlertMessage>{isInstructor ? linkError : parentErrorMessage(linkError)}</AlertMessage><Button onClick={() => { setLinkError(''); setLinkAttempt(n => n + 1) }}>Retry payment links</Button></> : links.length ? <div className="mt-3 flex flex-wrap gap-3">{links.map(l => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 font-semibold text-sky-800">Open {l.label} checkout</a>)}</div> : <p className="mt-3 text-sm text-slate-600">No hosted checkout link configured. Contact your instructor for payment instructions.</p>}</SectionCard>}
 <SectionCard title="Price and plan history" icon="history"><ul className="mt-3 space-y-3 text-sm">{row.history.map(h => <li key={h.id}><strong className="inline-block first-letter:uppercase">{h.action.replaceAll('_',' ')}</strong> · {new Date(h.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</li>)}</ul>{!row.history.length && <p className="mt-3 text-sm text-slate-600">No price or plan changes recorded.</p>}</SectionCard>
 </>} </> : null}
 </PaymentShell>
}
function RecordStage({ obligation, busy, onRecord }: { obligation: Obligation; busy: boolean; onRecord: (request: string, status: 'recorded' | 'awaiting_provider', note: string) => Promise<void> }) {
 const [note, setNote] = useState(''), [status, setStatus] = useState<'recorded' | 'awaiting_provider'>('recorded'), [request, setRequest] = useState(() => crypto.randomUUID())
 // A retry uses the same key until the payload changes; network loss cannot duplicate it.
 return <form onSubmit={e => { e.preventDefault(); void onRecord(request, status, note) }} className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
 <label className="flex flex-col gap-1 text-sm">Deep Goal record<select aria-label={`Record status for ${obligation.name}`} value={status} onChange={e => { setStatus(e.target.value as typeof status); setRequest(crypto.randomUUID()) }} className="h-11 rounded-lg border border-slate-300 bg-white px-2"><option value="recorded">Recorded in Deep Goal</option><option value="awaiting_provider">Awaiting provider confirmation</option></select></label>
 <Input label={`Note for ${obligation.name}`} value={note} maxLength={500} onChange={e => { setNote(e.target.value); setRequest(crypto.randomUUID()) }} /><Button type="submit" variant="secondary" disabled={busy}>Save instructor record</Button><p className="text-xs text-slate-500">This records the full stage amount for follow-up. It does not confirm provider settlement.</p></form>
}
