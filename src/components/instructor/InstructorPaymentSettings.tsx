import { useEffect, useState, type FormEvent } from 'react'
import { Card, Button, Input } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { getPaymentMethods, updateProfilePaymentMethods } from '../../lib/api/profile'
import { formatAppError } from '../../lib/errors'
import type { PaymentMethod } from '../../types/database'

const PROVIDER_OPTIONS = [
  { value: 'paypal', label: 'PayPal' },
  { value: 'square', label: 'Square' },
  { value: 'venmo', label: 'Venmo' },
  { value: 'zelle', label: 'Zelle' },
  { value: 'cashapp', label: 'Cash App' },
  { value: 'custom', label: 'Custom' },
]

export function InstructorPaymentSettings() {
  const { user } = useAuth()
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    setLoading(true)
    void getPaymentMethods(user.id)
      .then((methods) => {
        if (!cancelled) setPaymentMethods(methods)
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
  }, [user?.id])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!user?.id) return
    setLoading(true)
    setError(null)
    try {
      await updateProfilePaymentMethods(user.id, paymentMethods)
      setSaved(true)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setLoading(false)
    }
  }

  const handleAddMethod = () => {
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
    updatedMethods.splice(index, 1)
    setPaymentMethods(updatedMethods)
  }

  return (
    <Card className="p-6">
      <div className="mb-6">
        <h2 className="text-headline-md text-on-surface">Payment Methods & Payouts</h2>
        <p className="text-body-sm text-on-surface-variant">Configure how parents can pay you for classes.</p>
      </div>

      {error && <p className="text-body-sm text-error mb-4">{error}</p>}
      {saved && <p className="text-body-sm text-secondary mb-4">Payment methods saved.</p>}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-4">
          {paymentMethods.map((method, index) => (
            <Card key={index} variant="outline" className="gap-3 p-4">
              <div className="flex justify-between items-center">
                <h3 className="text-label-md text-on-surface">Payment Method {index + 1}</h3>
                <button
                  type="button"
                  onClick={() => handleRemoveMethod(index)}
                  className="text-error text-sm font-medium"
                >
                  Remove
                </button>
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
                    {PROVIDER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>

                <Input
                  label="Account Identifier"
                  value={method.account_identifier}
                  onChange={(e) => {
                    const updatedMethods = [...paymentMethods]
                    updatedMethods[index].account_identifier = e.target.value
                    setPaymentMethods(updatedMethods)
                  }}
                  placeholder={`Enter ${method.provider} account`}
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

                <div className="flex items-center gap-2">
                  <span className="text-label-md text-on-surface">Active</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={method.is_active}
                      onChange={() => {
                        const updatedMethods = [...paymentMethods]
                        updatedMethods[index].is_active = !method.is_active
                        setPaymentMethods(updatedMethods)
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-500"></div>
                  </label>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <Button
          type="button"
          onClick={handleAddMethod}
          className="w-full"
          variant="secondary"
        >
          Add Another Payment Method
        </Button>

        <Button
          type="submit"
          disabled={loading}
          className="w-full"
        >
          {loading ? 'Saving...' : 'Save Payment Methods'}
        </Button>
      </form>
    </Card>
  )
}
