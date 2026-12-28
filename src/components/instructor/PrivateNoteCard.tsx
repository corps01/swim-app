import { useEffect, useState } from 'react'
import { fetchStudentNote, saveStudentNote } from '../../lib/api/studentNotes'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, MaterialIcon } from '../ui'
import { ActionButton as Button } from '../ui/ActionButton'

/** A note only this instructor can read. Mount with a key per student. */
export function PrivateNoteCard({ instructorId, childId }: { instructorId: string; childId: string }) {
  const [saved, setSaved] = useState<string | null>()
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    void fetchStudentNote(childId).then(note => { if (active) { setSaved(note ? note.body : null); setError('') } })
      .catch(err => { if (active) setError(formatAppError(err)) })
    return () => { active = false }
  }, [childId, attempt])

  async function save() {
    if (draft === null) return
    setBusy(true)
    setError('')
    try {
      await saveStudentNote(instructorId, childId, draft)
      setSaved(draft.trim())
      setDraft(null)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setBusy(false)
    }
  }

  if (saved === null || (saved === undefined && !error)) return null
  return (
    <section aria-label="Private notes" className="grid gap-3 rounded-2xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-bold"><MaterialIcon name="lock" size={18} className="text-sky-800" />Private notes</h2>
          <p className="text-sm text-slate-600">Only you can see this. Families can’t.</p>
        </div>
        {draft === null && saved !== undefined && <Button variant="secondary" className="shrink-0" onClick={() => setDraft(saved)}>{saved ? 'Edit' : 'Add'}</Button>}
      </div>
      {error && <AlertMessage>{error}</AlertMessage>}
      {saved === undefined && <Button variant="secondary" className="justify-self-start" onClick={() => setAttempt(value => value + 1)}>Try again</Button>}
      {draft !== null ? <>
        <textarea aria-label="Private notes" rows={4} maxLength={4000} value={draft} disabled={busy} autoFocus
          onChange={event => setDraft(event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white p-3 text-base focus-visible:outline-2 focus-visible:outline-primary" />
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save note'}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => { setDraft(null); setError('') }}>Cancel</Button>
        </div>
      </> : saved && <p className="whitespace-pre-wrap break-words text-sm">{saved}</p>}
    </section>
  )
}
