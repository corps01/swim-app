import { InstructorShell } from '../../components/navigation/InstructorShell'
import { Badge, Button, Card, MaterialIcon, StatusBadge } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENT_PROVIDERS_PATH, INSTRUCTOR_PAYMENTS_PATH, instructorPaymentProviderPath } from '../../lib/appNavigation'
import { InstructorPaymentSettings } from '../../components/instructor/InstructorPaymentSettings'

const providerOptions = [
  { id: 'paypal' as const, label: 'PayPal', icon: 'account_balance_wallet', description: 'Hosted checkout and provider confirmation.' },
  { id: 'square' as const, label: 'Square', icon: 'storefront', description: 'Hosted checkout and payment status events.' },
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
        <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => navigate(INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH)}>Edit invoice & receipt design</Button></div>
        <section className="rounded-2xl bg-gradient-to-br from-sky-800 to-sky-700 p-6 text-white">
          <Badge tone="primary" className="bg-white/15 text-white">Sandbox configuration</Badge>
          <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">Prepare provider-backed checkout.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-sky-50">Course pricing and family-facing payment notes stay on Course edit. This workspace describes the provider handoff and the events that will appear here once the APIs are connected.</p>
          <Button size="sm" variant="secondary" className="mt-4" leadingIcon={<MaterialIcon name="account_balance" size={17} />} onClick={() => navigate(INSTRUCTOR_PAYMENT_PROVIDERS_PATH)}>Review provider connections</Button>
        </section>

        <Card variant="outline">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="hub" size={20} className="text-sky-800" />Provider connections</h2>
              <p className="mt-1 text-sm text-slate-600">Choose a provider to review authorization, hosted checkout, and webhook readiness.</p>
            </div>
            <StatusBadge tone="neutral">Preview only</StatusBadge>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {providerOptions.map((provider) => (
              <div key={provider.id} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-sky-800"><MaterialIcon name={provider.icon} size={21} /></span><div className="min-w-0"><p className="font-bold text-slate-900">{provider.label}</p><p className="mt-1 text-sm text-slate-600">{provider.description}</p></div></div>
                <Button size="sm" variant="secondary" className="mt-4" onClick={() => navigate(instructorPaymentProviderPath(provider.id))}>Review {provider.label}</Button>
              </div>
            ))}
          </div>
        </Card>

        <Card variant="outline">
          <div className="flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><MaterialIcon name="account_tree" size={20} className="text-sky-800" />Hosted checkout lifecycle</h2><p className="mt-1 text-sm text-slate-600">The family action and the provider event remain separate from the Deep Goal record.</p></div><StatusBadge tone="neutral">Coming with API</StatusBadge></div>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {[
              ['Redirect', 'The parent opens checkout on PayPal or Square.', 'open_in_new'],
              ['Provider result', 'The provider approves, declines, or leaves it pending.', 'payments'],
              ['Webhook update', 'A signed event updates the record and receipt history.', 'sync'],
            ].map(([title, detail, icon], index) => <div key={title} className="rounded-xl bg-slate-50 p-4"><div className="flex items-center justify-between gap-3"><MaterialIcon name={icon} size={21} className="text-sky-800" /><span className="flex size-7 items-center justify-center rounded-full bg-white text-xs font-extrabold text-sky-800">{index + 1}</span></div><p className="mt-3 text-sm font-bold text-slate-900">{title}</p><p className="mt-1 text-xs leading-relaxed text-slate-500">{detail}</p></div>)}
          </div>
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600"><MaterialIcon name="verified_user" size={17} className="mt-0.5 shrink-0 text-sky-800" />Deep Goal will not collect provider passwords or card data. This page currently documents the UI contract; it does not authorize an account or move money.</p>
        </Card>

        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card variant="outline"><div className="flex items-start gap-3"><MaterialIcon name="sell" size={22} className="mt-0.5 text-sky-800" /><div><h2 className="text-lg font-bold text-slate-900">Course pricing</h2><p className="mt-1 text-sm leading-relaxed text-slate-600">Set the per-session price and family-facing payment notes while creating or editing a Course.</p></div></div><StatusBadge tone="positive" className="mt-4">Owned by Course edit</StatusBadge></Card>
          <Card variant="outline"><div className="flex items-start gap-3"><MaterialIcon name="tune" size={22} className="mt-0.5 text-sky-800" /><div><h2 className="text-lg font-bold text-slate-900">Later finance options</h2><p className="mt-1 text-sm leading-relaxed text-slate-600">Student-specific prices and Session payment stages are available in Payment center. Packages, gift certificates and automatic accrual remain outside this workflow.</p></div></div><StatusBadge tone="neutral" className="mt-4">Discovery only</StatusBadge></Card>
        </section>

        <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => navigate(INSTRUCTOR_PAYMENT_PROVIDERS_PATH)}>Review provider setup</Button><Button size="sm" variant="ghost" onClick={() => navigate(INSTRUCTOR_PAYMENTS_PATH)}>Back to Payment center</Button></div>
      </div>
    </InstructorShell>
  )
}
