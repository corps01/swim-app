import { type FormEvent } from 'react'
import { ParentShell } from '../components/navigation/ParentShell'
import { InstructorShell } from '../components/navigation/InstructorShell'
import { GENERAL_SETTINGS_PATH, INSTRUCTOR_ACCOUNT_PATH, INSTRUCTOR_BRANDING_PATH, PAYMENT_SETTINGS_PATH, SETTINGS_PATH, PARENT_ACCOUNT_PATH } from '../lib/appNavigation'
import { SettingsToggle } from '../components/settings/SettingsToggle'
import { Badge, Button, Card, MaterialIcon, Spinner } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useNotificationPreferences } from '../hooks/useNotificationPreferences'
import { useAppPath } from '../hooks/useAppPath'
import { InstructorPaymentSettings } from '../components/instructor/InstructorPaymentSettings'
import { cn } from '../lib/cn'
import {
  NOTIFY_BEFORE_HOURS_OPTIONS,
} from '../types/settings'

interface SettingsProps {
  onBack: () => void
}

type SettingsTab = 'notifications' | 'general' | 'payments'

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string; icon: string }> = [
  { id: 'notifications', label: 'Notifications', icon: 'notifications' },
  { id: 'general', label: 'General', icon: 'tune' },
  { id: 'payments', label: 'Payment links', icon: 'payment' },
]

/** Placeholder rows for settings that are not wired yet. Add real state here later. */
const FUTURE_SETTINGS: Array<{
  id: string
  icon: string
  title: string
  description: string
  value: string
}> = [
  {
    id: 'theme',
    icon: 'dark_mode',
    title: 'App theme',
    description: 'Light, dark, or match your device.',
    value: 'Not available',
  },
  {
    id: 'sound',
    icon: 'volume_up',
    title: 'Sound options',
    description: 'Sounds for reminders and session actions.',
    value: 'Not available',
  },
  {
    id: 'profile',
    icon: 'manage_accounts',
    title: 'Profile management',
    description: 'Name, phone, and account details.',
    value: 'On Account',
  },
]

export function Settings({ onBack }: SettingsProps) {
  const { user } = useAuth()
  const { search, navigate } = useAppPath()
  const { preferences, loading, saving, error, saved, update, save } =
    useNotificationPreferences(user?.id)
  const requestedTab = new URLSearchParams(search).get('tab')
  const tab = requestedTab === 'payments' && user?.role === 'instructor' ? 'payments'
    : requestedTab === 'general' ? 'general' : 'notifications'

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    await save()
  }

  const content = (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-margin-screen pb-10">
        <div
          role="navigation"
          aria-label="Settings sections"
          className="grid grid-flow-col auto-cols-fr gap-1 rounded-xl bg-surface-container-low p-1"
        >
          {SETTINGS_TABS.filter(item => item.id !== 'payments' || user?.role === 'instructor').map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={tab === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id === 'payments' ? PAYMENT_SETTINGS_PATH : item.id === 'general' ? GENERAL_SETTINGS_PATH : SETTINGS_PATH)}
              className={cn(
                'flex min-h-11 flex-col sm:flex-row items-center justify-center gap-1.5 rounded-full px-2 text-label-md',
                tab === item.id
                  ? 'bg-surface-container-lowest text-primary shadow-sm'
                  : 'text-on-surface-variant',
              )}
            >
              <MaterialIcon name={item.icon} size={18} />
              <span className="text-center">{item.label}</span>
            </button>
          ))}
        </div>

        {tab === 'payments' && user?.role === 'instructor' ? (
          <InstructorPaymentSettings key={user.id} />
        ) : tab === 'general' ? (
          <section aria-label="General Preferences" className="flex flex-col gap-3">
            <Card variant="outline" className="gap-1 rounded-3xl">
              <h2 className="text-headline-sm text-on-surface">General Preferences</h2>
              <p className="text-body-sm text-on-surface-variant">
                More options will live here as they are added.
              </p>
            </Card>
            {user?.role === 'instructor' ? (
              <button
                type="button"
                onClick={() => navigate(INSTRUCTOR_BRANDING_PATH)}
                className="flex min-h-11 items-center gap-3 rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
                  <MaterialIcon name="branding_watermark" size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-label-lg text-on-surface">White-labeling</span>
                  <span className="block text-body-sm text-on-surface-variant">Business name, logo, and student terminology.</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-label-md text-primary">
                  Manage
                  <MaterialIcon name="arrow_forward" size={18} />
                </span>
              </button>
            ) : null}
            {FUTURE_SETTINGS.map((item) => item.id === 'profile' ? (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(user?.role === 'instructor' ? INSTRUCTOR_ACCOUNT_PATH : PARENT_ACCOUNT_PATH)}
                className="flex min-h-11 items-center gap-3 rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-primary">
                  <MaterialIcon name={item.icon} size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-label-lg text-on-surface">{item.title}</span>
                  <span className="block text-body-sm text-on-surface-variant">{item.description}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-label-md text-primary">
                  Manage
                  <MaterialIcon name="arrow_forward" size={18} />
                </span>
              </button>
            ) : (
              <Card key={item.id} variant="outline" className="gap-0 rounded-3xl opacity-70">
                <div className="flex min-h-11 flex-col sm:flex-row items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-primary">
                    <MaterialIcon name={item.icon} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-label-lg text-on-surface">{item.title}</span>
                    <span className="block text-body-sm text-on-surface-variant">{item.description}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-label-md text-on-surface-variant">{item.value}</span>
                    <Badge tone="neutral">Coming soon</Badge>
                  </span>
                </div>
              </Card>
            ))}
          </section>
        ) : loading || !preferences ? (
          <Spinner label="Loading settings…" />
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
            <section aria-label="Notifications" className="flex flex-col gap-4">
              <Card variant="outline" className="gap-3 rounded-3xl">
                <div>
                  <h2 className="text-headline-sm text-on-surface">Course reminders</h2>
                  <p className="text-body-sm text-on-surface-variant">
                    How long before a session we should remind you.
                  </p>
                </div>
                <fieldset>
                  <legend className="sr-only">Remind me before a session</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {NOTIFY_BEFORE_HOURS_OPTIONS.map((option) => {
                      const selected = preferences.notifyBeforeHours === option.value
                      return (
                        <label
                          key={option.value}
                          className={cn(
                            'flex min-h-14 cursor-pointer items-center gap-2 rounded-2xl border px-3',
                            selected
                              ? 'border-primary bg-primary-fixed/30'
                              : 'border-outline-variant/40 bg-surface-container-lowest',
                          )}
                        >
                          <input
                            type="radio"
                            name="notify-before-hours"
                            value={option.value}
                            checked={selected}
                            onChange={() => update({ notifyBeforeHours: option.value })}
                            className="size-5 shrink-0 accent-primary"
                          />
                          <span className="text-label-lg text-on-surface">
                            {option.label}
                            {option.value === 2 ? (
                              <span className="block text-label-sm font-semibold text-on-surface-variant">
                                Default
                              </span>
                            ) : null}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>

                <p className="text-sm text-slate-600">Reminders are sent for each session. Daily digests and agenda summaries are not available.</p>
              </Card>

              <Card variant="outline" className="gap-4 rounded-3xl">
                <SettingsToggle
                  title="Push reminders"
                  description="BUDS form reminders and local session alarms."
                  icon="notifications_active"
                  checked={preferences.pushNotificationsEnabled}
                  onChange={(checked) => update({ pushNotificationsEnabled: checked })}
                />
              </Card>
            </section>

            {error ? (
              <p role="alert" className="text-body-sm text-error">
                {error}
              </p>
            ) : null}
            {saved ? (
              <p role="status" className="flex items-center gap-1.5 text-label-md text-on-secondary-container">
                <MaterialIcon name="check_circle" size={18} filled />
                Settings saved.
              </p>
            ) : null}

            <Button type="submit" fullWidth className="h-14 rounded-full" disabled={saving}>
              {saving ? 'Saving…' : 'Save settings'}
            </Button>
          </form>
        )}
      </div>
  )
  return user?.role === 'instructor'
    ? <InstructorShell activeTab="account" instructorName={user.fullName} onNavigate={navigate} screenTitle="Settings" onBack={onBack}>{content}</InstructorShell>
    : <ParentShell activePath={PARENT_ACCOUNT_PATH} onNavigate={navigate} screenTitle="Settings" onBack={onBack}>{content}</ParentShell>
}
