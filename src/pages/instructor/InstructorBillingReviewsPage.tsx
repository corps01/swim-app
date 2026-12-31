import { useStudentWords } from '../../contexts/useStudentWords'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PaymentShell } from '../payments/PaymentShell'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchOpenBilling } from '../../lib/api/billing'
import { fetchSessionOutcomes, settleBillingReview, type SessionOutcome } from '../../lib/api/schedule'
import { fetchRefundPayments, sendSessionRefund, type RefundPayment } from '../../lib/api/refunds'
import { providerName } from '../../lib/api/checkout'
import { billingEnrollmentPath, INSTRUCTOR_BILLING_REVIEWS_PATH } from '../../lib/appNavigation'
import { amountLabel, billingStateLabel, instantLabel } from '../../lib/scheduleText'
import { billingStates, isUnusedCredit, outcomeReason } from '../../lib/sessionBilling'
import { AlertMessage, EmptyState, StatusBadge } from '../../components/ui'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { TextArea } from '../../components/ui/TextArea'
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs'
import { formatAppError } from '../../lib/errors'

const views = [{ id: 'open', label: 'Open' }, { id: 'history', label: 'History' }] as const
const closed = ['refunded', 'settled', 'recorded', 'voided']

/** What still has to happen, in one or two sentences. */
function nextStep(o: SessionOutcome, payment?: RefundPayment) {
  const bill = o.billing!, money = amountLabel(bill.amount, bill.currency), provider = payment && providerName(payment.provider)
  if (bill.kind === 'review' && o.rebooked_at) return 'The family left this paid course and came back. Decide whether any of the payment should be returned, then mark it handled.'
  if (bill.kind === 'refund' && bill.state === 'needs_review' && !bill.before_review && (o.corrected_at || o.rebooked_at)) return `Deep Goal could not confirm whether the ${money} refund was sent. Check the payment in ${provider ?? 'the provider'}, then mark it handled.`
  if (bill.state === 'needs_review' && (o.corrected_at || o.rebooked_at)) return bill.kind === 'refund' ? `The ${money} refund was already sent. Collect it back or let it stand, then mark it handled.`
    : bill.kind === 'credit' ? `The ${money} credit was already used. Add it back to a bill or let it stand, then mark it handled.` : `The ${money} fee was already paid. Return it or let it stand, then mark it handled.`
  if (bill.state === 'ready') return `The course policy gives ${o.student} a ${money} refund. It has not been sent.`
  if (bill.state === 'sending') return `${provider ?? 'The provider'} has not confirmed this refund yet. Checking it never sends a second one.`
  if (bill.state === 'failed') return 'Send it again, or return the money another way and mark it handled.'
  if (bill.kind === 'fee') return bill.note ? `This ${money} fee was already paid.` : `Bill the ${money} fee yourself. It could not be added to the payment records.`
  if (bill.kind === 'refund') return payment ? `Return ${money} in your ${provider} account, then mark it handled.` : `No online payment covers this ${money} refund. Return it the way it was paid, then mark it handled.`
  if (bill.kind === 'credit') return `The course policy gives a ${money} credit, but no payment was found. Give the credit yourself or let it go, then mark it handled.`
  return 'The course policy leaves this one to you. Decide on a credit, fee or refund, then mark it handled.'
}

function ReviewRow({ outcome: o, payment, onChange }: { outcome: SessionOutcome; payment?: RefundPayment; onChange: (outcome: SessionOutcome) => void }) {
  const words = useStudentWords()
  const { navigate } = useAppPath()
  const [step, setStep] = useState<'refund' | 'note' | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  const working = useRef(false), bill = o.billing!, [tone, label] = billingStates[bill.state]
  const money = amountLabel(bill.amount, bill.currency), provider = payment ? providerName(payment.provider) : 'the provider'
  const canSend = bill.kind === 'refund' && !!payment && ['ready', 'failed'].includes(bill.state)
  const usable = bill.kind === 'credit' && bill.state === 'recorded'
  async function run(action: () => Promise<{ outcome: SessionOutcome; problem?: string }>) {
    if (working.current) return
    working.current = true; setBusy(true); setProblem('')
    try {
      const result = await action()
      setProblem(result.problem ?? ''); setStep(null); onChange(result.outcome)
    } catch (e) { setProblem(formatAppError(e)) } finally { working.current = false; setBusy(false) }
  }
  const send = () => run(() => sendSessionRefund(o))
  return <li className="grid gap-3" aria-busy={busy}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="break-words font-bold">{o.student}</h2>
        <p className="text-sm text-slate-600">{o.course} · {instantLabel(o.starts_at, o.timezone)}</p>
        <p className="text-sm text-slate-600">{outcomeReason(o)}{o.reason && `: “${o.reason}”`}</p>
      </div>
      <StatusBadge tone={tone}>{label}</StatusBadge>
    </div>
    {closed.includes(bill.state) ? <div role="status" className="text-sm">
      <p className="font-semibold">{billingStateLabel(o)}{bill.state === 'refunded' && payment && `, confirmed by ${provider}`}</p>
      {bill.note && <p className="break-words text-slate-600">{bill.note}</p>}
    </div> : <div className="text-sm">
      <p>{nextStep(o, payment)}</p>
      {bill.note && <p className="mt-1 break-words text-slate-600">{bill.note}</p>}
      {payment && <p className="mt-1 text-slate-600">Paid {amountLabel(payment.gross_amount, 'USD')} with {provider} · Receipt {payment.receipt_number}{payment.refunded_amount > 0 && ` · ${amountLabel(payment.refunded_amount, 'USD')} already returned`}</p>}
    </div>}
    {problem && <AlertMessage>{problem}</AlertMessage>}
    {step === 'refund' && canSend ? <div className="grid gap-3 rounded-xl bg-slate-100 p-4 text-sm" role="group" aria-label="Confirm refund">
      <p className="font-semibold">Return {money} to {o.student}’s family through {provider}? This can’t be undone.</p>
      <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => void send()}>{busy ? 'Sending…' : `Refund ${money}`}</Button><Button variant="ghost" disabled={busy} onClick={() => setStep(null)}>Not now</Button></div>
    </div> : step === 'note' ? <form className="grid gap-3 rounded-xl bg-slate-100 p-4" onSubmit={e => { e.preventDefault(); void run(async () => ({ outcome: await settleBillingReview(bill.id, note) })) }}>
      <TextArea label={usable ? 'Which bill was it used on? The family can see this note.' : 'How was this handled? The family can see this note.'} required maxLength={500} rows={3} value={note} onChange={e => setNote(e.target.value)}/>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy || !note.trim()}>{busy ? 'Saving…' : usable ? 'Mark as used' : 'Mark handled'}</Button><Button variant="ghost" disabled={busy} onClick={() => setStep(null)}>Not now</Button></div>
    </form> : <div className="flex flex-wrap gap-2">
      {canSend && <Button onClick={() => setStep('refund')}>{bill.state === 'failed' ? `Send ${money} again` : `Send ${money} refund`}</Button>}
      {bill.state === 'sending' && <Button disabled={busy} onClick={() => void send()}>{busy ? 'Checking…' : 'Check refund'}</Button>}
      {['needs_review', 'ready', 'failed'].includes(bill.state) && <Button variant="secondary" onClick={() => setStep('note')}>Mark handled</Button>}
      {usable && <Button variant="secondary" onClick={() => setStep('note')}>Mark as used</Button>}
      <Button variant="ghost" className={closed.includes(bill.state) && !usable ? '-ml-3' : undefined} onClick={() => navigate(billingEnrollmentPath(bill.enrollment_id, true))}>{words.One} billing</Button>
    </div>}
  </li>
}

export default function InstructorBillingReviewsPage() {
  const { search, replace } = useAppPath()
  const view = new URLSearchParams(search).get('view') === 'history' ? 'history' : 'open'
  const [rows, setRows] = useState<SessionOutcome[]>(), [payments, setPayments] = useState<Record<string, RefundPayment>>({}), [error, setError] = useState(''), [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(view)
  if (loaded !== view) { setLoaded(view); setRows(undefined); setError('') }
  useEffect(() => {
    let current = true
    const load = async () => {
      const list = view === 'open' ? await fetchOpenBilling() : (await fetchSessionOutcomes()).filter(o => o.billing && closed.includes(o.billing.state) && !isUnusedCredit(o))
      const found = await fetchRefundPayments([...new Set(list.flatMap(o => o.billing?.payment_id ?? []))])
      if (current) { setPayments(found); setRows(list); setError('') }
    }
    load().catch(e => { if (current) setError(formatAppError(e)) })
    return () => { current = false }
  }, [view, attempt])
  // A finished item stays in place with its result until the list is opened again.
  const change = useCallback((next: SessionOutcome) => setRows(list => list?.map(o => o.id === next.id ? next : o)), [])
  return <PaymentShell title="Session refunds and reviews">
    <WorkspaceTabs id="reviews" label="Refunds and reviews" items={views} active={view} className="w-full max-w-sm grid-cols-2"
      onSelect={id => replace(id === 'open' ? INSTRUCTOR_BILLING_REVIEWS_PATH : `${INSTRUCTOR_BILLING_REVIEWS_PATH}?view=history`)}/>
    <div id="reviews-panel" role="tabpanel" aria-labelledby={`reviews-${view}`} className="max-w-3xl">
      {error ? <div className="grid justify-items-start gap-2"><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={() => { setError(''); setRows(undefined); setAttempt(n => n + 1) }}>Try again</Button></div>
        : !rows ? <SkeletonRows label="Loading refunds and reviews" count={3}/>
          : !rows.length ? <EmptyState icon="task_alt" title={view === 'open' ? 'Nothing to review' : 'No history yet'}
            description={view === 'open' ? 'Refunds to send, unused credits and decisions from cancelled or missed Sessions appear here.' : 'Used credits, fees and finished refunds from Sessions appear here.'}/>
            : <ul className="flat-list">{rows.map(o => <ReviewRow key={o.id} outcome={o} payment={o.billing?.payment_id ? payments[o.billing.payment_id] : undefined} onChange={change}/>)}</ul>}
    </div>
  </PaymentShell>
}
