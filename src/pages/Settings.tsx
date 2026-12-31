import { useEffect, useState } from 'react'
import { ParentShell } from '../components/navigation/ParentShell'
import { InstructorShell } from '../components/navigation/InstructorShell'
import { INSTRUCTOR_COURSES_PATH, INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH, INSTRUCTOR_PAYMENT_PROVIDERS_PATH, INSTRUCTOR_ACCOUNT_PATH, INSTRUCTOR_BRANDING_PATH, INSTRUCTOR_COURSE_TYPES_PATH, INSTRUCTOR_LOCATIONS_PATH, INSTRUCTOR_MESSAGES_PATH, INSTRUCTOR_PAYMENT_SETTINGS_PATH, INSTRUCTOR_PUBLIC_PAGE_PATH, NOTIFICATION_SETTINGS_PATH, PARENT_ACCOUNT_PATH, PARENT_PAYMENTS_PATH, SETTINGS_PATH } from '../lib/appNavigation'
import { NotificationSettings } from '../components/settings/NotificationSettings'
import { EmptyState, Input, MaterialIcon } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useAppPath } from '../hooks/useAppPath'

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
  description: 'App, push, email, texts and quiet hours',
  icon: 'notifications',
  keywords: 'reminder settings push email sms text phone quiet hours BUDS check-in in-app timing alarms',
  path: NOTIFICATION_SETTINGS_PATH,
}

const messages: SettingItem = {
  title: 'Messages to families',
  description: 'Announcements, wording, reminders and delivery history',
  icon: 'forum',
  keywords: 'announcement template broadcast email text push reminder',
  path: INSTRUCTOR_MESSAGES_PATH,
}

const providers: SettingItem = {
  title: 'Payment connections',
  description: 'Stripe, Square and PayPal accounts',
  icon: 'account_balance_wallet',
  keywords: 'stripe square card pay pal paypal billing checkout payouts payment provider merchant seller login sign in',
  path: INSTRUCTOR_PAYMENT_PROVIDERS_PATH,
}

const documents: SettingItem = {
  title: 'Invoices & receipts',
  description: 'Design, business details, tax and signature',
  icon: 'receipt_long',
  keywords: 'invoice receipt document pdf logo billing',
  path: INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH,
}

const SETUP_GROUPS: Record<'teaching' | 'business', { title: string; items: SettingItem[] }> = {
  teaching: {
    title: 'Teaching setup',
    items: [
      { title: 'Locations', description: 'Addresses, entry details and gate codes', icon: 'location_on', keywords: 'pool venue map photo parking entry access gate code', path: INSTRUCTOR_LOCATIONS_PATH },
      { title: 'Course types', description: 'Course labels and default durations', icon: 'category', keywords: 'ISR refresher lesson', path: INSTRUCTOR_COURSE_TYPES_PATH },
      { title: 'Course rules and prices', description: 'Open a course to change its price, waitlist or cancellation policy', icon: 'menu_book', keywords: 'booking rules refund fee no-show capacity', path: INSTRUCTOR_COURSES_PATH },
    ],
  },
  business: {
    title: 'Business presence',
    items: [
      { title: 'Branding & terminology', description: 'Business name, logo and your word for students', icon: 'branding_watermark', keywords: 'brand white label', path: INSTRUCTOR_BRANDING_PATH },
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
  return <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 py-3 text-left transition-colors hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
    <MaterialIcon name={icon} size={20} className="shrink-0 text-primary" />
    <span className="min-w-0 flex-1"><span className="block font-semibold text-on-surface">{title}</span><span className="block text-sm text-on-surface-variant">{description}</span></span>
    <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-on-surface-variant" />
  </button>
}

function SettingRows({ items, onNavigate, heading }: { items: SettingItem[]; onNavigate: (path: string) => void; heading?: string }) {
  return (
    <section>
      {heading && <h2 className="mb-1 text-base font-semibold text-on-surface">{heading}</h2>}
      <div className="divide-y divide-outline-variant/40">
        {items.map(({ path, icon, title, description }) => (
          <SettingRow key={path} icon={icon} title={title} description={description} onClick={() => onNavigate(path)} />
        ))}
      </div>
    </section>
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
    { title: '', items: instructor ? [notifications, messages, providers, documents] : [notifications] },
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
      {tab === 'notifications' ? <NotificationSettings /> : null}
      {(tab === 'teaching' || tab === 'business') && <SettingRows items={SETUP_GROUPS[tab].items} onNavigate={navigate} />}
    </>}
  </div>

  const title = tab ? DETAIL_TITLES[tab] : 'Settings'
  const handleBack = () => tab ? goBack(SETTINGS_PATH) : onBack()
  return instructor ? <InstructorShell activeTab="account" instructorName={user.fullName} onNavigate={navigate} screenTitle={title} onBack={handleBack}>{content}</InstructorShell> : <ParentShell contentHasPadding activePath={PARENT_ACCOUNT_PATH} onNavigate={navigate} screenTitle={title} onBack={handleBack}>{content}</ParentShell>
}
