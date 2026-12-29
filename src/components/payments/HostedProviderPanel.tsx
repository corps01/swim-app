import { useEffect, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { paymentAccount, providerName, type HostedConnection, type HostedProvider } from '../../lib/api/checkout'
import { instructorPaymentProviderPath } from '../../lib/appNavigation'
import { APP_NAME } from '../../lib/brand'
import { openProviderPage } from '../../lib/openExternal'
import { Button, MaterialIcon, Popup } from '../ui'
import { SkeletonRows } from '../ui/LoadingSkeleton'

const icons = { stripe: 'credit_card', square: 'storefront' }

function copy(provider: HostedProvider): Record<HostedConnection['state'], [string, string]> {
  const name = providerName(provider)
  return {
    setup: [`${name} isn’t available yet`, `The ${APP_NAME} team still has to add its ${name} test account. There is nothing for you to do.`],
    disconnected: ['Connect your account', provider === 'stripe'
      ? 'Stripe will ask you to sign in or create an account. Use made-up business details in this demo.'
      : 'Open your Square test account in another tab first, then connect it here.'],
    pending: [`Finish setup in ${name}`, `${name} still needs some details before you can take payments.`],
    restricted: ['Your account needs attention', provider === 'stripe'
      ? 'Stripe has your details but card payments are not on yet. Open Stripe to see what is missing.'
      : 'Square did not confirm an active US location that can take cards. Check the account, or disconnect and use another one.'],
    connected: ['Account connected', `Families can pay for bookings with ${name}.`],
    duplicate: ['Account already in use', `This ${name} account is connected to another instructor. Connect a different one.`],
    expired: ['That sign-in expired', `Start again to connect ${name}.`],
    unavailable: [`Couldn’t reach ${name}`, 'Check the connection again in a moment.'],
  }
}

// Square's code works once. Keep one request even when React mounts the screen twice.
const finishing = new Map<string, Promise<HostedConnection>>()
function finish(code: string, state: string) {
  const current = finishing.get(state) ?? paymentAccount('square', 'finish', { code, state })
  finishing.set(state, current)
  return current
}

export function HostedProviderPanel({ provider }: { provider: HostedProvider }) {
  const { search, replace } = useAppPath()
  const [result, setResult] = useState<HostedConnection>()
  const [declined, setDeclined] = useState(false)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [revision, refresh] = useState(0)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams(search)
    const code = params.get('code'), state = params.get('state')
    const back = provider === 'square' && state
    const request = back && code ? finish(code, state) : paymentAccount(provider, 'status')
    void request.catch((): HostedConnection => ({ state: 'unavailable' })).then(value => {
      if (!active) return
      setResult(value)
      setBusy(false)
      if (back) {
        if (!code) setDeclined(true)
        // Remove the one-time code from the address and history. This reads the saved status again.
        if (value.state !== 'expired' && value.state !== 'duplicate' && value.state !== 'unavailable') replace(instructorPaymentProviderPath(provider))
      }
    })
    return () => { active = false }
  }, [provider, search, revision, replace])

  async function start() {
    setBusy(true)
    setDeclined(false)
    try {
      const next = await paymentAccount(provider, 'start', { consent: true })
      if (next.url) { openProviderPage(next.url); setResult({ state: 'pending' }) }
      else setResult(next)
    } catch { setResult({ state: 'unavailable' }) }
    setBusy(false)
  }
  async function disconnect(close: () => void) {
    setBusy(true)
    try { setResult(await paymentAccount(provider, 'disconnect')) }
    catch { setResult({ state: 'unavailable' }) }
    setBusy(false)
    setConsent(false)
    close()
  }

  const name = providerName(provider)
  const state = result?.state
  const [title, detail] = state ? copy(provider)[state] : ['', '']
  const ready = state === 'connected'
  const canStart = state && !['connected', 'setup', 'unavailable'].includes(state) && !(provider === 'square' && state === 'restricted')
  const canDisconnect = Boolean(result?.account) && state !== 'disconnected'

  return <div className="mx-auto w-full max-w-2xl px-margin-screen py-5 sm:py-8">
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center gap-3 bg-slate-50 p-4 sm:p-5">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-white"><MaterialIcon name={icons[provider]} size={25} /></span>
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-tight text-primary">{name}</h2>
          <p className="text-sm text-slate-600">Test payments only. No real money moves.</p>
        </div>
      </header>
      <div className="grid gap-5 p-4 sm:p-5">
        {!result ? <SkeletonRows count={1} label={`Checking ${name}…`} /> : <div role="status" className="flex items-start gap-3">
          <MaterialIcon size={22} name={ready ? 'check_circle' : canStart ? 'link' : 'info'} className={ready ? 'shrink-0 text-emerald-700' : 'shrink-0 text-slate-500'} />
          <div className="min-w-0">
            <h3 className="font-bold text-primary">{title}</h3>
            <p className="mt-1 text-sm text-slate-600">{declined && !ready ? `${name} access was not allowed, so nothing was connected.` : detail}</p>
            {result.account && ready && <p className="mt-2 break-all text-sm text-slate-600">Account {result.account}</p>}
          </div>
        </div>}
        {canStart && <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-slate-700">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} />
          I allow {APP_NAME} to create test checkouts, read their payments and refund a payment for a booking that has closed.
        </label>}
        {result && <div className="grid gap-2 border-t border-slate-100 pt-4">
          {canStart && <Button fullWidth disabled={busy || !consent} onClick={() => void start()}>{busy ? `Opening ${name}…` : `Continue to ${name}`}</Button>}
          <Button fullWidth variant="secondary" disabled={busy} leadingIcon={<MaterialIcon name="refresh" size={18} />} onClick={() => { setBusy(true); refresh(n => n + 1) }}>Check connection</Button>
          {canDisconnect && <Popup title={`Disconnect ${name}?`} description={`Families won’t be able to pay with ${name}. Past receipts stay.${provider === 'square' ? ' New refunds made in Square won’t show here.' : ''}`}
            trigger={open => <Button fullWidth variant="ghost" disabled={busy} onClick={open}>Disconnect</Button>}>
            {close => <Button fullWidth disabled={busy} onClick={() => void disconnect(close)}>Disconnect {name}</Button>}
          </Popup>}
        </div>}
      </div>
    </section>
  </div>
}
