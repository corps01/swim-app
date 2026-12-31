import { useId, useState } from 'react'
import { useStudentWords } from '../../contexts/useStudentWords'
import { useSessionEnded } from '../../hooks/useSessionEnded'
import type { InstructorSession } from '../../lib/api/schedule'
import { setSessionComplete, type SessionCompletion } from '../../lib/api/sessionCompletion'
import { instantLabel } from '../../lib/scheduleText'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, Field, Input, MaterialIcon, StatusBadge } from '../ui'
import { ActionButton } from '../ui/ActionButton'

function MissingRecords({ missing }: { missing: SessionCompletion['missing'] }) {
  const words = useStudentWords()
  const names = (list: string[]) => list.length > 3 ? words.count(list.length) : list.join(', ')
  const lines = [['Attendance not marked', missing.attendance], ['Daily check-in missing', missing.buds], ['No progress note', missing.progress]] as const
  const shown = lines.filter(([, list]) => list.length)
  return shown.length ? <ul aria-label="Missing records" className="space-y-1 text-sm text-slate-700">
    {shown.map(([label, list]) => <li key={label} className="flex items-start gap-1.5">
      <MaterialIcon name="pending_actions" size={18} className="mt-px shrink-0 text-amber-700" /><span className="min-w-0 break-words">{label}: {names(list)}</span>
    </li>)}
  </ul> : null
}

/**
 * One tap after the Session ends. Shows nothing before that, or for a cancelled Session.
 * Load `completion` with fetchSessionCompletions; `onChange` gets the saved record.
 */
export function SessionComplete({ session, completion, onChange, compact = false }: {
  session: InstructorSession; completion?: SessionCompletion | null; onChange: (completion: SessionCompletion) => void; compact?: boolean
}) {
  const ended = useSessionEnded(session.ends_at), noteId = useId()
  const [saving, setSaving] = useState(false), [error, setError] = useState<string | null>(null)
  const [undoing, setUndoing] = useState(false), [note, setNote] = useState('')
  const done = completion?.completed_at ?? null
  if (!ended || session.cancelled) return null

  async function save(complete: boolean) {
    if (saving) return
    setSaving(true); setError(null)
    try {
      onChange(await setSessionComplete(session, complete, note.trim() || undefined))
      setUndoing(false); setNote('')
    } catch (problem) { setError(formatAppError(problem)) } finally { setSaving(false) }
  }

  const history = completion?.history ?? [], last = history.at(-1)
  return <div className="flex min-w-0 flex-col gap-3" aria-busy={saving}>
    {done && <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
      <StatusBadge tone="positive"><MaterialIcon name="check_circle" size={16} className="mr-1" />Session complete</StatusBadge>
      <span className="text-sm text-slate-600">{instantLabel(done, session.timezone)}</span>
      {!undoing && <ActionButton variant="ghost" className="ml-auto" onClick={() => setUndoing(true)}>Undo complete</ActionButton>}
    </div>}
    {completion && <MissingRecords missing={completion.missing} />}
    {undoing && done && <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); void save(false) }}>
      <Field id={noteId} label="Reason (optional)"><Input id={noteId} autoFocus maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></Field>
      <div className="flex flex-wrap justify-end gap-2">
        <ActionButton variant="ghost" disabled={saving} onClick={() => setUndoing(false)}>Keep complete</ActionButton>
        <ActionButton type="submit" variant="secondary" disabled={saving}>{saving ? 'Saving…' : 'Mark not complete'}</ActionButton>
      </div>
    </form>}
    {error && <AlertMessage>Not saved. {error}</AlertMessage>}
    {!done && <ActionButton variant={compact ? 'secondary' : 'primary'} disabled={saving} onClick={() => void save(true)} className="w-full sm:w-auto sm:self-start"
      leadingIcon={<MaterialIcon name={saving ? 'sync' : 'task_alt'} size={20} />}>{saving ? 'Saving…' : error ? 'Try again' : 'Mark Session complete'}</ActionButton>}
    {!compact && last && <p className="text-xs text-slate-500">
      Marked not complete {instantLabel(last.undone_at, session.timezone)}{last.note ? `: ${last.note}` : '.'}
    </p>}
    <span role="status" className="sr-only">{saving ? 'Saving' : done ? 'Session is marked complete' : last ? 'Session is not complete' : ''}</span>
  </div>
}
