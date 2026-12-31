import { timeZoneLabel } from '../../../lib/timeZone/calendar'
import { clockToMinutes } from '../../../lib/courseSchedule'
import { useEffect, useId, useRef, useState } from 'react'
import { calendarDateLabel, type CalendarSession } from '../../../lib/instructorCalendar'
import { deleteCourseScheduleException, saveCourseScheduleException } from '../../../lib/api/courseSchedule'
import { formatAppError } from '../../../lib/errors'
import { ActionButton } from '../../ui/ActionButton'
import { MaterialIcon } from '../../ui'

export function SessionDateChangeDialog({ session, onClose, onSaved }: {
  session: CalendarSession
  onClose: () => void
  onSaved: () => void
}) {
  // New times apply to the usual Course hours, so a moved Session can only be cancelled with its day.
  const [cancelled, setCancelled] = useState(session.cancelled || session.moved)
  const [startTime, setStartTime] = useState(session.windowStart.slice(0, 5))
  const [endTime, setEndTime] = useState(session.windowEnd.slice(0, 5))
  const [note, setNote] = useState(session.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmRestore, setConfirmRestore] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null), titleId = useId()

  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  const requestClose = () => { if (!busy) onClose() }

  async function save() {
    const start = clockToMinutes(startTime), end = clockToMinutes(endTime)
    if (!cancelled && (start == null || end == null || end - start < (session.interval ?? 1))) {
      setError('Choose a time window long enough for at least one full Session.')
      return
    }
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

  return <dialog ref={dialog} aria-labelledby={titleId} tabIndex={-1}
    onCancel={event => { event.preventDefault(); requestClose() }}
    onClick={event => { if (event.target === event.currentTarget) requestClose() }}
    className="popup fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl bg-white p-0 text-left text-text-primary shadow-xl outline-none backdrop:bg-primary/40 open:flex sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-2xl">
    <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border py-2 pl-5 pr-2">
      <div className="min-w-0 py-2"><h2 id={titleId} className="text-title-lg font-bold">Change schedule for this date</h2>
        <p className="mt-0.5 text-sm text-slate-600">{session.courseName} · {calendarDateLabel(session.date, { weekday: 'long', month: 'long', day: 'numeric' })} · {timeZoneLabel(session.timezone)}</p></div>
      <button type="button" aria-label="Close" disabled={busy} onClick={requestClose} className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><MaterialIcon name="close" size={22}/></button>
    </div>
    <div className="grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
    <p className="rounded-lg bg-surface-container px-3 py-2 text-sm text-text-secondary">This changes every {session.courseName} Session on this date.{!session.moved && ' Shortening the hours can remove later Sessions.'} Families get an in-app notice.</p>
    <fieldset className="space-y-2"><legend className="mb-1 text-sm font-semibold text-text-primary">What should happen?</legend>
      {!session.moved && <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3"><input type="radio" name="session-change-kind" checked={!cancelled} onChange={() => setCancelled(false)} className="size-4 accent-primary"/><span className="text-sm text-text-primary">Change the Course hours</span></label>}
      <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3"><input type="radio" name="session-change-kind" checked={cancelled} onChange={() => setCancelled(true)} className="size-4 accent-primary"/><span className="text-sm text-text-primary">Cancel all Sessions on this date</span></label>
    </fieldset>
    {!cancelled && <div className="grid grid-cols-2 gap-3">
      <label className="flex flex-col gap-1 text-sm font-semibold text-text-primary">New start<input autoFocus type="time" value={startTime} onChange={event => setStartTime(event.target.value)} className="h-11 rounded-lg border border-border bg-surface px-3 text-text-primary focus:border-primary focus:outline-none"/></label>
      <label className="flex flex-col gap-1 text-sm font-semibold text-text-primary">New end<input type="time" value={endTime} onChange={event => setEndTime(event.target.value)} className="h-11 rounded-lg border border-border bg-surface px-3 text-text-primary focus:border-primary focus:outline-none"/></label>
    </div>}
    <label className="flex flex-col gap-1 text-sm font-semibold text-text-primary">Note for families (optional)<input value={note} onChange={event => setNote(event.target.value)} maxLength={240} placeholder="Weather closure, maintenance…" className="h-11 rounded-lg border border-border bg-surface px-3 text-text-primary placeholder:text-text-muted focus:border-primary focus:outline-none"/></label>
    {error && <p role="alert" className="rounded-lg bg-error-container px-3 py-2 text-sm text-on-error-container">{error}</p>}
    <div className="flex w-full flex-wrap justify-between gap-2">
      {((session.changed && !session.moved) || session.cancelled) && !confirmRestore ? <ActionButton variant="secondary" disabled={busy} onClick={() => setConfirmRestore(true)}>Restore usual schedule</ActionButton> : confirmRestore ? <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-text-secondary">Restore this date’s usual schedule?</span><ActionButton variant="secondary" disabled={busy} onClick={() => setConfirmRestore(false)}>Keep change</ActionButton><ActionButton disabled={busy} onClick={() => void restore()}>{busy ? 'Restoring…' : 'Restore'}</ActionButton></div> : <span/>}
      <div className="ml-auto flex flex-wrap justify-end gap-2"><ActionButton variant="secondary" disabled={busy} onClick={requestClose}>Keep current</ActionButton><ActionButton disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : cancelled ? 'Cancel all Sessions' : 'Save new hours'}</ActionButton></div>
    </div>
    </div>
  </dialog>
}
