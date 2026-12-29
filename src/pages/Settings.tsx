import { SkeletonRows } from '../components/ui/LoadingSkeleton'
import { useEffect, useState } from 'react'
import { Surface } from '@cladd-ui/react'
import { ParentShell } from '../components/navigation/ParentShell'
import { InstructorShell } from '../components/navigation/InstructorShell'
import { INSTRUCTOR_PAYMENT_PROVIDERS_PATH, INSTRUCTOR_ACCOUNT_PATH, INSTRUCTOR_BRANDING_PATH, INSTRUCTOR_COURSE_TYPES_PATH, INSTRUCTOR_LOCATIONS_PATH, INSTRUCTOR_PAYMENT_SETTINGS_PATH, INSTRUCTOR_PUBLIC_PAGE_PATH, NOTIFICATION_SETTINGS_PATH, PARENT_ACCOUNT_PATH, PARENT_PAYMENTS_PATH, SETTINGS_PATH } from '../lib/appNavigation'
import { SettingsToggle } from '../components/settings/SettingsToggle'
import { AlertMessage, Button, EmptyState, Input, MaterialIcon } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useNotificationPreferences } from '../hooks/useNotificationPreferences'
import { useAppPath } from '../hooks/useAppPath'
import { NOTIFY_BEFORE_HOURS_OPTIONS } from '../types/settings'

interface SettingsProps { onBack: () => void }
type SettingsTab = 'notifications' | 'teaching' | 'business'
interface SettingItem {
  title: string
  description: string
  icon: string
  keywords: string
  path: string
}

const notifications: SettingItem = {
  title: 'Notifications',
  description: 'Inbox alerts and Session reminders',
  icon: 'notifications',
  keywords: 'reminder settings push BUDS check-in in-app timing alarms',
  path: NOTIFICATION_SETTINGS_PATH,
}

const providers: SettingItem = {
  title: 'Payment connections',
  description: 'Stripe, Square and PayPal test accounts',
  icon: 'account_balance_wallet',
  keywords: 'stripe square card pay pal paypal billing checkout payouts payment provider merchant seller login sign in',
  path: INSTRUCTOR_PAYMENT_PROVIDERS_PATH,
}

const SETUP_GROUPS: Record<'teaching' | 'business', { title: string; items: SettingItem[] }> = {
  teaching: {
    title: 'Teaching setup',
    items: [
      { title: 'Locations', description: 'Addresses, maps, and photos', icon: 'location_on', keywords: 'pool venue address', path: INSTRUCTOR_LOCATIONS_PATH },
      { title: 'Course types', description: 'Course labels and default durations', icon: 'category', keywords: 'ISR refresher lesson', path: INSTRUCTOR_COURSE_TYPES_PATH },
    ],
  },
  business: {
    title: 'Business presence',
    items: [
      { title: 'Branding & terminology', description: 'Business name, logo, and student terms', icon: 'branding_watermark', keywords: 'brand white label', path: INSTRUCTOR_BRANDING_PATH },
      { title: 'Public instructor page', description: 'Profile, visible Courses, and share link', icon: 'public', keywords: 'profile website', path: INSTRUCTOR_PUBLIC_PAGE_PATH },
    ],
  },
}

const DETAIL_TITLES: Record<SettingsTab, string> = {
  notifications: 'Notification settings',
  teaching: SETUP_GROUPS.teaching.title,
  business: SETUP_GROUPS.business.title,
}

function matchesQuery(query: string, ...values: string[]) {
  const terms = query.trim().toLowerCase().split(/\s+/)
  const searchableText = values.join(' ').toLowerCase()
  return terms.every(term => searchableText.includes(term))
}

function SettingRow({ icon, title, description, onClick }: { icon: string; title: string; description: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
    <MaterialIcon name={icon} size={20} className="shrink-0 text-primary" />
    <span className="min-w-0 flex-1"><span className="block font-semibold text-on-surface">{title}</span><span className="block text-sm text-on-surface-variant">{description}</span></span>
    <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-on-surface-variant" />
  </button>
}

function SettingRows({ items, onNavigate, heading }: { items: SettingItem[]; onNavigate: (path: string) => void; heading?: string }) {
  return (
    <section>
      {heading && <h2 className="mb-2 px-1 text-base font-semibold text-on-surface">{heading}</h2>}
      <div className="divide-y divide-outline-variant/40 overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
        {items.map(({ path, icon, title, description }) => (
          <SettingRow key={path} icon={icon} title={title} description={description} onClick={() => onNavigate(path)} />
        ))}
      </div>
    </section>
  )
}

function NotificationsDetails() {
  const { user } = useAuth()
  const { preferences, loading, saving, error, saved, update, save } = useNotificationPreferences(user?.id)
  return (
    <Surface as="section" variant="transparent" outline={false} aria-labelledby="notification-preferences"
      className="w-full rounded-2xl border border-slate-200 bg-white text-primary"
      contentClassName="h-auto p-2 sm:p-4">
      <h2 id="notification-preferences" className="px-3 py-3 text-base font-semibold text-primary">
        How you get notified
      </h2>
      {loading || !preferences ? <SkeletonRows label="Loading notification settings…" count={3} /> : (
        <form onSubmit={event => { event.preventDefault(); void save() }}>
          <fieldset className="min-w-0 space-y-1" disabled={saving}>
            {preferences.inAppEnabled !== undefined && (
              <SettingsToggle title="In-app notifications" icon="notifications" tone="blue"
                description="Show new alerts in the bell and inbox. Turning this off keeps your history."
                checked={preferences.inAppEnabled} disabled={saving}
                onChange={checked => update({ inAppEnabled: checked })} />
            )}
            <SettingsToggle title="Push reminders" icon="notifications_active" tone="teal"
              description={user?.role === 'instructor'
                ? 'Get Session reminders on your device.'
                : 'Get check-in and Session reminders on your device.'}
              checked={preferences.pushNotificationsEnabled} disabled={saving}
              onChange={checked => update({ pushNotificationsEnabled: checked })} />
            <div className="rounded-xl bg-aqua-mist-strong p-3">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-900">
                  <MaterialIcon name="schedule" size={18} />
                </span>
                <div>
                  <h3 id="reminder-timing" className="text-sm font-semibold leading-5 text-primary">Reminder timing</h3>
                  <p className="mt-1 text-xs leading-[1.125rem] text-on-surface-variant">
                    Choose how long before a Session your device reminds you.
                  </p>
                </div>
              </div>
              <div role="radiogroup" aria-labelledby="reminder-timing"
                className="mt-2 grid grid-cols-2 gap-x-1 sm:ml-12 sm:flex sm:flex-wrap">
                {NOTIFY_BEFORE_HOURS_OPTIONS.map(option => (
                  <label key={option.value} className="flex min-h-11 cursor-pointer items-center">
                    <input type="radio" name="notify-before-hours" value={option.value}
                      checked={preferences.notifyBeforeHours === option.value}
                      onChange={() => update({ notifyBeforeHours: option.value })} className="peer sr-only" />
                    <span className="w-full rounded-full bg-white px-4 py-2 text-center text-xs font-semibold text-primary transition-colors hover:bg-secondary-fixed peer-checked:bg-primary peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                      {option.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </fieldset>
          {error && <div className="mt-3"><AlertMessage>{error}</AlertMessage></div>}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            {saved && <p role="status" className="flex items-center gap-1.5 px-2 text-xs font-semibold text-teal-900">
              <MaterialIcon name="check_circle" size={16} /> Settings saved
            </p>}
            <Button type="submit" size="sm" className="w-full sm:w-auto" disabled={saving}>
              {saving ? 'Saving…' : 'Save notification settings'}
            </Button>
          </div>
        </form>
      )}
    </Surface>
  )
}

export function Settings({ onBack }: SettingsProps) {
  const { user } = useAuth()
  const { search, navigate, replace, goBack } = useAppPath()
  const [query, setQuery] = useState('')
  const instructor = user?.role === 'instructor'
  const requestedTab = new URLSearchParams(search).get('tab')
  useEffect(() => {
    if (requestedTab === 'general') replace(instructor ? INSTRUCTOR_ACCOUNT_PATH : PARENT_ACCOUNT_PATH)
    if (requestedTab === 'payments') replace(instructor ? INSTRUCTOR_PAYMENT_SETTINGS_PATH : PARENT_PAYMENTS_PATH)
  }, [instructor, replace, requestedTab])
  const validTabs: SettingsTab[] = ['notifications', 'teaching', 'business']
  const roleCanViewTab = instructor || requestedTab === 'notifications'
  const tab = roleCanViewTab && validTabs.includes(requestedTab as SettingsTab) ? requestedTab as SettingsTab : null
  const groups = [
    { title: '', items: instructor ? [notifications, providers] : [notifications] },
    ...(instructor ? Object.values(SETUP_GROUPS) : []),
  ]
  const matchingGroups = groups
    .map(group => ({
      ...group,
      items: group.items.filter(item => matchesQuery(query, group.title, item.title, item.description, item.keywords)),
    }))
    .filter(group => group.items.length > 0)

  const content = <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-margin-screen pb-10 pt-5">
    {!tab ? <>
      {instructor && <>
        <label htmlFor="settings-search" className="sr-only">Search settings</label>
        <Input id="settings-search" type="text" inputMode="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder="Search settings" leadingIcon={<MaterialIcon name="search" size={20} />} clearable />
      </>}
      {matchingGroups.map(group => (
        <SettingRows key={group.title} items={group.items} heading={group.title} onNavigate={navigate} />
      ))}
      {!matchingGroups.length && <EmptyState icon="search_off" title="No settings found" />}
    </> : <>
      {tab === 'notifications' ? <NotificationsDetails /> : null}
      {(tab === 'teaching' || tab === 'business') && <SettingRows items={SETUP_GROUPS[tab].items} onNavigate={navigate} />}
    </>}
  </div>

  const title = tab ? DETAIL_TITLES[tab] : 'Settings'
  const handleBack = () => tab ? goBack(SETTINGS_PATH) : onBack()
  return instructor ? <InstructorShell activeTab="account" instructorName={user.fullName} onNavigate={navigate} screenTitle={title} onBack={handleBack}>{content}</InstructorShell> : <ParentShell contentHasPadding activePath={PARENT_ACCOUNT_PATH} onNavigate={navigate} screenTitle={title} onBack={handleBack}>{content}</ParentShell>
}
