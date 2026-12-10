import { ParentShell } from '../../components/navigation/ParentShell'
import { Badge, Button, Card, MaterialIcon, StatusBadge } from '../../components/ui'
import { useAppPath } from '../../hooks/useAppPath'
import { parentPaymentCheckoutPath, PARENT_ACCOUNT_PATH, PARENT_PAYMENTS_PATH } from '../../lib/appNavigation'

const courses = [
  { swimmer: 'Ava Martínez', course: 'Foundations · 6 weeks', instructor: 'Cynthia Rivera', paid: '$375', total: '$750', due: '$375', dueDate: 'Due Dec 15', progress: 50, tone: 'attention' as const },
  { swimmer: 'Mateo Martínez', course: 'Weekly practice · Mondays', instructor: 'Cynthia Rivera', paid: '$300', total: '$300', due: '$0', dueDate: 'Paid in full', progress: 100, tone: 'positive' as const },
]

const receipts = [
  { title: 'Foundations · Deposit', detail: 'Ava Martínez · PayPal · Nov 18, 2026', amount: '$375' },
  { title: 'Weekly practice · December', detail: 'Mateo Martínez · Square · Nov 30, 2026', amount: '$300' },
]

export function ParentPaymentDemoPage() {
  const { navigate, goBack } = useAppPath()

  return (
    <ParentShell activePath={PARENT_PAYMENTS_PATH} onNavigate={navigate} screenTitle="Payment center" onBack={() => goBack(PARENT_ACCOUNT_PATH)}>
      <div className="flex flex-col gap-5 pb-10 pt-5">
        <section className="rounded-2xl bg-gradient-to-br from-teal-800 to-cyan-700 p-6 text-white shadow-sm">
          <Badge tone="primary" className="bg-white/15 text-white">Family account</Badge>
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Your payment center</h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-teal-50">Review balances, open a hosted checkout, and return when the provider confirms the result. Deep Goal keeps the course status and receipt history together.</p>
            </div>
            <div className="rounded-xl bg-white/10 p-3 text-sm"><p className="text-xs text-teal-100">Open balance</p><p className="mt-1 text-2xl font-extrabold">$375</p></div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            ['Next payment', '$375', 'event_upcoming', 'text-amber-700'],
            ['Paid this season', '$675', 'check_circle', 'text-emerald-700'],
            ['Receipts', '2', 'receipt_long', 'text-teal-700'],
          ].map(([label, value, icon, color]) => (
            <Card key={label} variant="outline" className="gap-2 p-4"><MaterialIcon name={icon} size={22} className={color} /><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="text-2xl font-extrabold tracking-tight text-slate-900">{value}</p></Card>
          ))}
        </div>

        <Card variant="outline" className="border-amber-200 border-l-4 border-l-amber-400">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800"><MaterialIcon name="schedule" size={20} /></span><div><p className="font-bold text-slate-900">Your next payment is coming up</p><p className="mt-1 text-sm text-slate-600">Ava’s Foundations balance of $375 is due December 15.</p></div></div>
            <Button size="md" onClick={() => navigate(parentPaymentCheckoutPath('ava-foundations', import.meta.env.DEV))} leadingIcon={<MaterialIcon name="open_in_new" size={17} />}>{import.meta.env.DEV ? 'Preview hosted checkout' : 'Open hosted checkout'}</Button>
          </div>
        </Card>

        <Card variant="outline">
          <div className="flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="school" size={20} className="text-teal-700" />Course balances</h2><p className="mt-1 text-sm text-slate-600">Each student’s balance and provider handoff stays separate and easy to follow.</p></div><StatusBadge tone="neutral">Preview data</StatusBadge></div>
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {courses.map((course) => (
              <div key={course.swimmer} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-3"><div><p className="font-bold text-slate-900">{course.swimmer}</p><p className="mt-1 text-sm font-semibold text-teal-800">{course.course}</p><p className="mt-1 text-xs text-slate-500">{course.instructor}</p></div><StatusBadge tone={course.tone}>{course.tone === 'positive' ? 'Paid' : 'Due soon'}</StatusBadge></div>
                <div className="mt-4 h-2 rounded-full bg-white"><div className="h-2 rounded-full bg-teal-600" style={{ width: `${course.progress}%` }} /></div>
                <div className="mt-3 flex items-end justify-between gap-3"><div><p className="text-xs text-slate-500">Paid of {course.total}</p><p className="font-bold text-slate-900">{course.paid}</p></div><div className="text-right"><p className="text-xs text-slate-500">{course.dueDate}</p><p className="font-bold text-amber-800">{course.due}</p></div></div>
                <Button size="sm" variant="secondary" className="mt-4 w-full" onClick={() => navigate(parentPaymentCheckoutPath(course.swimmer.startsWith('Ava') ? 'ava-foundations' : 'mateo-practice', import.meta.env.DEV))}>View payment handoff</Button>
              </div>
            ))}
          </div>
        </Card>

        <section className="grid grid-cols-1 gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <Card variant="outline">
            <div className="flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="receipt_long" size={20} className="text-teal-700" />Receipts and payment history</h2><p className="mt-1 text-sm text-slate-600">Provider receipts appear here after confirmation; Deep Goal does not verify the external payment itself.</p></div><StatusBadge tone="neutral">Provider history</StatusBadge></div>
            <div className="mt-3 divide-y divide-slate-100">
              {receipts.map((receipt) => <div key={receipt.title} className="flex items-center gap-3 py-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700"><MaterialIcon name="description" size={19} /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{receipt.title}</p><p className="truncate text-xs text-slate-500">{receipt.detail}</p></div><div className="text-right"><p className="font-bold text-slate-900">{receipt.amount}</p><span className="text-xs font-semibold text-slate-500">Available after confirmation</span></div></div>)}
            </div>
          </Card>

          <Card variant="outline">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="payments" size={20} className="text-teal-700" />Hosted checkout</h2>
            <p className="mt-1 text-sm text-slate-600">The instructor’s connected provider opens outside Deep Goal. You do not enter card details here.</p>
            <div className="mt-4 space-y-2">
              {[
                ['PayPal', 'account_balance_wallet', 'Provider handoff'],
                ['Square', 'storefront', 'Provider handoff'],
              ].map(([name, icon, detail]) => <div key={name} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3"><MaterialIcon name={icon} size={19} className="text-teal-700" /><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{name}</p><p className="text-xs text-slate-500">{detail}</p></div><StatusBadge tone="neutral">Preview</StatusBadge></div>)}
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600"><MaterialIcon name="shield" size={17} className="mt-0.5 shrink-0 text-teal-700" />The provider handles authorization and payment details. Deep Goal will show a confirmed status only after a provider event is received.</div>
          </Card>
        </section>
      </div>
    </ParentShell>
  )
}

export { BillingOverviewPage as ParentPaymentsPage } from '../payments/BillingOverviewPage'
