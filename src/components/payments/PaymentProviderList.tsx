import { useEffect, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { paymentAccount, providerName, type HostedConnection } from '../../lib/api/checkout'
import { paypalSeller } from '../../lib/api/paypal'
import { instructorPaymentProviderPath, type PaymentProviderSetupId } from '../../lib/appNavigation'
import { MaterialIcon, StatusBadge } from '../ui'

const providers: { id: PaymentProviderSetupId; icon: string; detail: string }[] = [
  { id: 'stripe', icon: 'credit_card', detail: 'Families pay by card' },
  { id: 'square', icon: 'storefront', detail: 'Families pay by card' },
  { id: 'paypal', icon: 'account_balance_wallet', detail: 'Families pay with PayPal' },
]
const labels: Record<HostedConnection['state'], string> = {
  connected: 'Connected', disconnected: 'Not connected', pending: 'Finish setup', restricted: 'Needs attention',
  setup: 'Not available yet', duplicate: 'Needs attention', expired: 'Finish setup', unavailable: 'Couldn’t check',
}

/** Every payment account an instructor can connect, with its current status. */
export function PaymentProviderList({ heading = true }: { heading?: boolean }) {
  const { navigate } = useAppPath()
  const [states, setStates] = useState<Partial<Record<PaymentProviderSetupId, HostedConnection['state']>>>({})
  useEffect(() => {
    let active = true
    for (const { id } of providers) {
      void (id === 'paypal' ? paypalSeller('status') : paymentAccount(id, 'status'))
        .then(result => result.state, () => 'unavailable' as const)
        .then(state => { if (active) setStates(current => ({ ...current, [id]: state })) })
    }
    return () => { active = false }
  }, [])

  return <div className="min-w-0">
    {heading && <h2 className="mb-1 text-lg font-bold text-on-surface">Payment connections</h2>}
    <p className="text-sm text-on-surface-variant">Families can choose any account you connect.</p>
    <ul className="stagger mt-3 divide-y divide-border">
      {providers.map(({ id, icon, detail }) => {
        const state = states[id]
        return <li key={id}>
          <button type="button" onClick={() => navigate(instructorPaymentProviderPath(id))}
            className="flex min-h-16 w-full min-w-0 items-center gap-3 rounded-lg py-3 text-left focus-visible:ring-2 focus-visible:ring-primary">
            <MaterialIcon name={icon} size={22} className="shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-on-surface">{providerName(id)}</span>
              <span className="block text-sm text-on-surface-variant">{detail}</span>
            </span>
            <StatusBadge tone={state === 'connected' ? 'positive' : 'neutral'}>{!state ? 'Checking…' : id === 'stripe' && state === 'restricted' ? 'In review' : labels[state]}</StatusBadge>
          </button>
        </li>
      })}
    </ul>
  </div>
}
