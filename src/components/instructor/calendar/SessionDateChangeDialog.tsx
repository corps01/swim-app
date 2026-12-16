import { useState } from 'react'
import { Dialog } from '@cladd-ui/react'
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
  const [open, setOpen] = useState(true)
  const [closeReason, setCloseReason] = useState<'dismissed' | 'saved' | null>(null)

  function requestClose() {
    if (busy) return
    setCloseReason('dismissed')
    setOpen(false)
  }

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
      setCloseReason('saved')
      setOpen(false)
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
      setCloseReason('saved')
      setOpen(false)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setBusy(false)
      setConfirmRestore(false)
    }
  }

  return <Dialog
    open={open}
    onOpenChange={nextOpen => {
      if (nextOpen) setOpen(true)
      else if (!busy) {
        setCloseReason('dismissed')
        setOpen(false)
      }
    }}
    onClosed={() => {
      if (closeReason === 'saved') onSaved()
      else onClose()
    }}
    root="#root"
    inertContainer="body > #root > div:first-child"
    closeOnEscape={!busy}
    closeOnBackdropClick={!busy}
    className="max-h-[90svh] w-full max-w-lg overflow-y-auto"
    contentClassName="p-4 sm:p-6"
    variant="solid"
    title={<div className="flex items-start justify-between gap-3"><div className="text-title-lg font-bold text-text-primary">Change this Session</div><button type="button" aria-label="Close" disabled={busy} onClick={requestClose} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><MaterialIcon name="close" size={20}/></button></div>}
    text={<span>{session.courseName} · {session.date} · {session.timezone}</span>}
    buttons={<div className="flex w-full flex-wrap justify-between gap-2">
      {session.changed && !confirmRestore ? <ActionButton variant="secondary" disabled={busy} onClick={() => setConfirmRestore(true)}>Restore usual schedule</ActionButton> : confirmRestore ? <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-text-secondary">Restore this date’s usual schedule?</span><ActionButton variant="secondary" disabled={busy} onClick={() => setConfirmRestore(false)}>Keep change</ActionButton><ActionButton disabled={busy} onClick={() => void restore()}>{busy ? 'Restoring…' : 'Restore'}</ActionButton></div> : <span/>}
      <div className="ml-auto flex gap-2"><ActionButton variant="secondary" disabled={busy} onClick={requestClose}>Keep current</ActionButton><ActionButton disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save change'}</ActionButton></div>
    </div>}
  >
    <p className="rounded-lg bg-surface-container px-3 py-2 text-sm text-text-secondary">This affects every enrolled student in this Course on this date. Parents will see an in-app notice.</p>
    <fieldset className="space-y-2"><legend className="mb-1 text-sm font-semibold text-text-primary">What should happen?</legend>
      <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3"><input type="radio" name="session-change-kind" checked={!cancelled} onChange={() => setCancelled(false)} className="size-4 accent-primary"/><span className="text-sm text-text-primary">Change the time</span></label>
      <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3"><input type="radio" name="session-change-kind" checked={cancelled} onChange={() => setCancelled(true)} className="size-4 accent-primary"/><span className="text-sm text-text-primary">Cancel this Session</span></label>
    </fieldset>
    {!cancelled && <div className="grid grid-cols-2 gap-3">
      <label className="flex flex-col gap-1 text-sm font-semibold text-text-primary">New start<input autoFocus type="time" value={startTime} onChange={event => setStartTime(event.target.value)} className="h-11 rounded-lg border border-border bg-surface px-3 text-text-primary focus:border-primary focus:outline-none"/></label>
      <label className="flex flex-col gap-1 text-sm font-semibold text-text-primary">New end<input type="time" value={endTime} onChange={event => setEndTime(event.target.value)} className="h-11 rounded-lg border border-border bg-surface px-3 text-text-primary focus:border-primary focus:outline-none"/></label>
    </div>}
    <label className="flex flex-col gap-1 text-sm font-semibold text-text-primary">Note for parents (optional)<input value={note} onChange={event => setNote(event.target.value)} maxLength={240} placeholder="Weather closure, pool maintenance…" className="h-11 rounded-lg border border-border bg-surface px-3 text-text-primary placeholder:text-text-muted focus:border-primary focus:outline-none"/></label>
    {error && <p role="alert" className="rounded-lg bg-error-container px-3 py-2 text-sm text-on-error-container">{error}</p>}
  </Dialog>
}
