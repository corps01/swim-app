import { InstructorShell } from '../../components/navigation/InstructorShell'
import { Button, Card } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENTS_PATH } from '../../lib/appNavigation'
import { PaymentProviderList } from '../../components/payments/PaymentProviderList'
import { InstructorPaymentSettings } from '../../components/instructor/InstructorPaymentSettings'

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
      <div className="flex flex-col gap-4 px-margin-screen pb-10 pt-5">
        <Card variant="outline"><InstructorPaymentSettings /></Card>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card variant="outline"><PaymentProviderList/></Card>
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
