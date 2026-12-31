import { useStudentWords } from '../../contexts/useStudentWords'
import { timeZoneLabel } from '../../lib/timeZone/calendar'
import { SessionOutcomes } from '../../components/payments/SessionOutcomes'
import { BookingLedger } from '../../components/payments/BookingLedger'
import { AlertMessage, ProfileAvatar } from '../../components/ui'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useAppPath } from '../../hooks/useAppPath'
import { billingEnrollmentPath } from '../../lib/appNavigation'
import { effectivePrice, effectiveCurrency, money, type BillingWorkspace } from '../../lib/billing'
import { parentErrorMessage } from '../../lib/errors'

interface Props {
  rows: BillingWorkspace[]
  totals: Map<string, { expected: number; recorded: number; confirmed: number }>
  loading: boolean
  error: string
  reload: () => void
}

export function ParentPaymentCenter({ rows, totals, loading, error, reload }: Props) {
  const words = useStudentWords()
  const { navigate } = useAppPath()
  const plans = <section className="grid min-w-0 content-start gap-4 rounded-xl bg-aqua-mist p-4 text-sm sm:p-5">
    <h2 className="text-xl font-bold tracking-tight">Session plans</h2>
    {loading ? <SkeletonRows label="Loading Session plans" count={3}/> : error ?
      <><AlertMessage>{parentErrorMessage(error)}</AlertMessage><Button variant="secondary" onClick={reload}>Retry plans</Button></> :
      !totals.size ? <p>Your instructor hasn’t issued a Session plan yet.</p> :
      [...totals].map(([currency,t])=><div key={currency}>
        <p className="mb-3 text-xs font-semibold text-slate-600">{currency}</p>
        <dl className="grid gap-3 tabular-nums">
          <div className="flex flex-wrap justify-between gap-1"><dt>Plan total</dt><dd className="font-bold">{money(t.expected/100,currency)}</dd></div>
          <div className="flex flex-wrap justify-between gap-1"><dt>Recorded by instructor</dt><dd className="font-bold">{money(t.recorded/100,currency)}</dd></div>
          <div className="flex flex-wrap justify-between gap-1"><dt>Provider confirmed</dt><dd className="font-bold">{money(t.confirmed/100,currency)}</dd></div>
          <div className="flex flex-wrap items-center justify-between gap-1 border-t border-sky-200 pt-3 font-bold">
            <dt>Not yet confirmed</dt><dd className="rounded-full bg-white px-3 py-1">{money((t.expected-t.confirmed)/100,currency)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-1 font-bold"><dt>Not recorded as paid</dt><dd>{money((t.expected-t.recorded)/100,currency)}</dd></div>
        </dl>
      </div>)}
    {totals.size>0 && !error && !loading && <p className="text-xs leading-relaxed text-slate-600">Pay your instructor directly for these amounts. Instructor records and provider confirmations may overlap. Check your plan before paying again.</p>}
    <a href="#student-plans" onClick={event=>{event.preventDefault();document.getElementById('student-plans')?.scrollIntoView()}}
      className="flex min-h-11 items-center font-bold text-sky-800 underline underline-offset-4">{words.One} plans &amp; documents</a>
  </section>

  return <div className="mx-auto grid w-full min-w-0 max-w-7xl grid-cols-1 gap-8 font-sans text-ocean-navy [overflow-wrap:anywhere] sm:gap-10">
    <BookingLedger plans={plans} plansLoading={loading} onRefresh={reload}>
    <section id="student-plans" className="loaded-content min-w-0 scroll-mt-32 border-t border-border pt-6">
      <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{words.One} plans &amp; documents</h2>
      <p className="mb-4 text-sm text-slate-600">Prices are per Session and apply to future Sessions only.</p>
      {loading ? <SkeletonRows label={`Loading ${words.one} plans`} count={3}/> : error ?
        <Button variant="secondary" onClick={reload}>Retry {words.one} plans</Button> : !rows.length ?
        <p className="text-sm">Your courses will appear here after enrollment.</p> :
        <div className="stagger divide-y divide-slate-200">{rows.map(r=><article key={r.id} className="grid min-w-0 items-center gap-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <div className="flex min-w-0 items-center gap-3">
            <ProfileAvatar name={r.studentName}/>
            <div className="min-w-0"><h3 className="font-bold">{r.studentName}</h3>
              <p className="text-sm text-slate-600">{r.courseName} · {timeZoneLabel(r.timezone)}</p></div>
          </div>
          <div><dl className="grid grid-cols-2 gap-2 text-xs text-slate-600">
            <div><dt>Course price</dt><dd className="text-base font-bold text-ocean-navy">{money(r.basePrice,r.baseCurrency)}</dd></div>
            <div><dt>{words.One} price</dt><dd className="text-base font-bold text-secondary">{money(effectivePrice(r),effectiveCurrency(r))}</dd></div>
          </dl><p className="mt-1 text-xs text-slate-600">{r.plans.length ? r.plans.length + (r.plans.length===1?' plan issued':' plans issued') : 'No plan issued'}</p></div>
          <Button variant="secondary" className="whitespace-normal" onClick={()=>navigate(billingEnrollmentPath(r.id,false))}>View plan &amp; documents</Button>
        </article>)}</div>}
    </section>
    <SessionOutcomes/>
    </BookingLedger>
  </div>
}
