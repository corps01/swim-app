import { useStudentWords } from '../../contexts/useStudentWords'
import { timeZoneLabel } from '../../lib/timeZone/calendar'
import { BookingLedger } from '../../components/payments/BookingLedger'
import { AlertMessage, EmptyState, MaterialIcon, ProfileAvatar } from '../../components/ui'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useAppPath } from '../../hooks/useAppPath'
import { BillingReviewLink } from '../../components/payments/BillingReviewLink'
import { PaymentProviderList } from '../../components/payments/PaymentProviderList'
import { billingEnrollmentPath, instructorEditCoursePath,
  INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENT_REPORTS_PATH } from '../../lib/appNavigation'
import { effectiveCurrency, effectivePrice, money, type BillingWorkspace } from '../../lib/billing'
import { CoursePaymentWorkspace } from './CoursePaymentWorkspace'

type Totals = Map<string, { expected: number; confirmed: number; recorded: number }>
interface Props {
  instructorId: string
  rows: BillingWorkspace[]
  totals: Totals
  loading: boolean
  error?: string | null
  reload: () => void
}

function SessionPlans({ totals, loading, error, reload }: Pick<Props,'totals'|'loading'|'error'|'reload'>) {
  const words = useStudentWords()
  return <section className="grid min-w-0 content-start gap-4 rounded-2xl bg-aqua-mist p-4 sm:p-5 text-sm">
    <h2 className="text-xl font-bold tracking-tight">Session plans</h2>
    {loading ? <SkeletonRows count={3} label="Loading Session totals"/> : error ?
      <><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={reload}>Retry billing</Button></> :
      !totals.size ? <EmptyState icon="receipt_long" title="No Session plans yet" description={`Open ${words.One} billing to set up a plan.`}
        action={<Button onClick={() => document.getElementById('studio-billing-heading')?.scrollIntoView()}>Open {words.One} billing</Button>} /> :
      [...totals].map(([currency,t])=><div key={currency}>
        <p className="mb-2 text-xs font-semibold text-slate-600">{currency}</p>
        <dl className="grid gap-3 tabular-nums">
          {[['Expected total',t.expected],['Recorded by instructor',t.recorded],['Provider confirmed',t.confirmed],['Not yet confirmed',t.expected-t.confirmed],['Not recorded as paid',t.expected-t.recorded]].map(([label,value],i)=>
            <div key={label} className={'flex flex-wrap items-center justify-between gap-1 '+(i===3?'border-t border-sky-200 pt-3 font-bold':'')}>
              <dt>{label}</dt><dd className={'font-bold '+(i===3?'rounded-full px-2 py-1 '+(value?'bg-amber-100 text-amber-950':'bg-emerald-100 text-emerald-900'):'')}>{money(Number(value)/100,currency)}</dd>
            </div>)}
        </dl>
      </div>)}
    <p className="text-xs leading-relaxed text-slate-600">Recorded and confirmed amounts can overlap.</p>
  </section>
}

export function InstructorPaymentCenter({instructorId, rows, totals, loading, error, reload}: Props) {
  const words = useStudentWords()
  const { navigate } = useAppPath()
  return <div className="mx-auto grid w-full min-w-0 max-w-7xl grid-cols-1 gap-8 overflow-x-hidden bg-surface break-words font-sans text-ocean-navy sm:gap-10">
    <section className="grid min-w-0 gap-3"><PaymentProviderList/><BillingReviewLink/></section>
    <BookingLedger onRefresh={reload} plansLoading={loading} plans={<SessionPlans totals={totals} loading={loading} error={error} reload={reload}/>}>
    <section className="loaded-content grid min-w-0 gap-6" aria-labelledby="studio-billing-heading">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-t border-border pt-6">
        <h2 id="studio-billing-heading" className="scroll-mt-24 text-2xl font-bold tracking-tight">{words.One} billing</h2>
        <div className="flex min-w-0 flex-wrap items-start gap-2">
          <Button variant="secondary" leadingIcon={<MaterialIcon name="assessment" size={18}/>} onClick={()=>navigate(INSTRUCTOR_PAYMENT_REPORTS_PATH)}>Payment reports</Button>
          <Button className="whitespace-normal" variant="secondary" leadingIcon={<MaterialIcon name="receipt_long" size={18}/>} onClick={()=>navigate(INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH)}>Edit invoice &amp; receipt design</Button>
          <Button className="whitespace-normal" variant="secondary" leadingIcon={<MaterialIcon name="settings" size={18}/>} onClick={()=>navigate(INSTRUCTOR_PAYMENT_SETTINGS_PATH)}>Payment setup</Button>
        </div>
      </div>
      <CoursePaymentWorkspace instructorId={instructorId} rows={loading||error?undefined:rows} navigate={navigate}/>
      <section className="min-w-0 border-t border-border pt-6">
        <h3 className="text-xl font-bold tracking-tight">{words.One} pricing &amp; payment plans</h3>
        <p className="mb-4 text-sm text-slate-600">Prices are per Session. Changes apply to future Sessions only.</p>
        {loading ? <SkeletonRows label={`Loading ${words.one} pricing`} count={3}/> : error ?
          <Button variant="secondary" onClick={reload}>Retry {words.one} pricing</Button> : !rows.length ?
          <p className="text-sm">Enroll {words.many} to set individual pricing.</p> :
          <div className="stagger divide-y divide-slate-200">{rows.map(r=><article key={r.id} className="grid min-w-0 items-center gap-4 py-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 items-center gap-3">
              <ProfileAvatar name={r.studentName}/>
              <div className="min-w-0"><h4 className="font-bold">{r.studentName}</h4>
                <p className="text-sm text-slate-600">{r.courseName} · {timeZoneLabel(r.timezone)}</p></div>
            </div>
            <div><dl className="grid grid-cols-2 gap-2 text-xs text-slate-600">
              <div><dt>Course price</dt><dd className="text-base font-bold text-ocean-navy">{money(r.basePrice,r.baseCurrency)}</dd></div>
              <div><dt>{words.One} price</dt><dd className="text-base font-bold text-secondary">{money(effectivePrice(r),effectiveCurrency(r))}</dd></div>
            </dl><p className="mt-1 text-xs text-slate-500">{r.plans.length ? r.plans.length + (r.plans.length===1?' plan issued':' plans issued') : 'No plan issued'}</p></div>
            <div className="flex min-w-0 flex-wrap items-start gap-2 xl:justify-end"><Button className="whitespace-normal" variant="secondary" onClick={()=>navigate(billingEnrollmentPath(r.id,true))}>{words.One} pricing &amp; payments</Button>
              <Button variant="ghost" aria-label={'Edit course price for '+r.courseName} onClick={()=>navigate(instructorEditCoursePath(r.courseId,{from:'payments',tab:'payment'}))}>Edit course price</Button>
            </div>
          </article>)}</div>}
      </section>
    </section>
    </BookingLedger>
  </div>
}
