import { useEffect, useMemo, useState } from 'react'
import { ParentShell } from '../components/navigation/ParentShell'
import { InstructorShell } from '../components/navigation/InstructorShell'
import { instructorPaymentProviderPath, BUSINESS_SETTINGS_PATH, INSTRUCTOR_ACCOUNT_PATH, INSTRUCTOR_BRANDING_PATH, INSTRUCTOR_COURSE_TYPES_PATH, INSTRUCTOR_LOCATIONS_PATH, INSTRUCTOR_PAYMENT_SETTINGS_PATH, INSTRUCTOR_PUBLIC_PAGE_PATH, NOTIFICATION_SETTINGS_PATH, PARENT_ACCOUNT_PATH, PARENT_PAYMENTS_PATH, SETTINGS_PATH, TEACHING_SETTINGS_PATH } from '../lib/appNavigation'
import { SettingsToggle } from '../components/settings/SettingsToggle'
import { AlertMessage, Button, MaterialIcon, Spinner } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useNotificationPreferences } from '../hooks/useNotificationPreferences'
import { useAppPath } from '../hooks/useAppPath'
import { NOTIFY_BEFORE_HOURS_OPTIONS } from '../types/settings'

interface SettingsProps { onBack: () => void }
type SettingsTab = 'notifications' | 'teaching' | 'business'
type SettingsGroup = 'Notifications' | 'Teaching setup' | 'Business presence' | 'PayPal connection'
const GROUPS: Array<{ id: SettingsGroup; description: string; icon: string; path: string }> = [
  { id: 'Notifications', description: 'Session reminders and timing', icon: 'notifications', path: NOTIFICATION_SETTINGS_PATH },
  { id: 'PayPal connection', description: 'Connect your sandbox business account or check its status to receive booking payments.', icon: 'account_balance_wallet', path: instructorPaymentProviderPath('paypal') },
  { id: 'Teaching setup', description: 'Saved locations and Course types', icon: 'category', path: TEACHING_SETTINGS_PATH },
  { id: 'Business presence', description: 'Branding and your public page', icon: 'business', path: BUSINESS_SETTINGS_PATH },
]

const DETAIL_TITLES: Record<SettingsTab, string> = {
  notifications: 'Notifications',
  teaching: 'Teaching setup',
  business: 'Business presence',
}

function matchesQuery(query: string, ...values: string[]) {
  const normalized = query.trim().toLowerCase()
  return !normalized || values.join(' ').toLowerCase().includes(normalized)
}

function SettingRow({ icon, title, description, onClick }: { icon: string; title: string; description: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-container-low focus-visible:relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none">
    <MaterialIcon name={icon} size={20} className="shrink-0 text-primary" />
    <span className="min-w-0 flex-1"><span className="block font-semibold text-on-surface">{title}</span><span className="block text-sm text-on-surface-variant">{description}</span></span>
    <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-on-surface-variant" />
  </button>
}

function GroupHeading({ title, description }: { title: string; description: string }) {
  return <div className="mb-2 px-1"><h2 className="text-label-sm uppercase tracking-wide text-on-surface-variant">{title}</h2><p className="mt-1 text-body-sm text-on-surface-variant">{description}</p></div>
}

function NotificationsDetails() {
  const { user } = useAuth()
  const { preferences, loading, saving, error, saved, update, save } = useNotificationPreferences(user?.id)
  return <section>
    <GroupHeading title="Notifications" description="Choose when course reminders arrive." />
    <div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
      {loading || !preferences ? <div className="p-4"><Spinner label="Loading settings…" /></div> : <form onSubmit={event => { event.preventDefault(); void save() }}>
        <fieldset className="divide-y divide-outline-variant/40" disabled={saving}>
          <div className="px-4 py-4">
            <p className="mb-3 font-semibold text-on-surface">Reminder timing</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">{NOTIFY_BEFORE_HOURS_OPTIONS.map(option => <label key={option.value} className="flex min-h-11 cursor-pointer items-center gap-2 text-body-md text-on-surface"><input type="radio" name="notify-before-hours" checked={preferences.notifyBeforeHours === option.value} onChange={() => update({ notifyBeforeHours: option.value })} className="size-5 accent-primary" />{option.label}</label>)}</div>
            <Button type="submit" className="mt-3" disabled={saving}>{saving ? 'Saving…' : 'Save notification settings'}</Button>
          </div>
          <div className="px-4 py-3"><SettingsToggle title="Push reminders" description="BUDS form reminders and local session alarms." icon="notifications_active" checked={preferences.pushNotificationsEnabled} onChange={checked => update({ pushNotificationsEnabled: checked })} /></div>
        </fieldset>
      </form>}
      {error ? <div className="px-4 pb-3"><AlertMessage>{error}</AlertMessage></div> : null}
      {saved ? <p role="status" className="px-4 pb-3 text-body-sm text-on-secondary-container">Settings saved.</p> : null}
    </div>
  </section>
}

function BusinessDetails({ onNavigate }: { onNavigate: (path: string) => void }) {
  return <section><GroupHeading title="Business presence" description="Choose how families see your business and public profile." /><div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest divide-y divide-outline-variant/40"><SettingRow icon="branding_watermark" title="Branding & terminology" description="Business name, logo, and student terms" onClick={() => onNavigate(INSTRUCTOR_BRANDING_PATH)} /><SettingRow icon="public" title="Public instructor page" description="Profile, visible Courses, and share link" onClick={() => onNavigate(INSTRUCTOR_PUBLIC_PAGE_PATH)} /></div></section>
}

function TeachingDetails({ onNavigate }: { onNavigate: (path: string) => void }) {
  return <section><GroupHeading title="Teaching setup" description="Reuse these details when you create or edit Courses." /><div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest divide-y divide-outline-variant/40"><SettingRow icon="location_on" title="Locations" description="Pool addresses, maps, and photos" onClick={() => onNavigate(INSTRUCTOR_LOCATIONS_PATH)} /><SettingRow icon="category" title="Course types" description="Reusable Course labels and duration defaults" onClick={() => onNavigate(INSTRUCTOR_COURSE_TYPES_PATH)} /></div></section>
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
  const visibleGroups = useMemo(() => instructor ? GROUPS : GROUPS.filter(group => group.id === 'Notifications'), [instructor])
  const groupItems = (group: SettingsGroup) => {
    if (group === 'Notifications') return [{ title: 'Reminder settings', description: 'Session reminders and timing', icon: 'notifications', keywords: 'push alerts BUDS', path: NOTIFICATION_SETTINGS_PATH }]
    if (group === 'PayPal connection') return [{ title: 'Connect PayPal', description: 'Receive payments', keywords: 'pay pal billing checkout payouts payment provider merchant seller login sign in' }]
    if (group === 'Teaching setup') return [{ title: 'Locations', description: 'Pool addresses, maps, and photos', keywords: 'address location', path: TEACHING_SETTINGS_PATH }, { title: 'Course types', description: 'Reusable Course labels and defaults', keywords: 'ISR refresher course', path: TEACHING_SETTINGS_PATH }]
    return [{ title: 'Branding & terminology', description: 'Business name, logo, and student terms', keywords: 'brand', path: BUSINESS_SETTINGS_PATH }, { title: 'Public instructor page', description: 'Profile and share link', keywords: 'public share', path: BUSINESS_SETTINGS_PATH }]
  }
  const visibleItems = (group: { id: SettingsGroup; description: string }) => groupItems(group.id).filter(item => matchesQuery(query, group.id, group.description, item.title, item.description, item.keywords))

  const content = <div className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-margin-screen pb-10 pt-5">
    {!tab ? <>
      {instructor ? <header><div className="relative"><MaterialIcon name="search" size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search settings" aria-label="Search settings" className="h-12 w-full rounded-full border border-outline-variant/40 bg-surface-container-low px-11 pr-12 text-body-md text-on-surface outline-none placeholder:text-on-surface-variant focus:border-primary" />{query ? <button type="button" onClick={() => setQuery('')} aria-label="Clear settings search" className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><MaterialIcon name="close" size={18} /></button> : null}</div></header> : null}
      {visibleGroups.map(group => {
        const items = visibleItems(group)
        if (!items.length) return null
        return <section key={group.id}><div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest"><SettingRow icon={group.icon} title={group.id} description={group.description} onClick={() => navigate(group.path)} /></div></section>
      })}
      {query && !visibleGroups.some(group => visibleItems(group).length > 0) ? <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-6 text-center"><MaterialIcon name="search_off" size={28} className="mx-auto text-on-surface-variant" /><h2 className="mt-2 font-bold text-on-surface">No settings found</h2><p className="mt-1 text-sm text-on-surface-variant">Try PayPal, reminders, branding, locations, Course types, or public page.</p></section> : null}
    </> : <>
      {tab === 'notifications' ? <NotificationsDetails /> : null}
      {tab === 'teaching' && instructor ? <TeachingDetails onNavigate={navigate} /> : null}
      {tab === 'business' && instructor ? <BusinessDetails onNavigate={navigate} /> : null}
    </>}
  </div>

  const title = tab ? DETAIL_TITLES[tab] : 'Settings'
  const handleBack = () => tab ? goBack(SETTINGS_PATH) : onBack()
  return instructor ? <InstructorShell activeTab="account" instructorName={user.fullName} onNavigate={navigate} screenTitle={title} onBack={handleBack}>{content}</InstructorShell> : <ParentShell activePath={PARENT_ACCOUNT_PATH} onNavigate={navigate} screenTitle={title} onBack={handleBack}>{content}</ParentShell>
}
