import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useState } from 'react'
import { PaymentShell } from './PaymentShell'
import { AlertMessage, EmptyState, Input, SectionCard } from '../../components/ui'
import { useBillingWorkspace } from '../../hooks/useBillingWorkspace'
import { useAppPath } from '../../hooks/useAppPath'
import { billingEnrollmentPath } from '../../lib/appNavigation'
import { defaultStages, effectiveCurrency, effectivePrice, money, validateStages, type PaymentStage, type StagePreview } from '../../lib/billing'
import { previewPaymentPlan, savePaymentPlan } from '../../lib/api/billing'
import { formatAppError } from '../../lib/errors'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { DecimalValueInput } from '../../components/payments/DecimalValueInput'
export function PaymentPlanPage({ id }: { id: string }) {
 const { row, loading, error, reload } = useBillingWorkspace(id), { navigate, search } = useAppPath()
 const [session, setSession] = useState(new URLSearchParams(search).get('session') ?? ''), [stages, setStages] = useState<PaymentStage[]>(() => (row?.plans.find(p => p.session_date === session)?.stages ?? defaultStages).map(s => ({ ...s }))), [preview, setPreview] = useState<StagePreview[] | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
 const plan = row?.plans.find(p => p.session_date === session)
 const [sourcePlan, setSourcePlan] = useState(plan)
 if (sourcePlan !== plan) {
   setSourcePlan(plan)
   setStages((plan?.stages ?? defaultStages).map(stage => ({ ...stage })))
   setPreview(null)
 }
 function patch(index: number, change: Partial<PaymentStage>) { setStages(current => current.map((s, i) => i === index ? { ...s, ...change } : s)); setPreview(null) }
 async function calculate(save: boolean) {
 if (!row || busy) return
 setProblem(''); setBusy(true)
 try {
 const invalid = validateStages(stages, effectivePrice(row)); if (invalid) throw new Error(invalid)
 const result = await previewPaymentPlan(id, session, stages); setPreview(result)
 if (save) { await savePaymentPlan(id, session, stages, plan?.revision ?? 0); navigate(billingEnrollmentPath(id, true)) }
 } catch (e) { setProblem(formatAppError(e)) } finally { setBusy(false) }
 }
 const field = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3'
 return <PaymentShell title="Configure payment plan">
 {loading ? <SkeletonRows count={3} label="Loading pricing and plans…" /> : error ? <><AlertMessage>{error}</AlertMessage><Button onClick={reload}>Retry</Button></> : !row ? <EmptyState title="Enrollment unavailable" description="Choose a student belonging to one of your Courses." /> : <>
 <SectionCard title={row.studentName} icon="person" description={`${row.courseName} · ${money(effectivePrice(row), effectiveCurrency(row))} per Session`}><p className="mt-3 text-sm text-slate-600">Student-specific plan for one Session. Due dates use {row.timezone}; “first Session” means the first scheduled, non-cancelled Course date on or after enrollment. Existing Courses do not require a plan.</p></SectionCard>
 <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); void calculate(true) }}>
 <SectionCard title="Session and amounts" icon="event"><div className="mt-3 grid gap-4 sm:grid-cols-2"><Input label="Session being billed" type="date" value={session} required onChange={e => { setSession(e.target.value); setPreview(null) }} /><label className="flex flex-col gap-2 text-sm font-semibold">Stage amount type<select className={field} value={stages[0]?.kind ?? 'percent'} onChange={e => { setStages(s => s.map(v => ({ ...v, kind: e.target.value as 'percent' | 'fixed' }))); setPreview(null) }}><option value="percent">Percentage of effective amount</option><option value="fixed">Fixed amount</option></select></label></div><p className="mt-3 text-sm text-slate-600">Historical or recorded Session invoices cannot be replaced. Price changes refresh only future, untouched invoices. If a future fixed plan blocks a price change, first convert that plan to percentages, save the new price, then restore fixed stages that total the new amount.</p></SectionCard>
 {stages.map((s, i) => <SectionCard key={i} title={`Stage ${i + 1}`} icon="format_list_numbered"><div className="mt-3 grid gap-3 sm:grid-cols-2"><Input label={`Stage ${i + 1} name`} value={s.name} required maxLength={100} onChange={e => patch(i, { name: e.target.value })} /><label className="flex flex-col gap-2 text-sm font-semibold">{s.kind === 'percent' ? `Stage ${i + 1} percentage` : `Stage ${i + 1} amount (${effectiveCurrency(row)})`}<DecimalValueInput id={`billing-stage-${i}`} value={s.value} required onChange={value => patch(i, { value })} className={field} /></label><label className="flex flex-col gap-2 text-sm font-semibold">Due rule<select className={field} value={s.dueRule} onChange={e => patch(i, { dueRule: e.target.value as PaymentStage['dueRule'], daysBefore: e.target.value === 'enrollment' ? 0 : s.daysBefore })}><option value="enrollment">At enrollment</option><option value="first_session">Before first Session</option><option value="selected_session">Before selected Session</option></select></label>{s.dueRule !== 'enrollment' && <Input label={`Stage ${i + 1} days before Session`} type="number" min="0" max="365" step="1" value={s.daysBefore} onChange={e => patch(i, { daysBefore: Number(e.target.value) })} />}</div><div className="-mx-3 mt-3 flex flex-wrap justify-between gap-2"><Button type="button" variant="ghost" disabled={i === 0} onClick={() => { const next = [...stages]; [next[i-1],next[i]] = [next[i],next[i-1]]; setStages(next); setPreview(null) }}>Move earlier</Button><Button type="button" variant="ghost" disabled={stages.length === 1} onClick={() => { setStages(current => current.filter((_, n) => n !== i)); setPreview(null) }}>Remove stage</Button></div></SectionCard>)}
 <Button type="button" variant="secondary" disabled={stages.length >= 12} onClick={() => { setStages(s => [...s, { name: `Stage ${s.length + 1}`, kind: s[0]?.kind ?? 'percent', value: 0, dueRule: 'selected_session', daysBefore: 0 }]); setPreview(null) }}>Add stage</Button>
 {problem && <AlertMessage>{problem}</AlertMessage>}
 <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap"><Button type="button" variant="secondary" disabled={busy || !session} onClick={() => void calculate(false)}>{busy ? 'Calculating…' : 'Preview amounts & due dates'}</Button><Button type="submit" disabled={busy || !session}>Save payment plan</Button></div>
 {preview && <SectionCard title="Planned stages" icon="receipt_long"><ol className="mt-3 space-y-3">{preview.map(s => <li key={s.position} className="rounded-xl bg-slate-50 p-3"><strong>{s.position}. {s.name} · {money(s.amount, s.currency)}</strong><p className="text-sm text-slate-600">Due {formatDateOnlyForDisplay(s.due_date)} · Scheduled / expected</p></li>)}</ol><p className="mt-3 text-xs text-slate-500">This plan schedules expected amounts. It does not authorize a charge or confirm a payment.</p></SectionCard>}
 </form></>}
 </PaymentShell>
}
