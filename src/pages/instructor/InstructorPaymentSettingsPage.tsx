import { PAYMENTS_DEMO } from '../../lib/paymentMode'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { Button, Card, MaterialIcon, StatusBadge } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENTS_PATH, instructorPaymentProviderPath } from '../../lib/appNavigation'
import { InstructorPaymentSettings } from '../../components/instructor/InstructorPaymentSettings'

const providerOptions = [
  { id: 'paypal' as const, label: 'PayPal', icon: 'account_balance_wallet', description: 'Connect a PayPal test business account to try booking payments. No real money moves.' },
  { id: 'square' as const, label: 'Square', icon: 'storefront', description: 'Let families pay through Square checkout.' },
]

export function InstructorPaymentSettingsPage() {
  const { user } = useAuth()
  const { navigate, goBack } = useAppPath()

  return (
    <InstructorShell
      activeTab="payments"
      onNavigate={navigate}
      instructorName={user?.fullName ?? 'Instructor'}
      wideContent
      screenTitle="Payment setup"
      onBack={() => goBack(INSTRUCTOR_PAYMENTS_PATH)}
    >
      <div className="flex flex-col gap-5 px-margin-screen pb-10 pt-5">
        <Card variant="outline"><InstructorPaymentSettings /></Card>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {providerOptions.filter(provider => !PAYMENTS_DEMO || provider.id === 'paypal').map(provider => (
            <Card key={provider.id} variant="outline">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-low text-primary"><MaterialIcon name={provider.icon} size={21} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-on-surface">{provider.label}</h2><StatusBadge tone="neutral">Test only</StatusBadge></div>
                  <p className="mt-1 text-sm text-on-surface-variant">{provider.description}</p>
                </div>
              </div>
              <Button size="sm" className="mt-4 self-start" onClick={() => navigate(instructorPaymentProviderPath(provider.id))}>{provider.id === 'paypal' ? 'Open PayPal connection' : `Set up ${provider.label}`}</Button>
            </Card>
          ))}
          <Card variant="outline">
            <h2 className="text-lg font-bold text-on-surface">Invoices &amp; receipts</h2>
            <p className="mt-1 text-sm text-on-surface-variant">Choose the business details, logo and layout families see on payment documents.</p>
            <Button size="sm" variant="secondary" className="mt-4 self-start" onClick={() => navigate(INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH)}>Edit invoice &amp; receipt design</Button>
          </Card>
        </div>
        <p className="text-sm text-on-surface-variant">Set prices and payment notes when you create or edit a Course.</p>
      </div>
    </InstructorShell>
  )
}
