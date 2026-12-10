import { useCallback, useEffect, useState } from 'react'
import { fetchCourseScheduleExceptions, saveCourseScheduleException, deleteCourseScheduleException, type CourseScheduleException } from '../../../lib/api/courseSchedule'
import { formatAppError } from '../../../lib/errors'
import { unassignedSwimmers } from '../../../lib/api/courseSlots'
import {
  AlertMessage,
  EmptyState,
  MaterialIcon,
  SectionCard,
  StatusBadge,
} from '../../../components/ui'
import { instructorEditCoursePath, instructorTimeSlotPath } from '../../../lib/appNavigation'
import { formatTimeRange12h, weekdayListLabel, weekdayShort } from '../../../lib/courseSchedule'
import { cn } from '../../../lib/cn'
import { slotDayCells, useCourseSlotData } from '../slots/useCourseSlotData'

interface CourseDetailSchedulePanelProps {
  courseId: string
  scheduleDetails: string | null
  location: string | null
  slotIntervalMinutes: number | null
  origin: 'courses' | 'swimmers' | 'today' | 'deck'
  onNavigate: (path: string) => void
}

export function CourseDetailSchedulePanel({
  courseId,
  scheduleDetails,
  location,
  slotIntervalMinutes,
  origin,
  onNavigate,
}: CourseDetailSchedulePanelProps) {
  const { board, loading, error } = useCourseSlotData(courseId)
  const [exceptions, setExceptions] = useState<CourseScheduleException[]>([])
  const [exceptionDate, setExceptionDate] = useState('')
  const [cancelled, setCancelled] = useState(true)
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [exceptionNote, setExceptionNote] = useState('')
  const [exceptionError, setExceptionError] = useState('')
  const [exceptionBusy, setExceptionBusy] = useState(false)
  const [exceptionLoadError, setExceptionLoadError] = useState(false)
  const [removeDate, setRemoveDate] = useState<string | null>(null)
  const loadExceptions = useCallback(async () => {
    try {
      const rows = await fetchCourseScheduleExceptions(courseId)
      setExceptions(rows)
      setExceptionError('')
      setExceptionLoadError(false)
    } catch (err) {
      setExceptionLoadError(true)
      setExceptionError(formatAppError(err))
    }
  }, [courseId])
  useEffect(() => { void loadExceptions() }, [loadExceptions])
  function editException(item: CourseScheduleException) {
    setExceptionDate(item.exceptionDate); setCancelled(item.isCancelled)
    setStartTime(item.startTime ?? ''); setEndTime(item.endTime ?? ''); setExceptionNote(item.note ?? '')
  }
  async function saveException() {
    setExceptionBusy(true); setExceptionError('')
    try { await saveCourseScheduleException({ courseId, date: exceptionDate, cancelled, startTime, endTime, note: exceptionNote }); await loadExceptions(); setExceptionNote('') }
    catch (err) { setExceptionError(formatAppError(err)) } finally { setExceptionBusy(false) }
  }
  async function removeException(date: string) {
    setExceptionBusy(true); setExceptionError('')
    try { await deleteCourseScheduleException(courseId,date); setRemoveDate(null); await loadExceptions() }
    catch(err) { setExceptionError(formatAppError(err)) } finally { setExceptionBusy(false) }
  }

  const cellsBySlot = board ? board.slots.map((slot) => ({ slot, cells: slotDayCells(board, slot) })) : []
  const waiting = board ? unassignedSwimmers(board.swimmers) : []
  const from = origin === 'courses' || origin === 'swimmers' ? origin : 'today'

  return (
    <div className="flex flex-col gap-4">
      <SectionCard title="Course schedule" icon="edit_calendar" description="Weekly days, season dates, and location.">
        <ul className="flex flex-col gap-2 text-sm text-slate-700">
          <li className="flex items-start gap-2">
            <MaterialIcon name="schedule" size={18} className="mt-0.5 shrink-0 text-cyan-700" />
            <span>{scheduleDetails?.trim() || 'Schedule not set'}</span>
          </li>
          <li className="flex items-start gap-2">
            <MaterialIcon name="location_on" size={18} className="mt-0.5 shrink-0 text-cyan-700" />
            <span>{location?.trim() || 'Location not set'}</span>
          </li>
          {slotIntervalMinutes ? (
            <li className="flex items-start gap-2">
              <MaterialIcon name="timelapse" size={18} className="mt-0.5 shrink-0 text-cyan-700" />
              <span>{slotIntervalMinutes}-minute sessions inside each course block</span>
            </li>
          ) : null}
        </ul>
        <button
          type="button"
          onClick={() => onNavigate(instructorEditCoursePath(courseId, { from }))}
          className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-lg bg-cyan-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-800"
        >
          <MaterialIcon name="edit" size={18} />
          Edit schedule
        </button>
      </SectionCard>

      <SectionCard title="Date changes" icon="event_busy" description="Cancel a single session or change its time. Agenda, BUDS checks, and local reminders follow saved exceptions.">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">Session date<input type="date" value={exceptionDate} onChange={e=>setExceptionDate(e.target.value)} className="h-11 rounded-lg border border-slate-200 bg-white px-3" /></label>
          <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={cancelled} onChange={e=>setCancelled(e.target.checked)} /> Cancel this session</label>
          {!cancelled && <div className="grid grid-cols-2 gap-3"><label className="text-sm font-semibold text-slate-700">New start<input type="time" value={startTime} onChange={e=>setStartTime(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" /></label><label className="text-sm font-semibold text-slate-700">New end<input type="time" value={endTime} onChange={e=>setEndTime(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" /></label></div>}
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">Note (optional)<input value={exceptionNote} onChange={e=>setExceptionNote(e.target.value)} className="h-11 rounded-lg border border-slate-200 px-3" placeholder="Reason or location update" /></label>
          {exceptionError && <AlertMessage>{exceptionError}</AlertMessage>}
          {exceptionLoadError && <button type="button" className="min-h-11 self-start rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800" onClick={() => void loadExceptions()}>Retry loading date changes</button>}
          <button type="button" disabled={exceptionBusy || !exceptionDate} onClick={()=>void saveException()} className="min-h-11 rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{exceptionBusy ? 'Saving…' : 'Save date change'}</button>
          {exceptions.length > 0 && <ul className="divide-y divide-slate-100">{exceptions.map(item=><li key={item.id} className="flex items-center justify-between gap-2 py-3 text-sm"><span><strong>{item.exceptionDate}</strong> · {item.isCancelled ? 'Cancelled' : `${item.startTime}–${item.endTime}`}{item.note ? ` · ${item.note}` : ''}</span>{removeDate===item.exceptionDate ? <span className="flex gap-2"><button type="button" className="min-h-11 px-2" onClick={()=>setRemoveDate(null)}>Keep</button><button type="button" disabled={exceptionBusy} className="min-h-11 rounded bg-red-600 px-3 text-white" onClick={()=>void removeException(item.exceptionDate)}>Remove change</button></span> : <span className="flex gap-1"><button type="button" className="min-h-11 px-2 text-teal-800" onClick={()=>editException(item)}>Edit</button><button type="button" className="min-h-11 px-2 text-teal-800" onClick={()=>setRemoveDate(item.exceptionDate)}>Remove</button></span>}</li>)}</ul>}
        </div>
      </SectionCard>

      {loading ? (
        <p className="py-4 text-center text-sm text-slate-500">Loading session times…</p>
      ) : error ? (
        <AlertMessage>{error}</AlertMessage>
      ) : !board ? null : !board.slotIntervalMinutes || board.daysOfWeek.length === 0 || board.slots.length === 0 ? (
        <EmptyState
          title="Session times aren't set up yet"
          description="Set weekly days and a session length in Edit schedule to split this course into assignable session times."
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <SectionCard
            title="Session times"
            icon="view_timeline"
            count={board.slots.length}
            description={`${board.slotIntervalMinutes}-minute sessions on ${weekdayListLabel(board.daysOfWeek)}. Tap a time to place students or share its QR code.`}
          >
            <ul className="flex flex-col gap-2">
              {cellsBySlot.map(({ slot, cells }) => {
                const open = cells.reduce((n, cell) => n + cell.remaining, 0)
                return (
                  <li key={slot.start}>
                    <button
                      type="button"
                      onClick={() => onNavigate(instructorTimeSlotPath(courseId, slot.start))}
                      className="interactive-card flex w-full items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 text-left hover:bg-slate-100"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-900">{formatTimeRange12h(slot.start, slot.end)}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          {cells.map((cell) => (
                            <span
                              key={cell.day}
                              className={cn(
                                'inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs',
                                cell.swimmer
                                  ? 'border border-slate-200 bg-white text-slate-700'
                                  : 'border border-dashed border-amber-300 bg-amber-50 text-amber-800',
                              )}
                            >
                              <span className="font-semibold">{weekdayShort(cell.day)}</span>
                              {cell.swimmers.map(s => s.firstName).join(', ') || 'Open'} · {cell.remaining}/{cell.capacity} places open
                            </span>
                          ))}
                        </span>
                      </span>
                      <StatusBadge tone={open === 0 ? 'positive' : 'attention'}>
                        {open === 0 ? 'Full' : `${open} open`}
                      </StatusBadge>
                      <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-slate-400" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </SectionCard>

          <SectionCard
            title="No session time assigned"
            icon="pending_actions"
            count={waiting.length}
            description={
              waiting.length > 0
                ? 'Enrolled in the course but without a session time. Open a session time to place them.'
                : 'Every enrolled student has a session time.'
            }
          >
            {waiting.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {waiting.map((swimmer) => (
                  <li
                    key={swimmer.childId}
                    className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
                  >
                    {swimmer.firstName} {swimmer.lastName}
                    {swimmer.enrollmentStatus === 'pending' ? (
                      <StatusBadge tone="attention" className="ml-2">
                        Pending
                      </StatusBadge>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Nothing to do here.</p>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  )
}
