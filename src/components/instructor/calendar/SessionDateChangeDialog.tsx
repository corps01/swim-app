import { useEffect, useState } from 'react'
import type { CalendarSession } from '../../../lib/instructorCalendar'
import { deleteCourseScheduleException, saveCourseScheduleException } from '../../../lib/api/courseSchedule'
import { formatAppError } from '../../../lib/errors'
import { ActionButton } from '../../ui/ActionButton'
import { MaterialIcon } from '../../ui'

export function SessionDateChangeDialog({ session, onClose, onSaved }: {
  session: CalendarSession
  onClose: () => void
  onSaved: () => void
}) {
  const [cancelled, setCancelled] = useState(session.cancelled)
  const [startTime, setStartTime] = useState(session.start.slice(0, 5))
  const [endTime, setEndTime] = useState(session.end.slice(0, 5))
  const [note, setNote] = useState(session.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmRestore, setConfirmRestore] = useState(false)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  async function save() {
    setBusy(true)
    setError('')
    try {
      await saveCourseScheduleException({
        courseId: session.courseId,
        date: session.date,
        cancelled,
        startTime,
        endTime,
        note,
      })
      onSaved()
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setBusy(false)
    }
  }

  async function restore() {
    setBusy(true)
    setError('')
    try {
      await deleteCourseScheduleException(session.courseId, session.date)
      onSaved()
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setBusy(false)
      setConfirmRestore(false)
    }
  }

  return <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <section role="dialog" aria-modal="true" aria-labelledby="session-change-title" className="max-h-[90svh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-outline-variant bg-surface p-4 shadow-xl sm:rounded-2xl sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div><h2 id="session-change-title" className="text-title-lg font-bold text-text-primary">Change this Session</h2><p className="mt-1 text-sm text-text-secondary">{session.courseName} · {session.date} · {session.timezone}</p></div>
        <button type="button" aria-label="Close" disabled={busy} onClick={onClose} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><MaterialIcon name="close" size={20}/></button>
      </div>
      <p className="mt-3 rounded-lg bg-surface-container px-3 py-2 text-sm text-text-secondary">This affects every enrolled student in this Course on this date. Parents will see an in-app notice.</p>
      <fieldset className="mt-4 space-y-2"><legend className="mb-1 text-sm font-semibold text-text-primary">What should happen?</legend>
        <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3"><input type="radio" name="session-change-kind" checked={!cancelled} onChange={() => setCancelled(false)} className="size-4 accent-primary"/><span className="text-sm text-text-primary">Change the time</span></label>
        <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3"><input type="radio" name="session-change-kind" checked={cancelled} onChange={() => setCancelled(true)} className="size-4 accent-primary"/><span className="text-sm text-text-primary">Cancel this Session</span></label>
      </fieldset>
      {!cancelled && <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold text-text-primary">New start<input autoFocus type="time" value={startTime} onChange={event => setStartTime(event.target.value)} className="h-11 rounded-lg border border-border bg-surface px-3 text-text-primary focus:border-primary focus:outline-none"/></label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-text-primary">New end<input type="time" value={endTime} onChange={event => setEndTime(event.target.value)} className="h-11 rounded-lg border border-border bg-surface px-3 text-text-primary focus:border-primary focus:outline-none"/></label>
      </div>}
      <label className="mt-3 flex flex-col gap-1 text-sm font-semibold text-text-primary">Note for parents (optional)<input value={note} onChange={event => setNote(event.target.value)} maxLength={240} placeholder="Weather closure, pool maintenance…" className="h-11 rounded-lg border border-border bg-surface px-3 text-text-primary placeholder:text-text-muted focus:border-primary focus:outline-none"/></label>
      {error && <p role="alert" className="mt-3 rounded-lg bg-error-container px-3 py-2 text-sm text-on-error-container">{error}</p>}
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        {session.changed && !confirmRestore ? <ActionButton variant="secondary" disabled={busy} onClick={() => setConfirmRestore(true)}>Restore usual schedule</ActionButton> : confirmRestore ? <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-text-secondary">Restore this date’s usual schedule?</span><ActionButton variant="secondary" disabled={busy} onClick={() => setConfirmRestore(false)}>Keep change</ActionButton><ActionButton disabled={busy} onClick={() => void restore()}>{busy ? 'Restoring…' : 'Restore'}</ActionButton></div> : <span/>}
        <div className="ml-auto flex gap-2"><ActionButton variant="secondary" disabled={busy} onClick={onClose}>Keep current</ActionButton><ActionButton disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save change'}</ActionButton></div>
      </div>
    </section>
  </div>
}
