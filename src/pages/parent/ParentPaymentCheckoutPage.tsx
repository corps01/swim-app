import { useState } from 'react'
import { ParentShell } from '../../components/navigation/ParentShell'
import { Badge, Button, Card, MaterialIcon, StatusBadge } from '../../components/ui'
import { useAppPath } from '../../hooks/useAppPath'
import { DEMO_PARENT_PAYMENT_CHECKOUT_PATH, PARENT_PAYMENTS_PATH } from '../../lib/appNavigation'

const records: Record<string, { student: string; course: string; amount: string; dueDate: string; provider: 'PayPal' | 'Square' }> = {
  'ava-foundations': { student: 'Ava Martínez', course: 'Foundations · 6 weeks', amount: '$375', dueDate: 'December 15, 2026', provider: 'PayPal' },
  'mateo-practice': { student: 'Mateo Martínez', course: 'Weekly practice · Mondays', amount: '$300', dueDate: 'December 1, 2026', provider: 'Square' },
}

export function ParentPaymentCheckoutPage() {
  const { navigate, goBack, search, pathname } = useAppPath()
  const recordId = new URLSearchParams(search).get('record') ?? 'ava-foundations'
  const record = records[recordId] ?? records['ava-foundations']
  const [handoffStarted, setHandoffStarted] = useState(false)
  const demo = pathname === DEMO_PARENT_PAYMENT_CHECKOUT_PATH

  return (
    <ParentShell activePath={PARENT_PAYMENTS_PATH} onNavigate={navigate} screenTitle="Payment handoff" onBack={() => goBack(PARENT_PAYMENTS_PATH)}>
      <div className="flex flex-col gap-5 px-margin-screen pb-10 pt-5">
        <section className="rounded-2xl bg-gradient-to-br from-teal-800 to-cyan-700 p-6 text-white shadow-sm">
          <Badge tone="primary" className="bg-white/15 text-white">{demo ? 'Sandbox preview' : 'Hosted checkout'}</Badge>
          <h2 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">Continue with {record.provider}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-teal-50">You’ll finish payment on {record.provider} and return to SplashPass after the provider sends confirmation.</p>
        </section>

        <Card variant="outline">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Payment record</p><h2 className="mt-1 text-xl font-bold text-slate-900">{record.student}</h2><p className="mt-1 text-sm text-teal-800">{record.course}</p></div>
            <div className="text-left sm:text-right"><p className="text-xs text-slate-500">Amount due</p><p className="text-2xl font-extrabold text-slate-900">{record.amount}</p><p className="mt-1 text-xs text-slate-500">Due {record.dueDate}</p></div>
          </div>
          <div className="mt-5 rounded-xl bg-slate-50 p-4"><div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-semibold text-slate-900"><MaterialIcon name="open_in_new" size={18} className="text-teal-700" />External provider checkout</span><StatusBadge tone="neutral">{handoffStarted ? 'Preview opened' : 'Not started'}</StatusBadge></div><p className="mt-2 text-sm leading-relaxed text-slate-600">SplashPass will not collect your card details or mark this record paid until the provider confirms the result.</p></div>
          <Button size="md" className="mt-5" onClick={() => setHandoffStarted(true)} leadingIcon={<MaterialIcon name="lock" size={18} />}>{handoffStarted ? 'Provider handoff preview opened' : `Preview ${record.provider} checkout`}</Button>
          {handoffStarted ? <p role="status" className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Waiting for provider confirmation. This preview does not charge an account.</p> : null}
        </Card>

        <Card variant="muted">
          <h2 className="font-bold text-slate-900">What happens after checkout</h2>
          <ol className="mt-4 space-y-3">
            {[
              ['Provider result', `${record.provider} approves, declines, or leaves the payment pending.`],
              ['Webhook confirmation', 'SplashPass receives a signed provider event and updates the record.'],
              ['Receipt history', 'The provider receipt and status appear in your family payment history.'],
            ].map(([title, detail], index) => <li key={title} className="flex items-start gap-3"><span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-extrabold text-teal-800">{index + 1}</span><div><p className="text-sm font-semibold text-slate-900">{title}</p><p className="mt-0.5 text-sm text-slate-600">{detail}</p></div></li>)}
          </ol>
        </Card>

        <Button size="sm" variant="secondary" onClick={() => navigate(PARENT_PAYMENTS_PATH)}>Return to Payment center</Button>
      </div>
    </ParentShell>
  )
}
