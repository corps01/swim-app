import type { ReactNode } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useAutosave } from '../../hooks/useAutosave'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchChannelSetup } from '../../lib/api/messageAudiences'
import { fetchMessagePreferences, saveMessageChannel, saveMessageKinds, type MessageChannel } from '../../lib/api/notificationPreferences'
import { NOTIFICATION_SETTINGS_PATH } from '../../lib/appNavigation'
import { APP_NAME } from '../../lib/brand'
import { LoadError } from '../messages/LoadError'
import { setupNote } from '../messages/messageLabels'
import { AlertMessage, SectionCard, StatusBadge, Switch } from '../ui'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { KindChoices } from './KindChoices'
import { PhoneAlarm } from './PhoneAlarm'
import { PhoneContact } from './PhoneContact'
import { QuietHours } from './QuietHours'

const agreed = (iso: string | null) => iso ? `You agreed on ${new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })}.` : ''

function Channel({ title, note, contact, checked, disabled, onChange, children }: {
  title: string; note?: string | null; contact?: ReactNode; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void; children?: ReactNode
}) {
  return <li className="grid min-w-0 gap-2">
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0 pt-2.5 text-sm"><p className="font-semibold text-slate-900">{title}</p>{contact}{note && <p className="mt-0.5 text-slate-600">{note}</p>}</div>
      <Switch label={title} checked={checked} disabled={disabled} onChange={onChange} />
    </div>
    {children}
  </li>
}
const Contact = ({ value, verified }: { value: string; verified: boolean }) => <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1"><span className="break-all">{value}</span>
  <StatusBadge tone={verified ? 'positive' : 'attention'}>{verified ? 'Confirmed' : 'Not confirmed'}</StatusBadge></p>

/** Channels, quiet hours and single notifications for the signed-in person. Switches save themselves. */
export function NotificationSettings() {
  const { user } = useAuth()
  const { search, replace } = useAppPath()
  const loaded = useLoaded(user?.id ?? null, fetchMessagePreferences), { data: setup } = useLoaded('setup', fetchChannelSetup)
  const { value, message, error, change, accept } = useAutosave(loaded.data)
  if (!user) return null
  if (!value) return loaded.error ? <LoadError error={loaded.error} retry={loaded.reload} /> : <SkeletonRows label="Loading notification settings" count={5} />
  const { channels, email, sms } = value
  const turn = (channel: MessageChannel, label: string, on: boolean) => change(now => ({ ...now, channels: { ...now.channels, [channel]: on } }), () => saveMessageChannel(channel, on), `${label} ${on ? 'on' : 'off'}.`)
  const note = (channel: MessageChannel, text: string) => setupNote(channel, setup) ?? text
  return <div className="grid min-w-0 gap-6">
    <SectionCard title="How you get them" icon="notifications">
      <ul className="flat-list">
        <Channel title="In the app" checked={channels.in_app} onChange={on => turn('in_app', 'App notifications are', on)} note="Booking, schedule and payment notices always stay in your inbox." />
        <Channel title="Push notifications" checked={channels.push} onChange={on => turn('push', 'Push notifications are', on)} note={note('push', 'For phones with the app signed in.')} />
        <Channel title="Email" checked={channels.email} disabled={!email.verified && !channels.email} onChange={on => turn('email', 'Emails are', on)}
          contact={email.address && <Contact value={email.address} verified={email.verified} />}
          note={[setupNote('email', setup), !email.verified ? 'Confirm this address first, using the link in your sign-up email.' : channels.email ? agreed(email.consent_at) : `Turning this on agrees to email about your ${APP_NAME} account.`].filter(Boolean).join(' ')} />
        <Channel title="Text messages" checked={channels.sms} disabled={!sms.verified && !channels.sms} onChange={on => turn('sms', 'Texts are', on)}
          contact={sms.phone && <Contact value={sms.phone} verified={sms.verified} />}
          note={[setupNote('sms', setup), !sms.verified ? 'Confirm a mobile number first.' : channels.sms ? `${agreed(sms.consent_at)} Reply STOP to any text to stop them.` : `Turning this on agrees to texts about your ${APP_NAME} account. Message and data rates may apply.`].filter(Boolean).join(' ')}>
          <div><PhoneContact current={sms.phone} onConfirmed={() => { void fetchMessagePreferences().then(accept, loaded.reload) }} /></div>
        </Channel>
      </ul>
      {error && <AlertMessage className="mt-4">{error}</AlertMessage>}
      <p role="status" className="mt-2 min-h-5 text-sm text-slate-600">{message}</p>
    </SectionCard>
    <QuietHours quiet={value.quiet} onSaved={accept} />
    {user.role === 'parent' && <PhoneAlarm userId={user.id} push={channels.push} />}
    <KindChoices preferences={value} role={user.role} group={new URLSearchParams(search).get('group')} onGroup={group => replace(`${NOTIFICATION_SETTINGS_PATH}&group=${group}`)}
      onChange={(kind, channel, on) => change(now => ({ ...now, kinds: now.kinds.map(item => item.kind === kind ? { ...item, [channel]: on } : item) }), () => saveMessageKinds([kind], channel, on), 'Choices saved.')} />
    {(error || message) && <p aria-hidden="true" className="text-sm text-slate-600">{error || message}</p>}
  </div>
}
