import { useAutosave } from '../../hooks/useAutosave'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchChannelSetup } from '../../lib/api/messageAudiences'
import { fetchMessageTemplates, saveMessageTemplate, saveSessionReminders, type AnnouncementChannel, type MessageTemplates } from '../../lib/api/messages'
import { instructorMessagesPath } from '../../lib/appNavigation'
import { AlertMessage, SectionCard, Switch } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { LoadError } from './LoadError'
import { outsideChannels, setupNote } from './messageLabels'

const offsets = [{ id: '7d', label: '7 days before' }, { id: '24h', label: '24 hours before' }] as const

function Row({ label, note, checked, onChange }: { label: string; note?: string | null; checked: boolean; onChange: (on: boolean) => void }) {
  return <li className="flex min-h-11 items-center justify-between gap-4">
    <div className="min-w-0"><p className="font-semibold text-slate-900">{label}</p>{note && <p className="text-sm text-slate-600">{note}</p>}</div>
    <Switch label={label} checked={checked} onChange={onChange} />
  </li>
}

export function ReminderSettings({ onNavigate }: { onNavigate: (path: string) => void }) {
  const loaded = useLoaded('templates', fetchMessageTemplates), { data: setup } = useLoaded('setup', fetchChannelSetup)
  const { value: data, message, error, change } = useAutosave(loaded.data)
  if (!data) return loaded.error ? <LoadError error={loaded.error} retry={loaded.reload} /> : <SkeletonRows label="Loading reminders" count={4} />
  const { reminders } = data, reminder = (all: MessageTemplates, id: AnnouncementChannel) => all.kinds.find(item => item.kind === 'session_reminder')?.channels.find(item => item.channel === id)
  const switchOffset = (id: '7d' | '24h', label: string, on: boolean) => change(
    all => ({ ...all, reminders: { ...all.reminders, [id]: on } }),
    async all => ({ ...all, reminders: await saveSessionReminders({ ...all.reminders, [id]: on }) }),
    `Reminders ${label} are ${on ? 'on' : 'off'}.`)
  const switchChannel = (id: AnnouncementChannel, label: string, on: boolean) => change(
    all => ({ ...all, kinds: all.kinds.map(kind => kind.kind === 'session_reminder' ? { ...kind, channels: kind.channels.map(item => item.channel === id ? { ...item, enabled: on } : item) } : kind) }),
    all => saveMessageTemplate('session_reminder', id, { enabled: on, title: reminder(all, id)?.title, body: reminder(all, id)?.body }),
    `${label} reminders are ${on ? 'on' : 'off'}.`)
  const quiet = !reminders['7d'] && !reminders['24h']
  return <div className="grid max-w-3xl min-w-0 gap-6">
    <SectionCard title="Session reminders" icon="notifications_active" description="Families with a booked Session get these automatically.">
      <ul className="flat-list">{offsets.map(item => <Row key={item.id} label={item.label} checked={reminders[item.id]} onChange={on => switchOffset(item.id, item.label, on)} />)}</ul>
    </SectionCard>
    <SectionCard title="Send reminders by" icon="send" description={quiet ? 'Reminders are off, so nothing is sent.' : 'They also appear in the app unless a family turns them off.'}>
      <ul className="flat-list">{outsideChannels.map(item => <Row key={item.id} label={item.label} note={setupNote(item.id, setup)}
        checked={reminder(data, item.id)?.enabled ?? false} onChange={on => switchChannel(item.id, item.label, on)} />)}</ul>
    </SectionCard>
    {error && <AlertMessage>{error}</AlertMessage>}
    <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
      <ActionButton variant="secondary" onClick={() => onNavigate(`${instructorMessagesPath('templates')}?kind=session_reminder`)}>Edit reminder wording</ActionButton>
      <p role="status" className="text-sm text-slate-600">{message}</p>
    </div>
  </div>
}
