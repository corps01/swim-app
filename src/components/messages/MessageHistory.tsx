import { useAppPath } from '../../hooks/useAppPath'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchAudienceOptions } from '../../lib/api/messageAudiences'
import { fetchMessageHistory, type DeliveryStatus, type MessageDelivery, type MessageRecord } from '../../lib/api/messages'
import { instructorFamilyPath, instructorMessagesPath } from '../../lib/appNavigation'
import { EmptyState, Field, Popup, StatusBadge } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { controlClass } from '../ui/styles'
import { LoadError } from './LoadError'
import { channelLabels, deliveryStates, familyKinds } from './messageLabels'

const at = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function Delivery({ item }: { item: MessageDelivery }) {
  const [tone, label] = deliveryStates[item.status]
  const notes = [item.reason, item.reason && item.next_attempt_at && `Next try ${at(item.next_attempt_at)}`, item.attempts > 1 && `${item.attempts} tries`].filter(Boolean)
  return <li className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
    <StatusBadge tone={tone}>{channelLabels[item.channel]}: {label}</StatusBadge>
    {notes.length > 0 && <span className="min-w-0 break-words text-slate-600">{notes.join(' · ')}</span>}
  </li>
}

function Message({ row, onNavigate }: { row: MessageRecord; onNavigate: (path: string) => void }) {
  const long = (row.body?.length ?? 0) > 180 || (row.body?.split('\n').length ?? 0) > 3
  return <li className="grid min-w-0 gap-2 break-words">
    <div>
      <h2 className="font-semibold text-slate-900">{row.title}</h2>
      <p className="text-sm text-slate-600">{[row.student, row.course, at(row.created_at)].filter(Boolean).join(' · ')}</p>
    </div>
    {row.body && <p className={`whitespace-pre-line text-sm text-slate-700 ${long ? 'line-clamp-3' : ''}`}>{row.body}</p>}
    <ul aria-label="Delivery" className="flex flex-wrap gap-x-4 gap-y-1.5">{row.deliveries.map(item => <Delivery key={item.channel} item={item} />)}</ul>
    <div className="-ml-3 flex flex-wrap">
      <ActionButton variant="ghost" size="sm" onClick={() => onNavigate(instructorFamilyPath(row.family.id, 'messages'))}>{row.family.name ?? 'Open family'}</ActionButton>
      {long && <Popup title={row.title} description={`To ${row.family.name ?? 'the family'} · ${at(row.created_at)}`}
        trigger={open => <ActionButton variant="ghost" size="sm" onClick={open}>Read full message</ActionButton>}>
        <p className="whitespace-pre-line break-words text-sm">{row.body}</p>
      </Popup>}
    </div>
  </li>
}

/** What this instructor's families were sent. Every filter and page is in the URL. */
export function MessageHistory({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { search, replace } = useAppPath()
  const query = new URLSearchParams(search)
  const status = Object.hasOwn(deliveryStates, query.get('status') ?? '') ? query.get('status') as DeliveryStatus : undefined
  const kind = familyKinds.some(item => item.kind === query.get('kind')) ? query.get('kind')! : undefined
  const familyId = query.get('family') ?? undefined, announcementId = query.get('announcement') ?? undefined
  const before = query.get('before'), id = query.get('id'), cursor = before && id && !Number.isNaN(Date.parse(before)) ? { before, id } : null
  const { data, error, reload } = useLoaded([status, kind, familyId, announcementId, cursor?.id].join('|'), () => fetchMessageHistory({ status, kind, familyId, announcementId, cursor }), true)
  const { data: options } = useLoaded('families', fetchAudienceOptions)
  const filtered = Boolean(status || kind || familyId || announcementId)
  function path(patch: Record<string, string>) {
    const next = new URLSearchParams(search)
    for (const key of ['before', 'id']) next.delete(key)
    for (const [key, value] of Object.entries(patch)) if (value) next.set(key, value); else next.delete(key)
    return instructorMessagesPath() + (next.size ? `?${next}` : '')
  }
  const families = options?.families ?? []
  return <div className="grid min-w-0 gap-5">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Field id="history-status" label="Status"><select id="history-status" className={controlClass} value={status ?? ''} onChange={event => replace(path({ status: event.target.value }))}>
        <option value="">Any status</option>{Object.entries(deliveryStates).map(([value, [, label]]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      <Field id="history-kind" label="Message"><select id="history-kind" className={controlClass} value={kind ?? ''} onChange={event => replace(path({ kind: event.target.value }))}>
        <option value="">All messages</option>{familyKinds.map(item => <option key={item.kind} value={item.kind}>{item.label}</option>)}</select></Field>
      <Field id="history-family" label="Family" className="col-span-2 sm:col-span-1"><select id="history-family" className={controlClass} value={familyId ?? ''} onChange={event => replace(path({ family: event.target.value }))}>
        <option value="">All families</option>
        {familyId && !families.some(family => family.id === familyId) && <option value={familyId}>{data?.rows[0]?.family.name ?? 'Chosen family'}</option>}
        {families.map(family => <option key={family.id} value={family.id}>{family.name ?? family.students.join(', ')}</option>)}</select></Field>
    </div>
    {announcementId && <div className="flex flex-wrap items-center gap-x-3 text-sm"><p>One announcement only.</p><ActionButton variant="ghost" size="sm" onClick={() => replace(path({ announcement: '' }))}>Show all messages</ActionButton></div>}
    {error ? <LoadError error={error} retry={reload} />
      : !data ? <SkeletonRows label="Loading messages" count={4} />
        : !data.rows.length ? <EmptyState icon="forum" title={cursor ? 'No earlier messages' : filtered ? 'No messages match' : 'No messages yet'}
          description={cursor || filtered ? undefined : 'Booking notices, reminders and your announcements appear here after they go out.'}
          action={cursor ? undefined : filtered ? <ActionButton variant="secondary" onClick={() => replace(instructorMessagesPath())}>Clear filters</ActionButton>
            : <ActionButton onClick={() => onNavigate(instructorMessagesPath('new'))}>Write an announcement</ActionButton>} />
          : <ul className="flat-list">{data.rows.map(row => <Message key={row.id} row={row} onNavigate={onNavigate} />)}</ul>}
    {(cursor || data?.next) && <nav aria-label="Message pages" className="flex flex-wrap gap-2">
      {cursor && <ActionButton variant="secondary" onClick={() => onNavigate(path({}))}>Newest</ActionButton>}
      {data?.next && <ActionButton variant="secondary" onClick={() => { onNavigate(path({ before: data.next!.before, id: data.next!.id })); window.scrollTo(0, 0) }}>Earlier messages</ActionButton>}
    </nav>}
  </div>
}
