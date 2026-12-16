import { paypalSeller, type SellerConnection } from '../../lib/api/paypal'
import { useEffect, useMemo, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { Badge, Button, Card, MaterialIcon, StatusBadge } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { INSTRUCTOR_PAYMENTS_PATH, instructorPaymentProviderPath, type PaymentProviderSetupId } from '../../lib/appNavigation'
import { togglePaymentProvider, usePaymentState } from '../../lib/payments'

const providerDetails: Record<PaymentProviderSetupId, { label: string; icon: string; accent: string }> = {
  paypal: { label: 'PayPal', icon: 'account_balance_wallet', accent: 'bg-sky-50 text-sky-700' },
  square: { label: 'Square', icon: 'storefront', accent: 'bg-slate-100 text-slate-700' },
}

function providerIdFromSearch(search: string): PaymentProviderSetupId {
  return new URLSearchParams(search).get('provider') === 'square' ? 'square' : 'paypal'
}

export function InstructorPaymentProviderPage() {
  const { user } = useAuth()
  const { navigate, goBack, search } = useAppPath()
  const paymentState = usePaymentState()
  const providerId = providerIdFromSearch(search)
  const provider = providerDetails[providerId]
  const connected = paymentState.connectedProviders[providerId]
  const [notice, setNotice] = useState<string | null>(null)

  const connectionCopy = useMemo(() => {
    if (connected) return `The ${provider.label} connection is represented as ready in this sandbox preview.`
    return `Use the provider’s authorization page to connect ${provider.label}. Deep Goal never collects provider passwords.`
  }, [connected, provider.label])

  function previewAuthorization() {
    togglePaymentProvider(providerId)
    setNotice(`${provider.label} authorization preview complete. Live OAuth is not connected yet.`)
  }

  if (providerId === 'paypal') return <InstructorShell activeTab="payments" onNavigate={navigate}
    instructorName={user?.fullName ?? 'Instructor'} screenTitle="Connect PayPal" onBack={() => goBack(INSTRUCTOR_PAYMENTS_PATH)}>
    <PayPalSellerPanel key={user?.id}/>
  </InstructorShell>

  return (
    <InstructorShell
      activeTab="payments"
      onNavigate={navigate}
      instructorName={user?.fullName ?? 'Instructor'}
      screenTitle={`Connect ${provider.label}`}
      onBack={() => goBack(INSTRUCTOR_PAYMENTS_PATH)}
    >
      <div className="flex flex-col gap-5 px-margin-screen pb-10 pt-5">
        <section className="rounded-2xl bg-gradient-to-br from-sky-800 to-sky-700 p-6 text-white shadow-sm">
          <Badge tone="primary" className="bg-white/15 text-white">Sandbox preview</Badge>
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Connect {provider.label} for hosted checkout.</h2>
              <p className="mt-2 text-sm leading-relaxed text-sky-50">Families will leave Deep Goal to pay through {provider.label}. Deep Goal will receive the provider’s status through a webhook when the integration is live.</p>
            </div>
            <span className={`flex size-14 shrink-0 items-center justify-center rounded-2xl ${provider.accent}`}>
              <MaterialIcon name={provider.icon} size={28} />
            </span>
          </div>
        </section>

        <Card variant="outline">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="account_balance" size={20} className="text-sky-800" />Provider connection</h2>
              <p className="mt-1 text-sm text-slate-600">{connectionCopy}</p>
            </div>
            <StatusBadge tone={connected ? 'positive' : 'neutral'}>{connected ? 'Preview connected' : 'Not connected'}</StatusBadge>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
            {[
              ['1', 'Authorize provider', connected ? 'Preview complete' : 'Not started', connected],
              ['2', 'Open hosted checkout', 'Ready after authorization', connected],
              ['3', 'Confirm by webhook', 'Waiting for live API', false],
            ].map(([number, title, detail, complete]) => (
              <div key={String(title)} className="rounded-xl bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3"><span className="flex size-8 items-center justify-center rounded-full bg-white text-sm font-extrabold text-sky-800">{number}</span><MaterialIcon name={complete ? 'check_circle' : 'schedule'} size={20} className={complete ? 'text-emerald-700' : 'text-slate-400'} /></div>
                <p className="mt-3 text-sm font-bold text-slate-900">{title}</p>
                <p className="mt-1 text-xs text-slate-500">{detail}</p>
              </div>
            ))}
          </div>

          <Button size="md" className="mt-5" onClick={previewAuthorization} leadingIcon={<MaterialIcon name="open_in_new" size={18} />}>
            {connected ? `Preview ${provider.label} reconnection` : `Preview ${provider.label} authorization`}
          </Button>
          {notice ? <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</p> : null}
        </Card>

        <Card variant="muted">
          <div className="flex items-start gap-3"><MaterialIcon name="verified_user" size={21} className="mt-0.5 text-sky-800" /><div><h2 className="font-bold text-slate-900">What stays outside Deep Goal</h2><p className="mt-1 text-sm leading-relaxed text-slate-600">Provider credentials, card details, payment capture, and provider-side refunds stay with {provider.label}. This screen is only a UI preview until OAuth, hosted checkout, webhook signing, and reconciliation are implemented.</p></div></div>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => navigate(instructorPaymentProviderPath('paypal'))}>
            Review PayPal setup
          </Button>
          <Button size="sm" variant="ghost" onClick={() => navigate(INSTRUCTOR_PAYMENTS_PATH)}>Back to Payment center</Button>
        </div>
      </div>
    </InstructorShell>
  )
}

const sellerMessages: Record<SellerConnection['state'],string> = {
  setup: 'The platform administrator needs to configure the PayPal sandbox Platform app first.',
  disconnected: 'Sign in with your own sandbox business account to receive payments from parents.',
  pending: 'Complete setup in PayPal, then return here and check your connection.',
  restricted: 'PayPal has not confirmed your payment permissions. Check your business account and email confirmation in PayPal.',
  duplicate: 'This sandbox account is already linked to another instructor.',
  connected: 'Connected. Your sandbox business account receives payments for your bookings.',
  unavailable: 'PayPal could not confirm the connection. Check the Platform app settings and try again.',
}

function PayPalSellerPanel() {
  const [result,setResult] = useState<SellerConnection>()
  const [consent,setConsent] = useState(false)
  const [loading,setLoading] = useState(true)
  const [revision,refresh] = useState(0)
  const [link,setLink] = useState('')
  useEffect(() => {
    let active = true
    setLoading(true)
    void paypalSeller('status').then(value => {
      if (active) setResult(value)
    }).catch(() => { if (active) setResult({state:'unavailable'}) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active=false }
  },[revision])
  async function start() {
    if (!consent || loading) return
    setLoading(true)
    try {
      const next=await paypalSeller('start')
      setResult(next)
      setLink(next.url || '')
    } catch { setResult({state:'unavailable'}) }
    finally { setLoading(false) }
  }
  const canStart=result && ['disconnected','pending','unavailable'].includes(result.state)
  return <section className="mx-auto my-5 grid w-full min-w-0 max-w-xl gap-4 rounded-xl border bg-white p-5 text-[#0B2545]">
    <h2 className="text-lg font-bold">Receive payments · PayPal sandbox</h2>
    <p role="status">{loading ? 'Contacting PayPal…' : result && sellerMessages[result.state]}</p>
    {result?.state==='connected' && <strong>Merchant ID · {result.merchantId}</strong>}
    {canStart && <>
      <p className="text-sm">Only test funds move. Use a different account from the platform and buyer. Review <a className="underline" target="_blank" rel="noreferrer" href="https://www.paypal.com/us/legalhub/seller-protection">PayPal Seller Protection</a> for eligibility and proof of service requirements.</p>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 size-5 shrink-0" checked={consent} disabled={loading} onChange={e=>setConsent(e.target.checked)}/>
        I agree to share my account connection details with PayPal and authorize SplashPass to process sandbox booking payments on my behalf.
      </label>
      {link && consent && <a className="rounded-lg bg-[#0B2545] p-3 text-center font-bold text-white" target="_blank" rel="noopener noreferrer" href={link}>Sign in at PayPal ↗</a>}
      <Button disabled={loading || !consent} variant={link?'secondary':'primary'} onClick={()=>void start()}>
        {link ? 'Create a new sign-in link' : 'Connect PayPal'}
      </Button>
    </>}
    <Button variant="secondary" disabled={loading} onClick={()=>refresh(n=>n+1)}>Check connection</Button>
  </section>
}
