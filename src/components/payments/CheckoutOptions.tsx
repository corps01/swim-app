import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { checkCheckout, paymentOptions, providerName, startCheckout, type HostedProvider, type PaymentOptions } from '../../lib/api/checkout'
import type { Payment } from '../../lib/api/paypal'
import { openProviderPage } from '../../lib/openExternal'
import { AlertMessage, MaterialIcon } from '../ui'
import { ActionButton as Button } from '../ui/ActionButton'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { PayPalButton } from './PayPalButton'

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export function CheckoutOptions({ booking, onPaid }: { booking: string; onPaid: (payment: Payment) => void }) {
  const { search } = useAppPath()
  const returned = new URLSearchParams(search).get('checkout')
  const [options, setOptions] = useState<PaymentOptions>()
  const [checking, setChecking] = useState(Boolean(returned))
  const [opening, setOpening] = useState<HostedProvider>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const paid = useRef(onPaid)
  useEffect(() => { paid.current = onPaid }, [onPaid])

  useEffect(() => {
    let active = true
    void paymentOptions(booking).then(value => { if (active) setOptions(value) })
      .catch(() => { if (active) setError('Could not load the ways to pay.') })
    return () => { active = false }
  }, [booking, attempt])

  const confirm = useCallback(async (isActive: () => boolean) => {
    try {
      // The provider can take a few seconds to record a payment after it sends the family back.
      for (let tries = 0; tries < 4 && isActive(); tries++) {
        if (tries) await wait(2000)
        const payment = await checkCheckout(booking)
        if (!isActive()) return
        if (payment?.receipt_number) { paid.current(payment); return }
        if (payment?.status !== 'pending') break
      }
      if (isActive()) setMessage('No payment has been confirmed yet. If you just paid, check again in a moment before paying a second time.')
    } catch {
      if (isActive()) setMessage('Could not check this payment. Check again before paying a second time.')
    } finally {
      if (isActive()) setChecking(false)
    }
  }, [booking])

  useEffect(() => {
    if (!returned) return
    let active = true
    const timer = setTimeout(() => void confirm(() => active))
    return () => { active = false; clearTimeout(timer) }
  }, [returned, confirm])

  // The browser's Back button can restore this page exactly as it was left.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => { if (event.persisted) setOpening(undefined) }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  async function open(provider: HostedProvider) {
    setOpening(provider)
    setError('')
    try {
      const result = await startCheckout(booking, provider)
      if (result.payment?.receipt_number) { onPaid(result.payment); return }
      if (result.url) openProviderPage(result.url)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Checkout could not open.')
      setOpening(undefined)
    }
  }

  if (checking) return <SkeletonRows count={1} label="Checking your payment…" />
  if (!options) return error
    ? <div className="grid justify-items-start gap-2"><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={() => { setError(''); retry(n => n + 1) }}>Try again</Button></div>
    : <SkeletonRows count={1} label="Loading ways to pay…" />
  const hosted = (['stripe', 'square'] as const).filter(provider => options[provider])
  return <div className="grid min-w-0 gap-3">
    {message && <div role="status" className="grid justify-items-start gap-2 rounded-xl bg-slate-100 p-4 text-sm text-slate-700">
      <p>{message}</p>
      <Button variant="secondary" onClick={() => { setMessage(''); setChecking(true); void confirm(() => true) }}>Check payment</Button>
    </div>}
    {error && <AlertMessage>{error}</AlertMessage>}
    {hosted.map((provider, index) => <Button key={provider} variant={index ? 'secondary' : 'primary'} disabled={Boolean(opening)}
      leadingIcon={<MaterialIcon name="credit_card" size={18} />} onClick={() => void open(provider)}>
      {opening === provider ? `Opening ${providerName(provider)}…` : `Pay by card with ${providerName(provider)}`}
    </Button>)}
    {hosted.length > 0 && <p className="text-sm text-slate-600">You pay on the provider’s own page, then come back here for your receipt.</p>}
    {options.paypal && <PayPalButton booking={booking} onPaid={onPaid} />}
    {!hosted.length && !options.paypal && <AlertMessage>Your instructor hasn’t finished setting up payments. Contact them before trying again.</AlertMessage>}
  </div>
}
