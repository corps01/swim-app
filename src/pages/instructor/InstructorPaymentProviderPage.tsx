import { APP_NAME } from '../../lib/brand'
import { paypalSeller, type SellerConnection } from '../../lib/api/paypal'
import { useEffect, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { HostedProviderPanel } from '../../components/payments/HostedProviderPanel'
import { PaymentProviderList } from '../../components/payments/PaymentProviderList'
import { Button, MaterialIcon } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { INSTRUCTOR_PAYMENTS_PATH, INSTRUCTOR_PAYMENT_PROVIDERS_PATH } from '../../lib/appNavigation'
import { providerName } from '../../lib/api/checkout'

export function InstructorPaymentProviderPage() {
  const { user } = useAuth()
  const { navigate, goBack, search } = useAppPath()
  const params = new URLSearchParams(search)
  // Square returns to this address without a provider name, only its own result.
  const squareReturn = params.has('state')
  const chosen = squareReturn ? 'square' : params.get('provider')
  const provider = chosen === 'paypal' || chosen === 'stripe' || chosen === 'square' ? chosen : null

  return <InstructorShell activeTab="payments" onNavigate={navigate} instructorName={user?.fullName ?? 'Instructor'}
    screenTitle={provider ? `Connect ${providerName(provider)}` : 'Payment connections'}
    onBack={() => goBack(provider ? INSTRUCTOR_PAYMENT_PROVIDERS_PATH : INSTRUCTOR_PAYMENTS_PATH)}>
    {provider === 'paypal' ? <PayPalSellerPanel key={user?.id}/>
      : provider ? <HostedProviderPanel key={`${user?.id}:${provider}`} provider={provider}/>
      : <div className="mx-auto w-full max-w-2xl px-margin-screen py-5 sm:py-8"><PaymentProviderList heading={false}/></div>}
  </InstructorShell>
}

const sellerMessages: Record<SellerConnection['state'],string> = {
  setup: 'The platform administrator needs to configure the PayPal test Platform app first.',
  disconnected: 'Connect your PayPal test business account to test booking payments.',
  pending: 'Complete setup in PayPal, then return here and check your connection.',
  restricted: 'PayPal has not confirmed your payment permissions. Check your business account and email confirmation in PayPal.',
  duplicate: 'This test account is already linked to another instructor.',
  connected: 'Your business account is ready to receive test payments for bookings.',
  unavailable: 'PayPal could not confirm the connection. Check the Platform app settings and try again.',
}

const sellerTitles: Record<SellerConnection['state'], string> = {
  setup: 'Platform setup required',
  disconnected: 'Connect your business account',
  pending: 'Finish setup in PayPal',
  restricted: 'Review account permissions',
  duplicate: 'Account already linked',
  connected: 'Account connected',
  unavailable: 'Connection unavailable',
}

function PayPalSellerPanel() {
  const [result,setResult] = useState<SellerConnection>()
  const [consent,setConsent] = useState(false)
  const [loading,setLoading] = useState(true)
  const [revision,refresh] = useState(0)
  const [link,setLink] = useState('')
  useEffect(() => {
    let active = true
    void paypalSeller('status').then(value => {
      if (active) setResult(value)
    }).catch(() => { if (active) setResult({state:'unavailable'}) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active=false }
  },[revision])
  async function start() {
    if (!consent || loading) return
    setLoading(true)
    setLink('')
    try {
      const next=await paypalSeller('start')
      setResult(next)
      setLink(next.url || '')
    } catch { setResult({state:'unavailable'}) }
    finally { setLoading(false) }
  }
  const state = result?.state
  const canStart = state === 'disconnected' || state === 'pending' || state === 'unavailable'
  const ready = state === 'connected'
  const warning = state && !ready && state !== 'disconnected' && state !== 'pending'
  const showLink = Boolean(link && consent)

  return (
    <div className="mx-auto w-full max-w-2xl px-margin-screen py-5 sm:py-8">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm">
        <header className="flex items-center gap-3 bg-slate-50 p-5 sm:p-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-white">
            <MaterialIcon name="account_balance_wallet" size={25} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight text-primary">PayPal</h2>
              <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-900">Test only</span>
            </div>
            <p className="mt-1 text-sm text-slate-600">Test payments only. No real money moves.</p>
          </div>
        </header>

        <div className="space-y-5 p-5 sm:p-6">
          <div role="status" className="flex items-start gap-3">
            <MaterialIcon size={22} name={loading ? 'sync' : ready ? 'check_circle' : warning ? 'error_outline' : 'link'}
              className={loading ? 'motion-safe:animate-spin text-sky-800' : ready ? 'text-emerald-700' : warning ? 'text-amber-700' : 'text-sky-800'} />
            <div className="min-w-0">
              <h3 className="font-bold text-primary">{loading ? 'Contacting PayPal…' : state && sellerTitles[state]}</h3>
              {state && !loading && <p className="mt-1 text-sm leading-6 text-slate-600">{sellerMessages[state]}</p>}
              {ready && result?.merchantId && (
                <p className="mt-3 break-all text-sm text-slate-600">Merchant ID <code className="font-semibold text-primary">{result.merchantId}</code></p>
              )}
            </div>
          </div>

          {canStart && (
            <>
              <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                <p className="font-semibold text-primary">Use a separate seller account</p>
                <p>Choose a different account from the platform and buyer accounts.</p>
                <a className="mt-2 inline-flex items-center gap-1 font-semibold text-sky-800 hover:underline" target="_blank" rel="noreferrer" href="https://www.paypal.com/us/legalhub/seller-protection">
                  PayPal Seller Protection <MaterialIcon name="open_in_new" size={16} />
                </a>
                <p className="text-xs leading-5 text-slate-600">Review eligibility and proof of service requirements.</p>
              </div>
              <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-slate-700">
                <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={consent} disabled={loading} onChange={e => setConsent(e.target.checked)} />
                I agree to share my account connection details with PayPal and authorize {APP_NAME} to process test booking payments on my behalf.
              </label>
            </>
          )}

          <div className="flex flex-col gap-2 border-t border-slate-100 pt-4">
            {canStart && showLink && !loading && (
              <a className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover" target="_blank" rel="noopener noreferrer" href={link}>
                Sign in at PayPal <MaterialIcon name="open_in_new" size={18} />
              </a>
            )}
            {canStart && (
              <Button fullWidth disabled={loading || !consent} variant={showLink ? 'secondary' : 'primary'} onClick={() => void start()}>
                {showLink ? 'Create a new sign-in link' : 'Connect PayPal'}
              </Button>
            )}
            <Button fullWidth variant={canStart ? 'ghost' : 'secondary'} disabled={loading} leadingIcon={<MaterialIcon name="refresh" size={18} />} onClick={() => { setLoading(true); refresh(n => n + 1) }}>
              Check connection
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
