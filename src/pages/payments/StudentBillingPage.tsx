import { useStudentWords } from '../../contexts/useStudentWords'
import { timeZoneLabel } from '../../lib/timeZone/calendar'
import { PAYMENTS_DEMO } from '../../lib/paymentMode'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useEffect, useState } from 'react'
import { PaymentShell } from './PaymentShell'
import { AlertMessage, EmptyState, Input, SectionCard, StatusBadge } from '../../components/ui'
import { useBillingWorkspace } from '../../hooks/useBillingWorkspace'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { useLoaded } from '../../hooks/useLoaded'
import { CancelledSessionNote } from '../../components/payments/CancelledSessionNote'
import { fetchSessionOutcomes } from '../../lib/api/schedule'
import { cancelledSession } from '../../lib/sessionBilling'
import { billingEnrollmentPath, INSTRUCTOR_PAYMENTS_PATH, PARENT_PAYMENTS_PATH } from '../../lib/appNavigation'
import { attachReceipt, recordPayment, saveStudentPrice } from '../../lib/api/billing'
import { SessionOutcomes } from '../../components/payments/SessionOutcomes'
import { ReceiptActions } from '../../components/payments/ReceiptActions'
import { getCoursePaymentMethods } from '../../lib/api/profile'
import { checkoutLink, paymentProviders } from '../../lib/paymentLinks'
import { effectiveCurrency, effectivePrice, allRecorded, familyPaymentStatus, money, providerLabel, recordedLabel, type Obligation } from '../../lib/billing'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'

const historyLabels: Record<string, string> = { session_outcome: 'Fee, credit or refund added', review_settled: 'Refund or credit closed', enrollment_retired: 'Enrollment ended' }

export function StudentBillingPage({ id }: { id: string }) {
 const words = useStudentWords()
 const { row, loading, error, reload } = useBillingWorkspace(id), { isInstructor } = useAuth(), { navigate } = useAppPath()
 const [price, setPrice] = useState(''), [currency, setCurrency] = useState('USD'), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [notice, setNotice] = useState('')
 const [links, setLinks] = useState<{ label: string; url: string }[]>([]), [linkError, setLinkError] = useState(''), [linkAttempt, setLinkAttempt] = useState(0)
 // SessionOutcomes below reports a failed load, so this only adds the note when it can.
 const { data: outcomes = [] } = useLoaded(row?.childId ?? null, () => fetchSessionOutcomes({ childId: row?.childId }))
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
 return <PaymentShell title={`${words.One} pricing & payments`}>
 {loading && !row ? <SkeletonRows label={`Loading ${words.one} billing`} count={4} /> : null}
 {!loading || row ? <>
 {error ? <><AlertMessage>{isInstructor ? error : parentErrorMessage(error)}</AlertMessage><Button onClick={reload}>Retry</Button></> : !row ? <EmptyState title="Payment relationship unavailable" description={`It may belong to another account. Return to Payments to choose from your ${words.many}.`} action={<Button onClick={() => navigate(isInstructor ? INSTRUCTOR_PAYMENTS_PATH : PARENT_PAYMENTS_PATH)}>Open Payments</Button>} /> : <>
 <SectionCard title={row.studentName} icon="person" description={`${row.courseName} · ${timeZoneLabel(row.timezone)}`}>{row.enrollmentStatus === 'inactive' && <p className="mt-3 text-sm text-slate-500">Inactive enrollment · payment history retained</p>}<div className="mt-4 grid gap-3 sm:grid-cols-2"><p>Course price per Session<br /><strong>{money(row.basePrice, row.baseCurrency)}</strong></p><p>{words.One} price per Session<br /><strong>{money(effectivePrice(row), effectiveCurrency(row))}</strong></p></div><p className="mt-3 text-sm text-slate-600">{row.pricing?.amount != null ? `${words.One} override · ${row.pricing.note || 'No reason added'}` : 'Uses the course price.'}</p></SectionCard>
 {problem && <AlertMessage>{isInstructor ? problem : parentErrorMessage(problem)}</AlertMessage>}{notice && <p role="status" className="text-sm text-sky-800">{notice}</p>}
 {isInstructor && row.enrollmentStatus !== 'inactive' && <SectionCard title={`${words.One}-specific price`} icon="edit" description="Leave blank for the Course price. Changes apply to future, untouched invoices only.">
 <form className="mt-4 flex flex-col gap-4" onSubmit={e => { e.preventDefault(); void run(() => saveStudentPrice(id, price === '' ? null : Number(price), currency, note, row.pricing?.revision ?? 0), `${words.One} price saved. Historical invoices retained.`) }}>
 <div className="grid gap-3 sm:grid-cols-2"><Input label={`${words.One} price per Session (optional)`} type="number" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)} /><label className="flex flex-col gap-2 text-sm font-semibold">Override currency<select value={currency} onChange={e => setCurrency(e.target.value)} className="h-12 rounded-lg border border-slate-300 bg-white px-3">{['USD','EUR','GBP'].map(c => <option key={c}>{c}</option>)}</select></label></div>
 <Input label="Reason or note (optional)" maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="Scholarship, discount, sponsored amount…" />
 <Button type="submit" disabled={busy}>{busy ? 'Saving…' : `Save ${words.one} price`}</Button></form>
 </SectionCard>}
 <SectionCard title="Session plans" icon="event" description={isInstructor ? 'No automatic charges are made.' : 'Pay your instructor directly for these amounts. No automatic charges are made.'}>
 {isInstructor && row.enrollmentStatus !== 'inactive' && <Button className="mt-3" variant="secondary" onClick={() => navigate(billingEnrollmentPath(id, true, 'plan'))}>Configure payment plan</Button>}
 {!row.plans.length ? <p className="mt-3 text-sm text-slate-600">No plan issued yet. {isInstructor ? '' : 'Your instructor can set one up.'}</p> : row.plans.map(p => { const cancelled = cancelledSession(outcomes, row.courseId, p.session_date); return <div key={p.id} className="flat-row mt-4">
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Session on {formatDateOnlyForDisplay(p.session_date)}</h3>{(p.obligations.length > 0 || p.stages.length > 0) && <Button variant="secondary" onClick={() => navigate(billingEnrollmentPath(id, isInstructor, 'documents', { plan: p.id }))}>Invoice & receipt downloads</Button>}{/* Editing a plan that only holds a fee would add the Session price to it. */ isInstructor && row.enrollmentStatus !== 'inactive' && p.stages.length > 0 && <Button variant="ghost" onClick={() => navigate(billingEnrollmentPath(id, true, 'plan', { session: p.session_date }))}>Edit plan</Button>}</div>
 {cancelled && <CancelledSessionNote outcome={cancelled} billed={p.stages.length > 0 && !allRecorded(p.obligations)}/>}
 <p className="mt-2 text-xs text-slate-500">Saved invoice total {money(p.obligations.reduce((n, o) => n + Number(o.amount), 0), p.obligations[0]?.currency ?? effectiveCurrency(row))}.</p>
 <div className="mt-3 divide-y divide-slate-100">{p.obligations.map(o => <div key={o.id} className="flex flex-col gap-3 py-4"><div className="flex flex-wrap justify-between gap-2"><div><strong>{o.name} · {money(o.amount, o.currency)}</strong><p className="mt-1 text-sm text-slate-600">Due {formatDateOnlyForDisplay(o.due_date)}</p></div><div className="flex flex-col items-start gap-2">{isInstructor ? <><StatusBadge tone="neutral">{recordedLabel(o)}</StatusBadge><StatusBadge tone="neutral">{providerLabel(o)}</StatusBadge></> : <FamilyStatus obligation={o} timezone={row.timezone}/>}</div></div>
 {o.records.map(r => <p key={r.id} className="text-xs text-slate-500">{formatDateOnlyForDisplay(r.created_at.slice(0,10))} · {r.status === 'recorded' ? 'Instructor recorded' : 'Awaiting provider'}{r.note ? ` · ${r.note}` : ''}</p>)}
 {o.events.map(v => <p key={v.id} className="break-words text-xs text-slate-500">{v.provider} · {v.status} · {v.reference} · {money(v.amount, v.currency)} · confirmed {v.verified_at ? new Date(v.verified_at).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'pending'}</p>)}
 {isInstructor && <RecordStage obligation={o} busy={busy} onRecord={(request, status, memo) => run(() => recordPayment(o.id, request, status, memo), 'Instructor record saved. Provider status is unchanged.')} />}
 <div className="grid gap-2">{o.receipts.map(r => <ReceiptActions key={r.id} receipt={r} disabled={busy}/>)}</div>
 {isInstructor && <label className="flex flex-col gap-2 text-sm font-semibold">Attach provider receipt (private)<input type="file" disabled={busy} accept="application/pdf,image/png,image/jpeg" onChange={e => { const f = e.target.files?.[0]; if (f) void run(() => attachReceipt(id, o.id, f), 'Private receipt attached. This does not confirm provider payment.'); e.target.value = '' }} className="max-w-full text-sm" /><span className="text-xs font-normal text-slate-500">PDF, PNG or JPG, up to 10 MB. An attachment alone does not verify a payment.</span></label>}
 </div>)}</div></div> })}
 </SectionCard>
 {!PAYMENTS_DEMO && <SectionCard title="External checkout" icon="open_in_new" description="The provider handles payment details. Returning to Deep Goal does not mark a payment as complete.">{linkError ? <><AlertMessage>{isInstructor ? linkError : parentErrorMessage(linkError)}</AlertMessage><Button onClick={() => { setLinkError(''); setLinkAttempt(n => n + 1) }}>Retry payment links</Button></> : links.length ? <div className="mt-3 flex flex-wrap gap-3">{links.map(l => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 font-semibold text-sky-800">Open {l.label} checkout</a>)}</div> : <p className="mt-3 text-sm text-slate-600">No hosted checkout link configured. Contact your instructor for payment instructions.</p>}</SectionCard>}
 <SectionCard title="Price and plan history" icon="history"><ul className="mt-3 space-y-3 text-sm">{row.history.map(h => <li key={h.id}><strong className="inline-block first-letter:uppercase">{historyLabels[h.action] ?? h.action.replaceAll('_',' ')}</strong> · {new Date(h.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</li>)}</ul>{!row.history.length && <p className="mt-3 text-sm text-slate-600">No price or plan changes recorded.</p>}</SectionCard>
 <SessionOutcomes childId={row.childId} courseId={row.courseId}/>
 </>} </> : null}
 </PaymentShell>
}
function FamilyStatus({ obligation, timezone }: { obligation: Obligation; timezone: string }) {
 const status = familyPaymentStatus(obligation, timezone)
 return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
}
function RecordStage({ obligation, busy, onRecord }: { obligation: Obligation; busy: boolean; onRecord: (request: string, status: 'recorded' | 'awaiting_provider', note: string) => Promise<void> }) {
 const [note, setNote] = useState(''), [status, setStatus] = useState<'recorded' | 'awaiting_provider'>('recorded'), [request, setRequest] = useState(() => crypto.randomUUID())
 // A retry uses the same key until the payload changes; network loss cannot duplicate it.
 return <form onSubmit={e => { e.preventDefault(); void onRecord(request, status, note) }} className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
 <label className="flex flex-col gap-1 text-sm">Deep Goal record<select aria-label={`Record status for ${obligation.name}`} value={status} onChange={e => { setStatus(e.target.value as typeof status); setRequest(crypto.randomUUID()) }} className="h-11 rounded-lg border border-slate-300 bg-white px-2"><option value="recorded">Recorded in Deep Goal</option><option value="awaiting_provider">Awaiting provider confirmation</option></select></label>
 <Input label={`Note for ${obligation.name}`} value={note} maxLength={500} onChange={e => { setNote(e.target.value); setRequest(crypto.randomUUID()) }} /><Button type="submit" variant="secondary" disabled={busy}>Save instructor record</Button><p className="text-xs text-slate-500">Records the full stage amount. It does not confirm the provider was paid.</p></form>
}
