import { useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { useOnline } from '../../hooks/useOnline'
import { INSTRUCTOR_PROGRESS_QUEUE_PATH, instructorProgressLogPath } from '../../lib/appNavigation'
import { formatAppError } from '../../lib/errors'
import { discardNote, editNote, retryNote, type OutboxNote } from '../../lib/progressOutbox'
import { AlertMessage, Popup, StatusBadge, type StatusTone } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { ProgressPhoto } from './ProgressPhoto'

const when = (at: number) => new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(at)

function status(note: OutboxNote, online: boolean): [StatusTone, string] {
  if (note.state === 'synced') return ['positive', 'Posted']
  if (note.state === 'draft') return ['neutral', 'Draft']
  if (note.state === 'failed') return ['danger', 'Not sent']
  if (note.state === 'uploading') return ['attention', note.photos.length ? `Uploading ${note.photos.filter(photo => photo.path).length} of ${note.photos.length}` : 'Sending']
  return ['attention', online ? 'Waiting to send' : 'Waiting for a connection']
}

function QueueRow({ note }: { note: OutboxNote }) {
  const { navigate } = useAppPath()
  const online = useOnline()
  const [busy, setBusy] = useState<'retry' | 'edit' | 'discard' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tone, label] = status(note, online)
  const sending = note.state === 'uploading' || busy === 'retry'
  async function act(kind: 'retry' | 'edit' | 'discard', work: () => Promise<unknown>) {
    if (busy) return
    setBusy(kind); setError(null)
    try { await work() } catch (problem) { setError(formatAppError(problem)) } finally { setBusy(null) }
  }
  const open = () => act('edit', async () => {
    await editNote(note.ownerId, note.id)
    navigate(instructorProgressLogPath({ childId: note.childId, courseId: note.courseId, date: note.date, returnTo: INSTRUCTOR_PROGRESS_QUEUE_PATH }))
  })
  return <li className="min-w-0">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="break-words font-semibold text-slate-900">{note.studentName}</p>
        <p className="text-sm text-slate-600">{[note.courseName, when(note.state === 'draft' ? note.updatedAt : note.writtenAt)].filter(Boolean).join(' · ')}</p>
      </div>
      <StatusBadge tone={tone} className="shrink-0">{label}</StatusBadge>
    </div>
    {note.note ? <p className="mt-2 line-clamp-3 whitespace-pre-line break-words text-sm text-slate-900">{note.note}</p> : null}
    {note.photos.length ? <div className="mt-2 flex flex-wrap gap-2">
      {note.photos.map((photo, index) => <ProgressPhoto key={photo.id} blob={photo.blob} alt={`Photo ${index + 1}`} className="size-14 rounded-lg bg-slate-100 object-cover" />)}
    </div> : null}
    {note.error ? <p role="status" className="mt-2 text-sm text-slate-900">{note.error}</p> : null}
    {error ? <AlertMessage className="mt-2">{error}</AlertMessage> : null}
    {note.state === 'synced' ? null : <div className="mt-3 flex flex-wrap gap-2">
      {note.state === 'draft' ? <ActionButton size="sm" disabled={busy !== null} onClick={() => void open()}>Open draft</ActionButton> : <>
        <ActionButton size="sm" disabled={sending || busy !== null} onClick={() => void act('retry', () => retryNote(note.ownerId, note.id))}>
          {sending ? 'Sending…' : note.state === 'failed' ? 'Try again' : 'Send now'}
        </ActionButton>
        {note.maybePosted ? null : <ActionButton size="sm" variant="secondary" disabled={sending || busy !== null} onClick={() => void open()}>Edit</ActionButton>}
      </>}
      <Popup title={note.state === 'draft' ? 'Discard this draft?' : 'Discard this note?'} trigger={show =>
        <ActionButton size="sm" variant="ghost" disabled={note.posting || busy !== null} onClick={show}>{busy === 'discard' ? 'Discarding…' : 'Discard'}</ActionButton>}>
        {close => <>
          <p className="text-sm text-slate-700">The note{note.photos.length ? ' and its photos' : ''} for {note.studentName} will be deleted from this device and won’t be posted.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton onClick={() => { close(); void act('discard', () => discardNote(note.ownerId, note.id)) }}>Discard {note.state === 'draft' ? 'draft' : 'note'}</ActionButton>
            <ActionButton variant="secondary" onClick={close}>Keep it</ActionButton>
          </div>
        </>}
      </Popup>
    </div>}
  </li>
}

export function ProgressQueueList({ notes, label }: { notes: OutboxNote[]; label: string }) {
  return <ul aria-label={label} className="flat-list">{notes.map(note => <QueueRow key={note.id} note={note} />)}</ul>
}
