import { useRef, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { useLoaded } from '../../hooks/useLoaded'
import { announcementAudience, type Audience } from '../../lib/api/messageAudiences'
import { deleteAnnouncement, fetchAnnouncement, fetchAnnouncements, type Announcement } from '../../lib/api/messages'
import { instructorMessagesPath } from '../../lib/appNavigation'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, EmptyState, SectionCard } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { AnnouncementForm } from './AnnouncementForm'
import { AnnouncementReview, AnnouncementSent } from './AnnouncementReview'
import { LoadError } from './LoadError'
import { audienceLabel, familyCount } from './messageLabels'

const path = instructorMessagesPath('new')
const draftPath = (id: string, review = false) => `${path}?${new URLSearchParams({ draft: id, ...(review && { step: 'review' }) })}`

function DraftRow({ draft, onOpen, onDeleted }: { draft: Announcement; onOpen: () => void; onDeleted: () => void }) {
  const [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), working = useRef(false)
  async function remove() {
    if (working.current) return
    working.current = true; setBusy(true); setError('')
    try { await deleteAnnouncement(draft.id); onDeleted() } catch (cause) { setError(formatAppError(cause)); working.current = false; setBusy(false) }
  }
  return <li className="grid min-w-0 gap-2">
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="min-w-0"><p className="break-words font-semibold">{draft.title}</p><p className="break-words text-sm text-slate-600">{audienceLabel(announcementAudience(draft))}</p></div>
      {asking ? <div className="flex flex-wrap gap-2"><ActionButton variant="ghost" autoFocus disabled={busy} onClick={() => setAsking(false)}>Keep</ActionButton>
        <ActionButton disabled={busy} className="!bg-red-600 hover:!bg-red-700" onClick={() => void remove()}>{busy ? 'Deleting…' : 'Delete draft'}</ActionButton></div>
        : <div className="flex flex-wrap gap-2"><ActionButton variant="secondary" onClick={onOpen} aria-label={`Open draft ${draft.title}`}>Open</ActionButton><ActionButton variant="ghost" onClick={() => setAsking(true)} aria-label={`Delete draft ${draft.title}`}>Delete</ActionButton></div>}
    </div>
    {error && <AlertMessage>{error}</AlertMessage>}
  </li>
}

function Announcements({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { data, error, reload } = useLoaded('announcements', fetchAnnouncements)
  if (error && !data) return <LoadError error={error} retry={reload} />
  const drafts = data?.filter(item => item.status === 'draft') ?? [], sent = data?.filter(item => item.status === 'sent').slice(0, 10) ?? []
  return <>
    {drafts.length > 0 && <SectionCard title="Drafts" icon="draft" count={drafts.length}><ul className="flat-list">{drafts.map(item => <DraftRow key={item.id} draft={item} onOpen={() => onNavigate(draftPath(item.id))} onDeleted={reload} />)}</ul></SectionCard>}
    {sent.length > 0 && <SectionCard title="Sent" icon="campaign"><ul className="flat-list">{sent.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="min-w-0"><p className="break-words font-semibold">{item.title}</p>
        <p className="break-words text-sm text-slate-600">{familyCount(item.recipients ?? 0)} · {new Date(item.sent_at ?? item.updated_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p></div>
      <ActionButton variant="secondary" onClick={() => onNavigate(draftPath(item.id))} aria-label={`Open ${item.title}`}>Open</ActionButton></li>)}</ul></SectionCard>}
  </>
}

/** `family`, `course` (with `session` and `start`) or `location` in the URL choose the audience for a new message. */
function startingAudience(query: URLSearchParams): Audience | undefined {
  const family = query.get('family'), course = query.get('course'), date = query.get('session'), start = query.get('start'), location = query.get('location')
  if (family) return { kind: 'selected', family_ids: [family] }
  if (course && date && start) return { kind: 'session', course_id: course, date, start: start.slice(0, 5) }
  if (course) return { kind: 'courses', course_ids: [course] }
  if (location) return { kind: 'location', location_id: location }
}

export function AnnouncementComposer({ onNavigate, onDirty }: { onNavigate: (path: string) => void; onDirty: (dirty: boolean) => void }) {
  const { search, navigate, replace, goBack } = useAppPath()
  const query = new URLSearchParams(search), id = query.get('draft'), review = query.get('step') === 'review'
  const { data, error, reload } = useLoaded(id, () => fetchAnnouncement(id!))
  // A value just returned by a save or send is newer than the one loaded for this address.
  const [latest, setLatest] = useState<Announcement>()
  const loaded = data !== undefined ? data : undefined, item = latest?.id === id && (!loaded || latest.updated_at > loaded.updated_at) ? latest : loaded
  function saved(next: Announcement, preview: boolean) {
    setLatest(next)
    replace(draftPath(next.id))
    if (preview) { navigate(draftPath(next.id, true)); window.scrollTo(0, 0) }
  }
  if (!id) return <div className="grid min-w-0 gap-8"><AnnouncementForm key={search} audience={startingAudience(query)} onSaved={saved} onDirty={onDirty} /><Announcements onNavigate={onNavigate} /></div>
  if (item === undefined) return error ? <LoadError error={error} retry={reload} /> : <SkeletonRows label="Loading announcement" count={4} />
  if (item === null) return <EmptyState icon="draft" title="This announcement isn’t here" description="It may have been deleted." action={<ActionButton onClick={() => replace(path)}>Write a new one</ActionButton>} />
  if (item.status === 'sent') return <AnnouncementSent sent={item} reload={reload} onNavigate={onNavigate} />
  if (review) return <AnnouncementReview key={item.updated_at} draft={item} onEdit={() => goBack(draftPath(id))} onNavigate={onNavigate} onSent={sent => { setLatest(sent); replace(draftPath(id)); window.scrollTo(0, 0) }} />
  return <div className="grid min-w-0 gap-4">
    {latest?.id === id && <p role="status" className="text-sm text-slate-600">Draft saved.</p>}
    <AnnouncementForm key={item.updated_at} draft={item} audience={announcementAudience(item)} onSaved={saved} onDirty={onDirty} />
  </div>
}
