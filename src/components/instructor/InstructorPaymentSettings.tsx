import { PAYMENTS_DEMO } from '../../lib/paymentMode'
import { TestPaymentNotice } from '../payments/TestPaymentNotice'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { useEffect, useState, type FormEvent } from 'react'
import { Button, Input } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { getPaymentMethods, updateProfilePaymentMethods } from '../../lib/api/profile'
import { formatAppError } from '../../lib/errors'
import type { PaymentMethod } from '../../types/database'

import { checkoutLink, paymentProviders } from '../../lib/paymentLinks'

export function InstructorPaymentSettings() {
  const { user } = useAuth()
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([])
  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const [baseline, setBaseline] = useState('[]')
  const [removeIndex, setRemoveIndex] = useState<number | null>(null)
  const dirty = JSON.stringify(paymentMethods) !== baseline
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    void getPaymentMethods(user.id)
      .then((methods) => {
        if (!cancelled) {
          setPaymentMethods(methods)
          setBaseline(JSON.stringify(methods))
          setReady(true)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(formatAppError(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [user?.id, retry])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!user?.id) return
    const methods = paymentMethods.map(method => ({ ...method, account_identifier: method.account_identifier.trim() }))
    for (const [index, method] of methods.entries()) {
      if (method.is_active && (method.provider === 'paypal' || method.provider === 'square') && !checkoutLink(method)) {
        setError(`Enter a checkout link from ${paymentProviders[method.provider]} for payment method ${index + 1}.`)
        return
      }
      if (!method.account_identifier) {
        setError(`Enter payment details for method ${index + 1}.`)
        return
      }
    }
    setLoading(true)
    setError(null)
    try {
      await updateProfilePaymentMethods(user.id, methods)
      setPaymentMethods(methods)
      setBaseline(JSON.stringify(methods))
      setSaved(true)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setLoading(false)
    }
  }

  const handleAddMethod = () => {
    setSaved(false)
    const newMethod: PaymentMethod = {
      provider: 'paypal',
      account_identifier: '',
      instructions: '',
      is_active: true,
    }
    setPaymentMethods([...paymentMethods, newMethod])
  }

  const handleRemoveMethod = (index: number) => {
    const updatedMethods = [...paymentMethods]
    setSaved(false)
    setRemoveIndex(null)
    updatedMethods.splice(index, 1)
    setPaymentMethods(updatedMethods)
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-label-lg text-on-surface">Payment links</h3>
        <p className="text-body-sm text-on-surface-variant">Add a link from your own payment account. {PAYMENTS_DEMO ? 'Families will see it after the demo ends.' : 'Parents open it from their course and pay you directly.'}</p>
        <TestPaymentNotice className="mt-3">These links take real money, so families can’t see them during the demo. You can still save them for later.</TestPaymentNotice>
      </div>

      {error && <p role="alert" className="text-body-sm text-error mb-4">{error}</p>}
      {saved && <p role="status" className="text-body-sm text-secondary mb-4">Payment methods saved.</p>}

      {!ready && loading && <SkeletonRows count={3} label="Loading your payment methods…" />}
      {!ready && !loading && <Button type="button" onClick={() => { setLoading(true); setError(null); setRetry(n => n + 1) }}>Retry payment methods</Button>}
      {ready && dirty && <p role="status" className="mb-4 text-sm text-amber-800">{PAYMENTS_DEMO ? 'Unsaved changes.' : 'Unsaved changes — save to update what parents see.'}</p>}
      <form onSubmit={handleSubmit} onChange={() => setSaved(false)}>
        <fieldset disabled={!ready || loading} className="flex min-w-0 flex-col gap-4">
        <div className="divide-y divide-outline-variant/40">
          {paymentMethods.map((method, index) => (
            <section key={index} className="space-y-3 py-4 first:pt-0">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-label-md text-on-surface">Payment Method {index + 1}</h3>
                {removeIndex === index ? <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={() => setRemoveIndex(null)}>Keep</Button>
                  <Button type="button" onClick={() => handleRemoveMethod(index)}>Remove method</Button>
                </div> : <button
                  type="button"
                  onClick={() => setRemoveIndex(index)}
                  className="min-h-11 px-2 text-error text-sm font-medium focus-visible:ring-2"
                >
                  Remove
                </button>}
              </div>

              <div className="grid grid-cols-1 gap-3">
                <label className="flex flex-col gap-1 text-label-md text-on-surface">
                  Provider
                  <select
                    value={method.provider}
                  onChange={(event) => {
                    const updatedMethods = [...paymentMethods]
                    updatedMethods[index].provider = event.target.value as PaymentMethod['provider']
                    setPaymentMethods(updatedMethods)
                  }}
                  className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 text-body-md text-on-surface"
                  >
                    {Object.entries(paymentProviders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>

                <Input
                  label={method.provider === 'paypal' || method.provider === 'square' ? 'Your checkout link' : 'Your payment account'}
                  required
                  autoCapitalize="none"
                  spellCheck={false}
                  value={method.account_identifier}
                  onChange={(e) => {
                    const updatedMethods = [...paymentMethods]
                    updatedMethods[index].account_identifier = e.target.value
                    setPaymentMethods(updatedMethods)
                  }}
                  placeholder={method.provider === 'paypal' ? 'https://paypal.me/yourname' : method.provider === 'square' ? 'https://square.link/u/…' : 'Account name, email or handle'}
                />

                <Input
                  label="Instructions"
                  value={method.instructions}
                  onChange={(e) => {
                    const updatedMethods = [...paymentMethods]
                    updatedMethods[index].instructions = e.target.value
                    setPaymentMethods(updatedMethods)
                  }}
                  placeholder="e.g., Include student name in memo"
                />

                <div className="flex items-center gap-3">
                  <span className="text-label-md text-on-surface">Show to parents</span>
                  <label className="relative inline-flex min-h-11 min-w-11 items-center justify-center cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label={`Show payment method ${index + 1} to parents`}
                      checked={method.is_active}
                      onChange={() => {
                        const updatedMethods = [...paymentMethods]
                        updatedMethods[index].is_active = !method.is_active
                        setPaymentMethods(updatedMethods)
                      }}
                      className="peer sr-only"
                    />
                    <span className="relative h-6 w-11 rounded-full bg-surface-container-high transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-surface-container-lowest after:shadow-sm after:transition-transform peer-checked:bg-secondary peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2" />
                  </label>
                </div>
              </div>
            </section>
          ))}
        </div>

        <Button
          type="button"
          onClick={handleAddMethod}
          className="w-full"
          variant="secondary"
        >
          Add payment method
        </Button>

        <Button
          type="submit"
          disabled={loading}
          className="w-full"
        >
          {ready && loading ? 'Saving…' : 'Save payment methods'}
        </Button>
        </fieldset>
      </form>
    </div>
  )
}
