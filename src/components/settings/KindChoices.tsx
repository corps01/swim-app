import { resolveEvent, type Category, type Role } from '../../../supabase/functions/_shared/notificationEvents'
import type { KindPreference, MessageChannel, MessagePreferences } from '../../lib/api/notificationPreferences'
import { channelLabels, isSentKind, kindTitle } from '../messages/messageLabels'
import { MaterialIcon, SectionCard } from '../ui'
import { WorkspaceTabs } from '../ui/WorkspaceTabs'

const columns: MessageChannel[] = ['in_app', 'push', 'email', 'sms']
const groups: { id: Category; label: string }[] = [{ id: 'schedule', label: 'Schedule' }, { id: 'bookings', label: 'Bookings' }, { id: 'payments', label: 'Payments' }, { id: 'account', label: 'Account' }]
export type { Category }

function Cell({ item, channel, off, title, onChange }: { item: KindPreference; channel: MessageChannel; off: boolean; title: string; onChange: (on: boolean) => void }) {
  const label = `${title}: ${channelLabels[channel]}`
  if (!item.channels.includes(channel)) return <span className="grid h-11 place-items-center text-slate-400"><span aria-hidden="true">–</span><span className="sr-only">Not available</span></span>
  if (channel === 'in_app' && item.required) return <span className="grid h-11 place-items-center text-slate-500"><MaterialIcon name="lock" size={18} /><span className="sr-only">Always on</span></span>
  return <label className={`grid h-11 w-full place-items-center ${off ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'}`}>
    <input type="checkbox" aria-label={label} className="size-5 accent-primary" checked={item[channel]} disabled={off} onChange={event => onChange(event.target.checked)} />
  </label>
}

/** One checkbox per notification and channel. A channel that is off for the account is dimmed. */
export function KindChoices({ preferences, role, group, onGroup, onChange }: {
  preferences: MessagePreferences; role: Role; group: string | null; onGroup: (group: Category) => void; onChange: (kind: string, channel: MessageChannel, on: boolean) => void
}) {
  const active = groups.find(item => item.id === group)?.id ?? 'schedule'
  const rows = preferences.kinds.filter(item => isSentKind(item.kind) && resolveEvent(item.kind, role)?.category === active)
    .map(item => ({ item, title: kindTitle(item.kind, role) })).sort((a, b) => a.title.localeCompare(b.title))
  const off = columns.filter(channel => !preferences.channels[channel])
  return <SectionCard title="What you get" icon="tune" description={off.length ? `${new Intl.ListFormat('en', { type: 'conjunction' }).format(off.map(channel => channelLabels[channel]))} ${off.length > 1 ? 'are' : 'is'} off above.` : undefined}>
    <WorkspaceTabs id="notice-group" label="Notification group" items={groups} active={active} className="grid-cols-4" onSelect={onGroup} />
    <div id="notice-group-panel" role="tabpanel" aria-labelledby={`notice-group-${active}`} className="mt-3">
      <table className="w-full table-fixed text-sm">
        <thead><tr><th scope="col" className="pb-1 text-left font-semibold text-slate-600">Notification</th>
          {columns.map(channel => <th key={channel} scope="col" className="w-11 pb-1 text-center text-xs font-semibold text-slate-600 sm:w-16">{channelLabels[channel]}</th>)}</tr></thead>
        <tbody>{rows.map(({ item, title }) => <tr key={item.kind} className="border-t border-border">
          <th scope="row" className="break-words py-2 pr-2 text-left font-normal text-slate-900">{title}</th>
          {columns.map(channel => <td key={channel} className="p-0"><Cell item={item} channel={channel} title={title} off={!preferences.channels[channel]} onChange={on => onChange(item.kind, channel, on)} /></td>)}
        </tr>)}</tbody>
      </table>
      {rows.some(({ item }) => item.required) && <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-600"><MaterialIcon name="lock" size={16} />Always kept in your inbox.</p>}
    </div>
  </SectionCard>
}
