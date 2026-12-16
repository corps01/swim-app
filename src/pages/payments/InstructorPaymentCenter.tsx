import { useEffect, useState } from 'react'
import { BookingLedger } from '../../components/payments/BookingLedger'
import { AlertMessage, MaterialIcon, MoreActions, ProfileAvatar } from '../../components/ui'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useAppPath } from '../../hooks/useAppPath'
import { paypalSeller, type SellerConnection } from '../../lib/api/paypal'
import { billingEnrollmentPath, instructorEditCoursePath, instructorPaymentProviderPath,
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

function Connection() {
  const { navigate } = useAppPath()
  const [seller, setSeller] = useState<SellerConnection>()
  useEffect(() => {
    let current = true
    void paypalSeller('status').then(data => { if (current) setSeller(data) })
      .catch(() => { if (current) setSeller({state:'unavailable'}) })
    return () => { current = false }
  }, [])
  const connected = seller?.state === 'connected'
  const titles: Record<SellerConnection['state'],string> = {
    connected:'PayPal connected', disconnected:'Connect PayPal to receive payments', pending:'Finish PayPal setup',
    restricted:'Review PayPal permissions', setup:'PayPal platform setup required',
    duplicate:'PayPal account already linked', unavailable:'Unable to verify PayPal connection',
  }
  return <section className={'flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ' +
    (connected ? 'border-emerald-100 bg-emerald-50' : seller ? 'border-amber-100 bg-amber-50' : 'border-slate-200 bg-white')}>
    <div className="flex min-w-0 items-center gap-3">
      <MaterialIcon name={connected?'check_circle':'account_balance_wallet'} size={24} className={connected?'text-emerald-700':'text-slate-600'}/>
      <div role="status"><h2 className="font-bold">{seller ? titles[seller.state] : 'Checking PayPal…'}</h2>
        <p className="text-sm text-slate-600">{connected ? 'Sandbox business account ending in ' + seller?.merchantId?.slice(-4) : 'PayPal sandbox · Test payments only'}</p>
      </div>
    </div>
    <Button variant={seller?.state==='disconnected'?'primary':'secondary'} onClick={()=>navigate(instructorPaymentProviderPath('paypal'))}>
      {seller?.state==='disconnected'?'Connect PayPal':'Manage connection'}
    </Button>
  </section>
}

function SessionPlans({ totals, loading, error, reload }: Pick<Props,'totals'|'loading'|'error'|'reload'>) {
  return <section className="grid min-w-0 content-start gap-3 rounded-xl border border-sky-100 bg-[#F0F9FF] p-5 text-sm shadow-sm">
    <h2 className="text-lg font-extrabold">Issued Session plans</h2>
    {loading ? <SkeletonRows count={3} label="Loading Session totals"/> : error ?
      <><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={reload}>Retry billing</Button></> :
      !totals.size ? <p>No Session plans issued yet.</p> :
      [...totals].map(([currency,t])=><div key={currency}>
        <p className="mb-2 text-xs font-semibold text-slate-600">{currency} · Session invoices only</p>
        <dl className="grid gap-3 tabular-nums">
          {[['Expected total',t.expected],['Recorded by instructor',t.recorded],['Provider confirmed',t.confirmed],['Awaiting confirmation',t.expected-t.confirmed]].map(([label,value],i)=>
            <div key={label} className={'flex flex-wrap items-center justify-between gap-1 '+(i===3?'border-t border-sky-200 pt-3 font-bold':'')}>
              <dt>{label}</dt><dd className={'font-bold '+(i===3?'rounded-full px-2 py-1 '+(value?'bg-amber-100 text-amber-950':'bg-emerald-100 text-emerald-900'):'')}>{money(Number(value)/100,currency)}</dd>
            </div>)}
        </dl>
      </div>)}
    <p className="text-xs leading-relaxed text-slate-600">Recorded and confirmed amounts can overlap. Booking payments are tracked separately.</p>
  </section>
}

export function InstructorPaymentCenter({instructorId, rows, totals, loading, error, reload}: Props) {
  const { navigate } = useAppPath()
  return <div className="mx-auto grid w-full min-w-0 max-w-7xl grid-cols-1 gap-5 break-words text-[#0B2545]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-600">PayPal earnings, course pricing and student billing</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" leadingIcon={<MaterialIcon name="assessment" size={18}/>} onClick={()=>navigate(INSTRUCTOR_PAYMENT_REPORTS_PATH)}>Payment reports</Button>
        <Button variant="secondary" leadingIcon={<MaterialIcon name="receipt_long" size={18}/>} onClick={()=>navigate(INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH)}>Invoice &amp; receipt design</Button>
        <MoreActions label="More payment tools" items={[{label:'Billing settings & payment links',icon:'settings',onSelect:()=>navigate(INSTRUCTOR_PAYMENT_SETTINGS_PATH)}]}/>
      </div>
    </div>
    <Connection/>
    <BookingLedger onRefresh={reload} plans={<SessionPlans totals={totals} loading={loading} error={error} reload={reload}/>}/>
    <CoursePaymentWorkspace instructorId={instructorId} rows={loading||error?undefined:rows} navigate={navigate}/>
    <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-extrabold">Student pricing &amp; payment plans</h2>
      <p className="mb-4 text-sm text-slate-600">Student overrides apply to future Sessions. Issued invoices keep their original amounts.</p>
      {loading ? <SkeletonRows label="Loading student pricing" count={3}/> : error ?
        <Button variant="secondary" onClick={reload}>Retry student pricing</Button> : !rows.length ?
        <p className="text-sm">Enroll a student to set individual pricing.</p> :
        <div className="divide-y divide-slate-200">{rows.map(r=><article key={r.id} className="grid min-w-0 items-center gap-4 py-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_auto]">
          <div className="flex min-w-0 items-center gap-3">
            <ProfileAvatar name={r.studentName}/>
            <div className="min-w-0"><h3 className="font-bold">{r.studentName}</h3>
              <p className="text-sm text-slate-600">{r.courseName} · {r.timezone}</p></div>
          </div>
          <div><dl className="grid grid-cols-2 gap-2 text-xs text-slate-600">
            <div><dt>Course / Session</dt><dd className="text-base font-bold text-[#0B2545]">{money(r.basePrice,r.baseCurrency)}</dd></div>
            <div><dt>Student / Session</dt><dd className="text-base font-bold text-sky-800">{money(effectivePrice(r),effectiveCurrency(r))}</dd></div>
          </dl><p className="mt-1 text-xs text-slate-500">{r.plans.length ? r.plans.length + (r.plans.length===1?' plan issued':' plans issued') : 'No plan issued'}</p></div>
          <div className="flex flex-wrap items-center gap-2"><Button onClick={()=>navigate(billingEnrollmentPath(r.id,true))}>Student pricing &amp; payments</Button>
            <MoreActions label={'More payment actions for '+r.studentName} items={[{label:'Edit course base price',icon:'edit',onSelect:()=>navigate(instructorEditCoursePath(r.courseId,{from:'payments'}))}]}/>
          </div>
        </article>)}</div>}
    </section>
  </div>
}
