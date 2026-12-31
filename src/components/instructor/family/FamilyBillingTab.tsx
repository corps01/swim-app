import { useStudentWords } from '../../../contexts/useStudentWords'
import { useLoaded } from '../../../hooks/useLoaded'
import { fetchFamilyBilling, type FamilyRecord } from '../../../lib/api/families'
import { billingEnrollmentPath, INSTRUCTOR_PAYMENTS_PATH } from '../../../lib/appNavigation'
import { effectiveCurrency, effectivePrice, money } from '../../../lib/billing'
import { formatAppError } from '../../../lib/errors'
import { billingStateLabel, instantLabel } from '../../../lib/scheduleText'
import { AlertMessage, SectionCard } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonRows } from '../../ui/LoadingSkeleton'
import { FamilyBalances } from './FamilyBalances'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export function FamilyBillingTab({ family, onNavigate }: { family: FamilyRecord; onNavigate: (path: string) => void }) {
  const words = useStudentWords()
  const { data, error, reload } = useLoaded(family.id, () => fetchFamilyBilling(family.id), true)
  if (error) return <div className="grid justify-items-start gap-2"><AlertMessage>{formatAppError(error)}</AlertMessage><ActionButton variant="secondary" onClick={reload}>Retry</ActionButton></div>
  if (!data) return <SkeletonRows label="Loading billing" count={4} />
  const receipts = data.payments.filter(payment => payment.receipt_number)
  return <div className="grid min-w-0 gap-6">
    <SectionCard title="Balances" icon="account_balance"><FamilyBalances {...data} /></SectionCard>
    <SectionCard title={`${words.One} billing`} icon="receipt_long">
      {!data.plans.length ? <p className="text-sm text-slate-600">No enrollments to bill.</p> : <ul className="flat-list">{data.plans.map(row => <li key={row.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-44 break-words text-sm"><p className="font-semibold text-slate-900">{row.studentName}</p><p>{row.courseName}{row.enrollmentStatus === 'inactive' && ' · Ended'}</p>
          <p className="text-slate-600">{money(effectivePrice(row), effectiveCurrency(row))} per Session · {row.plans.length === 1 ? '1 plan' : `${row.plans.length} plans`}</p></div>
        <ActionButton variant="secondary" size="sm" aria-label={`Open billing: ${row.studentName}, ${row.courseName}`} onClick={() => onNavigate(billingEnrollmentPath(row.id, true))}>Open billing</ActionButton>
      </li>)}</ul>}
    </SectionCard>
    <SectionCard title="Online payments" icon="payments" count={receipts.length}>
      {!receipts.length ? <p className="text-sm text-slate-600">No online payments.</p> : <ul className="flat-list">{receipts.map(payment => <li key={payment.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-44 break-words text-sm"><p className="font-semibold tabular-nums text-slate-900">{money(Number(payment.gross_amount), 'USD')}{Number(payment.refunded_amount) > 0 && ` · ${money(Number(payment.refunded_amount), 'USD')} refunded`}</p>
          <p>{payment.snapshot?.swimmer} · {payment.snapshot?.course}</p><p className="text-slate-600">{payment.paid_at && `${day(payment.paid_at)} · `}{payment.receipt_number}</p></div>
        <ActionButton variant="secondary" size="sm" aria-label={`View receipt ${payment.receipt_number}`} onClick={() => onNavigate(`${INSTRUCTOR_PAYMENTS_PATH}?receipt=${payment.id}`)}>View receipt</ActionButton>
      </li>)}</ul>}
    </SectionCard>
    {data.outcomes.length > 0 && <SectionCard title="Credits, fees and refunds" icon="undo"><ul className="flat-list">{data.outcomes.map(row => <li key={row.id} className="min-w-0 break-words text-sm">
      <p className="font-semibold text-slate-900">{billingStateLabel(row)}</p><p>{row.student} · {row.course}</p><p className="text-slate-600">{instantLabel(row.starts_at, row.timezone)}</p></li>)}</ul></SectionCard>}
  </div>
}
