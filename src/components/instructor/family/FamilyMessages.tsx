import { useAppPath } from '../../../hooks/useAppPath'
import { useLoaded } from '../../../hooks/useLoaded'
import { fetchFamilyMessages } from '../../../lib/api/families'
import { instructorFamilyPath, instructorMessagesPath } from '../../../lib/appNavigation'
import { formatAppError } from '../../../lib/errors'
import { AlertMessage, EmptyState, SectionCard, StatusBadge, type StatusTone } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonRows } from '../../ui/LoadingSkeleton'

const channels: Record<string, string> = { in_app: 'App', push: 'Push', email: 'Email', sms: 'Text' }
const statuses: Record<string, [StatusTone, string]> = {
  queued: ['neutral', 'waiting'], sending: ['neutral', 'sending'], sent: ['positive', 'sent'], delivered: ['positive', 'delivered'], failed: ['danger', 'failed'],
  disabled_by_user: ['neutral', 'turned off by family'], skipped_no_token: ['neutral', 'no device'], skipped_no_contact: ['neutral', 'no contact details'],
  skipped_unconfigured: ['neutral', 'not set up'], skipped_policy: ['neutral', 'not sent'],
}
const label = (status: string) => statuses[status] ?? ['neutral', status.replaceAll('_', ' ')]

export function FamilyMessages({ parentId, onNavigate }: { parentId: string; onNavigate: (path: string) => void }) {
  const { search } = useAppPath()
  const query = new URLSearchParams(search), at = query.get('before'), id = query.get('id'), before = at && id && !Number.isNaN(Date.parse(at)) ? { at, id } : undefined
  const { data, error, reload } = useLoaded([parentId, before?.id].join(), () => fetchFamilyMessages(parentId, before), true)
  const last = data?.rows.at(-1), path = instructorFamilyPath(parentId, 'messages')
  return <SectionCard title="Sent to this family" icon="forum" action={<ActionButton size="sm" onClick={() => onNavigate(`${instructorMessagesPath('new')}?family=${parentId}`)}>New message</ActionButton>}>
    {error ? <div className="grid justify-items-start gap-2"><AlertMessage>{formatAppError(error)}</AlertMessage><ActionButton variant="secondary" onClick={reload}>Retry</ActionButton></div>
      : !data ? <SkeletonRows label="Loading messages" count={4} />
        : !data.rows.length ? <EmptyState icon="forum" title={before ? 'No earlier messages' : 'No messages yet'} />
          : <ul className="flat-list">{data.rows.map(row => <li key={row.id} className="grid min-w-0 gap-1.5 break-words text-sm">
            <p className="font-semibold text-slate-900">{row.title}</p>
            {row.body && <p className="whitespace-pre-line">{row.body}</p>}
            <p className="text-slate-600">{new Date(row.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p>
            {row.deliveries.length > 0 && <ul aria-label="Delivery" className="flex flex-wrap gap-1.5">{row.deliveries.map(item => <li key={item.channel}><StatusBadge tone={label(item.status)[0]}>{channels[item.channel] ?? item.channel}: {label(item.status)[1]}</StatusBadge></li>)}</ul>}
          </li>)}</ul>}
    {(before || data?.more) && <div className="mt-4 flex flex-wrap gap-2">
      {before && <ActionButton variant="secondary" onClick={() => onNavigate(path)}>Newest</ActionButton>}
      {data?.more && last && <ActionButton variant="secondary" onClick={() => onNavigate(`${path}?${new URLSearchParams({ before: last.created_at, id: last.id })}`)}>Earlier messages</ActionButton>}
    </div>}
  </SectionCard>
}
